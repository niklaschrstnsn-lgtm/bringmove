/* Marktplatz (Masterplan Phase 2, erste Ausbaustufe): Privatleute verkaufen Gebrauchtes in Darmstadt.
 *
 * - Inserate (`items`) mit 1–10 Fotos, Kategorie, Zustand, Preis (Festpreis, VB, zu verschenken),
 *   Stadtteil (nie die genaue Adresse), Größe für den Transport und Übergabe (Abholung / BringMove-Transport).
 * - Status: active → reserved → sold; review (Prüfung durch das Team), removed (vom Team entfernt), deleted.
 *   Laufzeit 60 Tage, verlängerbar.
 * - Käufer schreiben den Verkäufer an (Thread `item:<itemId>:<käuferId>`), machen Preisvorschläge
 *   (`price_offers`, 48 h gültig) und senden eine Kaufanfrage (`purchases`).
 * - Zahlung in dieser Stufe nur PRIVAT (bar bei Übergabe o. Ä.): BringMove bewegt kein Geld, nimmt keine
 *   Gebühr und gibt keinen Käuferschutz – das steht deutlich an jeder Kaufanfrage. Plattformzahlung folgt in Phase 3.
 * - Kaufanfrage: requested → accepted (Inserat reserviert, 7 Tage) → completed (verkauft); declined, cancelled, disputed.
 *   Abschluss: Verkäufer bestätigt „übergeben und bezahlt“, Käufer bestätigt „erhalten“. Beide → verkauft.
 *   Bestätigt nur eine Seite, wird der Kauf nach 3 Tagen ohne Einspruch automatisch abgeschlossen.
 *   „Problem melden“ (disputed) stoppt alles, bis das Team entscheidet. Nach Abschluss bewerten sich beide.
 *   Ohne Bestätigung läuft eine Reservierung nach 7 Tagen ab (Erinnerung 2 Tage vorher).
 * - Sicherheit: Kaufanfragen, Preisvorschläge und Chats nur mit bestätigter Handynummer (Inserieren und Entwürfe ohne); verbotene Artikel werden abgelehnt;
 *   Kontaktdaten oder Links im Text → Prüfung durch das Team; Meldungen (`reports`, auch ohne Konto);
 *   ab 3 offenen Meldungen geht ein Inserat automatisch in die Prüfung. Strafen trifft nur ein Mensch.
 */
import { appBase } from './hosts.ts';
import { assertIdentity, liftLocks } from './watch.ts';
import { config } from './config.ts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, str, street, zipServiced, areaState, place, DISTRICTS, SIZES, PRICE_HINT, km, money, shortName, normPhone } from './domain.ts';
import { assertPrivateAccount, phoneOf } from './shopaccount.ts';
import { requireAuth, type Auth } from './auth.ts';
import { requireTerms, phoneExempt } from './terms.ts';
import { notify, postMessage } from './messaging.ts';
import { uploadUrl, orderListeners } from './orders.ts';
import { serviceCents } from './pricing.ts';
import { requireStaff, audit } from './staff.ts';
import { isApprovedBusiness, businessPublic } from './business.ts';
import { throttle, hitsFor, recordHit } from './ratelimit.ts';
import { assertPlatformPay } from './directpay.ts';
import { payPurchase, releasePayout, refundPurchase, partialRefund, marketPaymentOut, feeFor } from './marketpay.ts';
import { payOut, payeeOf } from './sellerpay.ts';
import { WEIGHTS } from './adlink.ts';
import { provider } from './payments.ts';
import { avatarUrlOf, bioOf, trustOf } from './profile.ts';
import { itemRule, itemWords } from './regeln.ts';
import { byTriage, reportLabel, triageOf, worstTriage } from './moderation.ts';

export const MARKET_CATEGORIES = [
  { id: 'moebel', name: 'Möbel & Wohnen' }, { id: 'haushalt', name: 'Haushaltsgeräte' }, { id: 'elektronik', name: 'Elektronik' },
  { id: 'garten', name: 'Garten & Heimwerken' }, { id: 'fahrrad', name: 'Fahrräder & Zubehör' }, { id: 'sport', name: 'Sport & Freizeit' },
  { id: 'kinder', name: 'Kinder & Baby' }, { id: 'mode', name: 'Mode & Accessoires' }, { id: 'medien', name: 'Bücher, Filme & Musik' },
  { id: 'spiele', name: 'Spielzeug & Spiele' }, { id: 'deko', name: 'Deko & Kunst' }, { id: 'buero', name: 'Büro & Arbeit' },
  { id: 'instrumente', name: 'Musikinstrumente' }, { id: 'auto', name: 'Auto- & Fahrradzubehör' }, { id: 'sonstiges', name: 'Sonstiges' },
];
export const CONDITIONS: Record<string, string> = { new: 'Neu', like_new: 'Wie neu', good: 'Gut', ok: 'Akzeptabel', defect: 'Defekt' };
export const PRICE_TYPES = ['fixed', 'negotiable', 'free'] as const;
export const REPORT_REASONS: Record<string, string> = {
  prohibited: 'Verbotener Artikel', fraud: 'Betrug oder Fälschung', wrong: 'Falsche Angaben', contact: 'Kontaktdaten oder Links',
  offensive: 'Beleidigend oder anstößig', duplicate: 'Doppeltes Inserat / Spam', other: 'Sonstiges',
};
/* Anzeigenart: Angebot („Biete“) oder Gesuch („Suche“). Gesuche: Foto und Preis optional (Preis = Budget), kein Kauf, nur Nachricht. */
export const ITEM_KINDS: Record<string, string> = { offer: 'Biete', wanted: 'Suche' };
/* Angaben je Kategorie (wie bei großen Kleinanzeigen-Portalen). Maße in cm helfen auch dem Fahrer („passt ins Auto“).
 * Gespeichert als JSON in items.attrs; nur die Felder der gewählten Kategorie werden übernommen. */
export type AttrDef = { key: string; label: string; type: 'text' | 'number' | 'select'; options?: string[]; unit?: string; /** Frage beim Einstellen, zum Antippen */ ask?: string };
const A = {
  dims: [{ key: 'width', label: 'Breite', type: 'number', unit: 'cm' }, { key: 'height', label: 'Höhe', type: 'number', unit: 'cm' }, { key: 'depth', label: 'Tiefe', type: 'number', unit: 'cm' }] as AttrDef[],
  brand: { key: 'brand', label: 'Marke', type: 'text' } as AttrDef,
  model: { key: 'model', label: 'Modell', type: 'text' } as AttrDef,
  material: { key: 'material', label: 'Material', type: 'text' } as AttrDef,
  color: { key: 'color', label: 'Farbe', type: 'text' } as AttrDef,
  works: { key: 'works', label: 'Funktioniert', type: 'select', options: ['Ja', 'Teilweise', 'Nein'] } as AttrDef,
};
export const CATEGORY_ATTRS: Record<string, AttrDef[]> = {
  moebel: [...A.dims, A.material, A.color, A.brand],
  haushalt: [A.brand, A.model, A.works, ...A.dims],
  elektronik: [A.brand, A.model, A.works],
  garten: [A.brand, A.works, ...A.dims],
  fahrrad: [A.brand, { key: 'frame', label: 'Rahmengröße', type: 'text' }, { key: 'wheel', label: 'Reifengröße', type: 'select', options: ['12"', '16"', '20"', '24"', '26"', '27,5"', '28"', '29"'] }, A.color],
  sport: [A.brand, ...A.dims],
  kinder: [A.brand, { key: 'age', label: 'Alter', type: 'text' }, ...A.dims],
  mode: [A.brand, { key: 'clothSize', label: 'Größe', type: 'text' }, A.color],
  medien: [],
  spiele: [A.brand, { key: 'age', label: 'Alter', type: 'text' }],
  deko: [...A.dims, A.material, A.color],
  buero: [A.brand, ...A.dims],
  instrumente: [A.brand, A.model, A.works],
  auto: [A.brand, { key: 'fits', label: 'Passend für', type: 'text' }],
  sonstiges: [...A.dims],
};
/** Das fragen Käufer oft: Der Verkäufer tippt die Antwort beim Einstellen an, dann muss niemand mehr schreiben (Wunsch Eigentümer 31.12.2026). Nur bei Angeboten, immer freiwillig. */
const YES_NO = ['Ja', 'Nein'], HEAVY = ['moebel', 'haushalt', 'garten', 'buero', 'instrumente'];
const ASKED: { def: AttrDef; only?: string[]; not?: string[] }[] = [
  { def: { key: 'defects', label: 'Mängel', type: 'select', options: ['Keine', 'Leichte Spuren', 'Ja, siehe Beschreibung'], ask: 'Hat der Artikel Mängel?' } },
  { def: { key: 'receipt', label: 'Rechnung vorhanden', type: 'select', options: YES_NO, ask: 'Gibt es die Rechnung noch?' }, only: ['elektronik', 'haushalt', 'fahrrad', 'instrumente'] },
  { def: { key: 'apart', label: 'Abbau', type: 'select', options: ['Schon abgebaut', 'Muss abgebaut werden', 'Nicht nötig'], ask: 'Muss es noch abgebaut werden?' }, only: ['moebel', 'buero'] },
  { def: { key: 'floor', label: 'Steht im', type: 'select', options: ['Erdgeschoss', '1. Stock', '2. Stock', '3. Stock oder höher', 'Haus mit Aufzug'], ask: 'Wo steht es?' }, only: HEAVY },
  { def: { key: 'carry', label: 'Hilfe beim Tragen', type: 'select', options: YES_NO, ask: 'Kann jemand beim Tragen helfen?' }, only: HEAVY },
  { def: { key: 'smoke', label: 'Nichtraucherhaushalt', type: 'select', options: YES_NO, ask: 'Kommt es aus einem Nichtraucherhaushalt?' }, not: ['auto', 'garten'] },
  { def: { key: 'pets', label: 'Tiere im Haushalt', type: 'select', options: YES_NO, ask: 'Gibt es Tiere im Haushalt?' }, only: ['moebel', 'mode', 'kinder', 'deko'] },
  { def: { key: 'when', label: 'Abholung am besten', type: 'select', options: ['Jederzeit', 'Tagsüber', 'Abends', 'Am Wochenende'], ask: 'Wann passt die Abholung am besten?' } },
];
for (const c of Object.keys(CATEGORY_ATTRS)) CATEGORY_ATTRS[c].push(...ASKED.filter(a => (!a.only || a.only.includes(c)) && !a.not?.includes(c)).map(a => a.def));
const ASKED_KEYS = new Set(ASKED.map(a => a.def.key));
/* Werbung für Inserate (Entscheidung Eigentümer 06.12.2026). Bezahlt über den Zahlungsanbieter (vorerst Testzahlung). */
export const PROMOTIONS: Record<string, { label: string; cents: number; days: number; text: string }> = {
  bump: { label: 'Hochschieben', cents: 199, days: 0, text: 'Deine Anzeige springt wieder ganz nach oben, als wäre sie neu.' },
  highlight: { label: 'Hervorheben', cents: 299, days: 7, text: '7 Tage farbig hervorgehoben in Liste und Suche.' },
  top: { label: 'Top-Anzeige', cents: 499, days: 7, text: '7 Tage oben in der Liste und in der Suche, als „Anzeige“ gekennzeichnet. Oben stehen bis zu 3 Top-Anzeigen, bei mehr wird stündlich gewechselt.' },
  gallery: { label: 'Galerie', cents: 799, days: 7, text: '7 Tage mit großem Bild in der Reihe zum Wischen, ganz oben im Marktplatz. Als „Anzeige“ gekennzeichnet, stündlich steht eine andere vorn.' },
};
const BUMP_GAP = 86400_000; // Hochschieben höchstens einmal am Tag
export const GALLERY_MAX = 10; // so viele Bilder stehen in der Galerie; bei mehr rückt das Fenster stündlich weiter
/** Spalte in items je Paket mit Laufzeit */
const UNTIL: Record<string, string> = { top: 'top_until', highlight: 'highlight_until', gallery: 'gallery_until' };
export const TOP_SLOTS = 3;  // so viele Top-Anzeigen stehen gleichzeitig oben; bei mehr wird stündlich gewechselt
const HOUR = 3600_000;
/** Bis zu TOP_SLOTS Top-Anzeigen auswählen – stündlich neu gemischt, damit jede mal oben steht */
export function pickTops<T extends { id: string }>(rows: T[], at = now(), slots = TOP_SLOTS): T[] {
  const bucket = Math.floor(at / HOUR);
  const h = (str: string) => { let x = 2166136261; for (let k = 0; k < str.length; k++) { x ^= str.charCodeAt(k); x = Math.imul(x, 16777619); } return x >>> 0; };
  // Feste Reihenfolge, das Fenster rückt stündlich weiter: jede Top-Anzeige kommt sicher nach oben
  const sorted = [...rows].sort((a, b) => h(a.id) - h(b.id) || (a.id < b.id ? -1 : 1));
  if (sorted.length <= slots) return sorted;
  const start = (bucket * slots) % sorted.length;
  return Array.from({ length: slots }, (_, k) => sorted[(start + k) % sorted.length]);
}
export const ITEM_DAYS = 60;
export const OFFER_HOURS = 48;
export const MAX_ACTIVE_ITEMS = 30;
export const MAX_NEW_ITEMS_PER_DAY = 10;
export const MAX_IMAGES = 10;
const REPORTS_FOR_REVIEW = 3;          // verschiedene angemeldete Melder
const MAX_REPORTS_PER_HOUR = 10;
export const RESERVE_DAYS = 7;          // Reservierung ohne Bestätigung
export const CONFIRM_DAYS = 3;          // Einspruchsfrist nach einseitiger Bestätigung
export const PAY_HOURS = 48;            // Plattformzahlung: so lange hat der Käufer nach dem Annehmen Zeit zu bezahlen
const EXPIRY_NOTICE_DAYS = 3;           // Erinnerung vor Ablauf eines Inserats
const DAY = 86400_000;

/* Verbotene Artikel im Marktplatz (Startliste, Freigabe durch den Eigentümer: H-17): die gemeinsame Regel aus regeln.ts
 * (ganze Wörter, „Waffeleisen“ ist erlaubt) und dazu, was nur beim Verkaufen verboten ist. */
const SALE_ALWAYS = /^(betäubungsmittel|rezeptpflichtige?[nrs]?|replikas?|gutscheincodes?)$|fälschung|gefälscht/;
const SALE_WORDS = /^(e?zigaretten?|zigarren?|tabak|schnaps|schnäpse|alkohol|spirituosen|wodka|whisky|whiskey|(personal|studenten|schwerbehinderten|blanko)?ausweise?|reisep(a|\u00e4)sse?|(führer|blankoführer)scheine?|accounts?)$|(tabak|schnaps)$/;
const SALE_PHRASE = /(^| )(konto zu verkaufen|gutschein code|lebende?s? tiere?)( |$)/;
/* Kontaktdaten/Links im Text → Prüfung (Schutz vor Betrug außerhalb der Plattform) */
const CONTACT_PATTERNS: [RegExp, string][] = [
  [/(\+|00)\d[\d\s/-]{7,}\d|\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}\b/, 'Telefonnummer im Text'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'E-Mail-Adresse im Text'],
  [/(https?:\/\/|www\.)/i, 'Link im Text'],
  [/(whats ?app|telegram|paypal ?freunde|western union|nur versand)/i, 'Hinweis auf Zahlung oder Kontakt außerhalb von BringMove'],
];

type Body = Record<string, any>;
const B = (req: any) => (req.body ?? {}) as Body;
const P = (req: any) => (req.params ?? {}) as Record<string, string>;
const Q = (req: any) => (req.query ?? {}) as Record<string, string>;

/* ---------- Hilfen ---------- */
const userName = (uid?: string | null) => { if (!uid) return '–'; const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : '–'; };
export const getItem = (iid: string) => one('SELECT * FROM items WHERE id = ? AND deleted_at IS NULL', iid) ?? fail(404, 'not_found', 'Inserat nicht gefunden.');
const getPurchase = (pid: string) => one('SELECT * FROM purchases WHERE id = ?', pid) ?? fail(404, 'not_found', 'Kaufanfrage nicht gefunden.');
/** Verkäuferkonto aktiv (nicht gelöscht, nicht gesperrt) */
const sellerActive = (uid: string) => !!one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL AND blocked_at IS NULL', uid);
const isLive = (i: Row) => i.status === 'active' && i.expires_at > now() && sellerActive(i.seller_id);
const optAuth = (req: FastifyRequest): Auth | null => { if (!req.headers.authorization) return null; try { return requireAuth(req); } catch { return null; } };
function blockedCheck(uid: string) {
  const u = one('SELECT blocked_at FROM users WHERE id = ?', uid);
  if (!u || u.blocked_at) fail(403, 'blocked', 'Dein Konto ist gesperrt.');
}
const MAX_DRAFTS = 20;
/** Entwurf: nur bekannte Felder, Texte gekürzt, Fotos nur eigene Uploads – Prüfung der Angaben erst beim Veröffentlichen */
const DRAFT_FIELDS = ['kind', 'title', 'description', 'category', 'condition', 'priceType', 'price', 'zip', 'size', 'quantity', 'weight'];
function parseDraft(uid: string, raw: unknown) {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of DRAFT_FIELDS) if (b[k] != null) out[k] = String(b[k]).slice(0, k === 'description' ? 2000 : 100);
  for (const k of ['pickup', 'bringmove', 'trade']) if (typeof b[k] === 'boolean') out[k] = b[k];
  if (b.attrs && typeof b.attrs === 'object') out.attrs = Object.fromEntries(Object.entries(b.attrs as Record<string, unknown>).slice(0, 30).map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 100)]));
  const ids = Array.isArray(b.imageIds) ? [...new Set(b.imageIds.map(String))].slice(0, MAX_IMAGES) : [];
  out.imageIds = ids.filter(pid => one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, uid));
  return JSON.stringify(out);
}
function draftOut(d: Row, full: boolean) {
  const data = JSON.parse(d.data);
  const imgs = (data.imageIds as string[]).map(pid => { const u = one('SELECT file FROM uploads WHERE id = ?', pid); return u ? { id: pid, url: uploadUrl(u.file)! } : null; }).filter(Boolean) as { id: string; url: string }[];
  const base = { id: d.id, title: String(data.title ?? '').trim(), kind: data.kind === 'wanted' ? 'wanted' : 'offer', image: imgs[0]?.url ?? null, updatedAt: d.updated_at };
  return full ? { ...base, data, images: imgs } : base;
}
function requirePhone(uid: string, what: string) {
  const u = one('SELECT email, phone_verified, blocked_at FROM users WHERE id = ?', uid);
  if (!u || u.blocked_at) fail(403, 'blocked', 'Dein Konto ist gesperrt.');
  if (config.contactCheck && !u!.phone_verified && !phoneExempt(u!.email)) fail(403, 'phone_required', `Bitte bestätige zuerst deine Handynummer, um ${what}.`);
}
function event(pid: string, text: string) { run('INSERT INTO purchase_events (purchase_id, text, created_at) VALUES (?,?,?)', pid, text, now()); }

/** Verbotene Artikel → abgelehnt; unklare Artikel, Kontaktdaten und Links → Prüfung durch das Team (Grund wird gespeichert) */
export function riskCheck(title: string, description: string | null): string | null {
  const text = `${title}\n${description ?? ''}`;
  const inTitle = itemRule(title), inText = itemRule(description ?? ''), words = itemWords(text), list = words.split(' ');
  // In der Beschreibung zählen Tiere und Essen nicht: „Nichtraucherhaushalt, ein Hund“ ist kein Angebot
  // Bei Spielen, Filmen und Büchern beschreibt „Waffen“ den Inhalt: nicht ablehnen, das Team sieht es sich an
  const media = inText?.group === 'weapon' && !inTitle && /(^| )(\p{L}*spiele?|game|film|dvd|blu ?ray|buch|b\u00fccher|roman|comic|lego|playmobil|ps[345]|xbox|nintendo)( |$)/u.test(itemWords(title));
  const textBlock = inText?.kind === 'block' && !['animal', 'food', 'cash'].includes(inText.group) && !media;
  if (inTitle?.kind === 'block' || textBlock || list.some(w => SALE_ALWAYS.test(w) || /^(welpen?|kätzchen)$/.test(w)) || SALE_PHRASE.test(words) || itemWords(title).split(' ').some(w => SALE_WORDS.test(w)))
    fail(400, 'prohibited', 'Dieser Artikel darf auf BringMove nicht angeboten werden. Bitte sieh dir die erlaubten Artikel in der Hilfe an.');
  if (media || inTitle || list.some(w => SALE_WORDS.test(w))) return 'Artikel bitte ansehen: könnte nicht erlaubt sein'; // unklar („Messer“, „Abholung mit Ausweis“)
  for (const [re, reason] of CONTACT_PATTERNS) if (re.test(text)) return reason;
  return null;
}

function parseAttrs(category: string, raw: unknown) {
  const defs = CATEGORY_ATTRS[category] ?? [], src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: Record<string, string | number> = {};
  for (const d of defs) {
    const v = src[d.key]; if (v == null || String(v).trim() === '') continue;
    if (d.type === 'number') { const n = Math.round(Number(String(v).replace(',', '.'))); if (!(n >= 1 && n <= 1000)) fail(400, 'validation', `${d.label}: bitte eine Zahl zwischen 1 und 1000 ${d.unit ?? ''}`.trim() + '.'); out[d.key] = n; }
    else if (d.type === 'select') { if (!d.options!.includes(String(v))) fail(400, 'validation', `Bitte wähle bei „${d.label}“ einen der Werte.`); out[d.key] = String(v); }
    else out[d.key] = String(v).trim().slice(0, 40);
  }
  return out;
}
/** Angaben lesbar: [{label, value}], Maße zusammengefasst („120 × 80 × 45 cm (B × H × T)“) */
export function attrList(category: string, json: string | null) {
  const v = json ? JSON.parse(json) as Record<string, string | number> : {}, out: { label: string; value: string }[] = [];
  const dims = ['width', 'height', 'depth'].filter(k => v[k] != null);
  if (dims.length) out.push({ label: 'Maße', value: `${dims.map(k => v[k]).join(' × ')} cm (${dims.map(k => ({ width: 'B', height: 'H', depth: 'T' } as Record<string, string>)[k]).join(' × ')})` });
  for (const d of CATEGORY_ATTRS[category] ?? []) if (!['width', 'height', 'depth'].includes(d.key) && v[d.key] != null) out.push({ label: d.label, value: String(v[d.key]) });
  return out;
}
const attrText = (json: string | null) => json ? Object.entries(JSON.parse(json) as Record<string, unknown>).filter(([k, x]) => typeof x === 'string' && !ASKED_KEYS.has(k)).map(([, x]) => x).join(' ') : '';

function parseItem(uid: string, b: Body, partial = false, current?: Row) {
  const out: Record<string, any> = {};
  if (!partial || 'kind' in b) { const k = String(b.kind ?? 'offer'); if (!ITEM_KINDS[k]) fail(400, 'validation', 'Bitte wähle „Biete“ oder „Suche“.'); out.kind = k; }
  const kind = out.kind ?? current?.kind ?? 'offer';
  if (!partial || 'title' in b) out.title = str(b, 'title', { min: 3, max: 70 });
  if (!partial || 'description' in b) out.description = str(b, 'description', { optional: true, max: 2000 }) || null;
  if (!partial || 'category' in b) { const c = str(b, 'category'); if (!MARKET_CATEGORIES.some(x => x.id === c)) fail(400, 'validation', 'Bitte wähle eine Kategorie.'); out.category = c; }
  if (!partial || 'condition' in b) { const c = str(b, 'condition'); if (!CONDITIONS[c]) fail(400, 'validation', 'Bitte wähle den Zustand.'); out.condition = c; }
  if (!partial || 'priceType' in b || 'price' in b) {
    const t = String(b.priceType ?? 'fixed');
    if (!(PRICE_TYPES as readonly string[]).includes(t)) fail(400, 'validation', 'Bitte wähle die Preisart.');
    out.price_type = t;
    if (t === 'free') out.price_cents = 0;
    else if (kind === 'wanted' && String(b.price ?? '').trim() === '') { out.price_type = 'negotiable'; out.price_cents = 0; } // Gesuch ohne Budget
    else { const v = Number(String(b.price ?? '').replace(',', '.')); if (!Number.isFinite(v) || v < 1 || v > 50_000) fail(400, 'validation', 'Bitte gib einen Preis zwischen 1 und 50.000 € an.'); out.price_cents = Math.round(v * 100); }
  }
  if (!partial || 'zip' in b) { const z = str(b, 'zip'); const p = place(z) ?? fail(400, 'validation', 'Bitte gib eine gültige PLZ an.'); if (!zipServiced(z)) fail(400, 'service_area', areaState(z) === 'paused' ? `In ${p.name} nehmen wir gerade keine neuen Inserate an.` : `In ${p.name} ist der Marktplatz noch nicht verfügbar. Wir starten Stadt für Stadt – schau bald wieder vorbei.`); out.zip = z; }
  if (!partial || 'size' in b) { const s = str(b, 'size'); if (!(SIZES as readonly string[]).includes(s)) fail(400, 'validation', 'Bitte gib die Größe an.'); out.size = s; }
  if (!partial || 'pickup' in b || 'bringmove' in b) {
    out.pickup = b.pickup === false ? 0 : 1; out.bringmove = b.bringmove === false ? 0 : 1;
    if (!out.pickup && !out.bringmove) fail(400, 'validation', 'Bitte wähle mindestens eine Übergabe-Möglichkeit.');
  }
  if (!partial || 'quantity' in b) { const n = b.quantity == null || b.quantity === '' ? 1 : Number(b.quantity); if (!Number.isInteger(n) || n < 1 || n > 99) fail(400, 'validation', 'Bitte gib eine Anzahl zwischen 1 und 99 an.'); out.quantity = n; }
  if (!partial || 'trade' in b) out.trade = b.trade === true ? 1 : 0;
  if (!partial || 'weight' in b) { const w = b.weight == null || b.weight === '' ? null : String(b.weight); if (w && !(WEIGHTS as readonly string[]).includes(w)) fail(400, 'validation', 'Bitte schätze das Gewicht ein.'); out.weight = w; }
  if (!partial || 'attrs' in b || 'category' in b) {
    const cat = out.category ?? current?.category;
    const raw = 'attrs' in b ? b.attrs : current?.attrs ? JSON.parse(current.attrs) : {};
    const a = parseAttrs(cat, raw); out.attrs = Object.keys(a).length ? JSON.stringify(a) : null;
  }
  if (!partial || 'imageIds' in b) {
    const ids = b.imageIds ?? [];
    if (!Array.isArray(ids) || (ids.length < 1 && kind !== 'wanted')) fail(400, 'photos', 'Bitte lade mindestens ein Foto hoch.');
    if (ids.length > MAX_IMAGES) fail(400, 'photos', `Höchstens ${MAX_IMAGES} Fotos.`);
    for (const pid of ids) one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, uid) ?? fail(400, 'photos', 'Foto nicht gefunden. Bitte lade es erneut hoch.');
    out.imageIds = [...new Set(ids as string[])];
  }
  return out;
}

/* ---------- Ansichten ---------- */
export function sellerOut(uid: string) {
  const u = one('SELECT id, first_name, last_name, created_at, phone_verified, identity_status, deleted_at FROM users WHERE id = ?', uid);
  if (!u) return null;
  const r = one('SELECT COUNT(*) n, AVG(stars) avg FROM purchase_ratings WHERE to_id = ?', uid)!;
  return {
    id: u.id, name: u.deleted_at ? 'Gelöschtes Konto' : shortName(u.first_name, u.last_name), initials: (u.first_name[0] + u.last_name[0]).toUpperCase(), memberSince: u.created_at,
    phoneVerified: !!u.phone_verified, identityVerified: u.identity_status === 'verified',
    rating: r.n ? Math.round(r.avg * 10) / 10 : null, ratingCount: r.n,
    sales: one(`SELECT COUNT(*) n FROM purchases WHERE seller_id = ? AND status = 'completed'`, uid)!.n,
    business: isApprovedBusiness(uid) ? businessPublic(uid)!.name as string : null,
    avatarUrl: u.deleted_at ? null : avatarUrlOf(uid), bio: u.deleted_at ? null : bioOf(uid), ...trustOf(uid),
  };
}
/** erstes Bild eines Inserats als Unterabfrage (vermeidet eine Abfrage pro Karte); erwartet Alias `i` */
const FIRST_IMAGE = 'SELECT u.file FROM item_images ii JOIN uploads u ON u.id = ii.upload_id WHERE ii.item_id = i.id ORDER BY ii.position LIMIT 1';
/** Suchtext eines Inserats: Titel, Beschreibung und Kategoriename, klein geschrieben (Umlaute in JS, SQLite kann das nicht) */
const searchText = (title: string, description: string | null, category: string, attrs: string | null = null) => `${title} ${description ?? ''} ${MARKET_CATEGORIES.find(c => c.id === category)?.name ?? ''} ${attrText(attrs)}`.toLowerCase();
const images = (iid: string) => all('SELECT u.file FROM item_images i JOIN uploads u ON u.id = i.upload_id WHERE i.item_id = ? ORDER BY i.position', iid).map(r => uploadUrl(r.file)!);
/** geschätzter Transportpreis für Kunden (Preisspanne nach Größe + Servicegebühr) */
const transportHint = (size: string) => { const [a, b] = PRICE_HINT[size] ?? PRICE_HINT.M; const s = serviceCents() / 100; return { from: a + s, to: b + s }; };

export function itemCard(i: Row, viewer?: string | null, from?: string | null) {
  const d = place(i.zip);
  return {
    id: i.id, title: i.title, price: i.price_cents / 100, priceType: i.price_type, condition: i.condition, conditionLabel: CONDITIONS[i.condition],
    business: !!i.is_business, category: i.category, image: i.first_image !== undefined ? (i.first_image ? uploadUrl(i.first_image) : null) : images(i.id)[0] ?? null, district: d?.name ?? i.zip, zip: i.zip, size: i.size, bringmove: !!i.bringmove, pickup: !!i.pickup,
    photos: (i.image_count ?? images(i.id).length) as number, status: i.status === 'active' && i.expires_at <= now() ? 'expired' : i.status, publishedAt: i.published_at,
    kind: i.kind ?? 'offer', quantity: i.quantity ?? 1, trade: !!i.trade, weight: i.weight ?? null,
    highlighted: (i.highlight_until ?? 0) > now(), top: (i.top_until ?? 0) > now(),
    km: from && place(from) && d ? Math.round(km(place(from)!, d) * 10) / 10 : null,
    favorite: i.is_favorite !== undefined ? !!i.is_favorite : viewer ? !!one('SELECT 1 FROM favorites WHERE user_id = ? AND item_id = ?', viewer, i.id) : false,
    mine: viewer === i.seller_id,
  };
}
/* ---------- Werbung (Hochschieben, Hervorheben, Top-Anzeige) ---------- */
export function promotionOut(i: Row) {
  const t = now();
  return {
    highlightUntil: (i.highlight_until ?? 0) > t ? i.highlight_until : null, topUntil: (i.top_until ?? 0) > t ? i.top_until : null, galleryUntil: (i.gallery_until ?? 0) > t ? i.gallery_until : null,
    bumpedAt: i.bumped_at ?? null, nextBumpAt: i.bumped_at && i.bumped_at + BUMP_GAP > t ? i.bumped_at + BUMP_GAP : null,
    canPromote: isLive(i),
    history: all('SELECT id, kind, amount_cents, refunded_cents, test, created_at, ends_at FROM item_promotions WHERE item_id = ? ORDER BY created_at DESC LIMIT 20', i.id)
      .map(r => ({ id: r.id, kind: r.kind, label: PROMOTIONS[r.kind]?.label ?? r.kind, amount: r.amount_cents / 100, refunded: (r.refunded_cents ?? 0) / 100, test: !!r.test, at: r.created_at, until: r.ends_at })),
  };
}
/** Werbung kaufen: Zahlung über den Zahlungsanbieter (Testmodus: kein Geld), dann sofort wirksam */
export function promoteItem(uid: string, iid: string, kind: string, confirm: unknown) {
  const i = getItem(iid)!;
  if (i.seller_id !== uid) fail(404, 'not_found', 'Inserat nicht gefunden.');
  const pr = PROMOTIONS[kind] ?? fail(400, 'validation', 'Unbekanntes Werbepaket.');
  if (!isLive(i)) fail(409, 'not_active', 'Werbung gibt es nur für aktive, sichtbare Inserate.');
  if (confirm !== true) fail(400, 'confirm', 'Bitte bestätige den Kauf.');
  assertPlatformPay('Werbung für Inserate gibt es zurzeit nicht.');
  const t = now();
  if (kind === 'bump' && i.bumped_at && i.bumped_at + BUMP_GAP > t) fail(429, 'too_soon', 'Hochschieben geht höchstens einmal am Tag.');
  if (kind === 'gallery' && !images(iid).length) fail(409, 'photo', 'Für die Galerie braucht dein Inserat ein Foto.');
  const prov = provider();
  const { ref } = prov.authorize(iid, pr!.cents);
  prov.capture(ref);
  const col = UNTIL[kind];
  const ends = kind === 'bump' ? null : Math.max(t, i[col] ?? 0) + pr!.days * DAY;
  tx(() => {
    run(`INSERT INTO item_promotions (id, item_id, user_id, kind, amount_cents, status, provider, provider_ref, test, created_at, ends_at) VALUES (?,?,?,?,?, 'captured', ?,?,?,?,?)`,
      id('pr'), iid, uid, kind, pr!.cents, prov.name, ref, prov.test ? 1 : 0, t, ends);
    if (kind === 'bump') run('UPDATE items SET published_at = ?, bumped_at = ?, updated_at = ? WHERE id = ?', t, t, t, iid);
    else run(`UPDATE items SET ${col} = ?, updated_at = ? WHERE id = ?`, ends, t, iid);
  });
  return { ok: true, test: prov.test, amount: pr!.cents / 100, until: ends };
}
/** Team entfernt ein Inserat → laufende Werbung anteilig erstatten (nicht genutzte Tage). Hochschieben wirkt sofort → keine Erstattung.
 *  Eigenes Löschen, „verkauft“ oder Ablauf: keine Erstattung (Entscheidung Eigentümer 07.12.2026). Gibt den erstatteten Betrag in Cent zurück. */
export function refundPromotions(iid: string) {
  const t = now(); let total = 0;
  for (const r of all(`SELECT * FROM item_promotions WHERE item_id = ? AND status = 'captured' AND kind != 'bump' AND ends_at > ?`, iid, t)) {
    const span = (PROMOTIONS[r.kind]?.days ?? 7) * DAY, start = r.ends_at - span;
    const unused = Math.min(1, Math.max(0, (r.ends_at - Math.max(t, start)) / span));
    const cents = Math.floor(r.amount_cents * unused);
    if (cents < 1) continue;
    provider().refund(r.provider_ref, cents);
    run(`UPDATE item_promotions SET status = ?, refunded_cents = ?, refunded_at = ? WHERE id = ?`, cents >= r.amount_cents ? 'refunded' : 'partly_refunded', cents, t, r.id);
    total += cents;
  }
  run('UPDATE items SET top_until = NULL, highlight_until = NULL, gallery_until = NULL WHERE id = ? AND (top_until > ? OR highlight_until > ? OR gallery_until > ?)', iid, t, t, t);
  return total;
}
/** Erinnerung einen Tag vor Ablauf von Top-Anzeige / Hervorheben (nur der zuletzt gekaufte Zeitraum, nur aktive Inserate) */
export function remindPromotions() {
  const t = now();
  for (const r of all(`SELECT p.*, i.title, i.top_until, i.highlight_until, i.gallery_until, i.status, i.expires_at, i.seller_id FROM item_promotions p JOIN items i ON i.id = p.item_id
      WHERE p.kind IN ('top','highlight','gallery') AND p.status = 'captured' AND p.reminded_at IS NULL AND p.ends_at > ? AND p.ends_at <= ? AND i.deleted_at IS NULL`, t, t + DAY)) {
    run('UPDATE item_promotions SET reminded_at = ? WHERE id = ?', t, r.id);
    if (r.ends_at !== r[UNTIL[r.kind]] || r.status !== 'active' || r.expires_at <= t) continue;
    notify(r.user_id, { type: 'market', link: { screen: 'market/item', params: { id: r.item_id } }, title: `${PROMOTIONS[r.kind].label} läuft morgen ab`,
      body: `Für „${r.title}“ endet ${r.kind === 'top' ? 'die Top-Anzeige' : r.kind === 'gallery' ? 'der Platz in der Galerie' : 'das Hervorheben'} morgen. Du kannst sie im Inserat um ${PROMOTIONS[r.kind].days} Tage verlängern.` });
  }
}
/** Beleg für einen Werbekauf (kein steuerlicher Rechnungsbeleg) */
export function promotionReceipt(pid: string, uid: string) {
  const r = one('SELECT p.*, i.title FROM item_promotions p JOIN items i ON i.id = p.item_id WHERE p.id = ?', pid);
  if (!r || r.user_id !== uid) fail(404, 'not_found', 'Beleg nicht gefunden.');
  const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid)!;
  return {
    number: `BM-W-${new Date(r!.created_at).getFullYear()}-${String(r!.id).replace(/^pr_?/, '').slice(0, 8).toUpperCase()}`,
    at: r!.created_at, customer: `${u.first_name} ${u.last_name}`, itemId: r!.item_id, itemTitle: r!.title,
    label: PROMOTIONS[r!.kind]?.label ?? r!.kind, days: PROMOTIONS[r!.kind]?.days ?? 0, until: r!.ends_at,
    amount: r!.amount_cents / 100, refunded: (r!.refunded_cents ?? 0) / 100, refundedAt: r!.refunded_at ?? null, test: !!r!.test,
    note: 'Dieser Beleg bestätigt deinen Kauf. Er ist keine Rechnung im steuerlichen Sinn – Rechnungen gibt es, sobald echte Zahlungen laufen.',
  };
}
/** z. B. „12.12.2026, 18:30 Uhr“ (deutsche Zeit) */
const fmtDateTime = (t: number) => new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
/** Kaufbeleg gibt es für abgeschlossene Käufe und für jede Plattformzahlung (auch erstattet) */
const hasReceipt = (p: Row) => p.status === 'completed' || !!p.paid_at;
/** Kaufbeleg für Käufer und Verkäufer (Quittung über den Kauf zwischen Privatleuten bzw. beim Händler; keine Rechnung im steuerlichen Sinn) */
export function purchaseReceipt(pid: string, uid: string) {
  const p = getPurchase(pid);
  if (!p || (p.buyer_id !== uid && p.seller_id !== uid) || !hasReceipt(p)) fail(404, 'not_found', 'Beleg nicht gefunden.');
  const i = one('SELECT id, title, is_business FROM items WHERE id = ?', p!.item_id)!;
  const full = (u: string) => { const r = one('SELECT first_name, last_name FROM users WHERE id = ?', u); return r ? `${r.first_name} ${r.last_name}`.trim() : 'Gelöschtes Konto'; };
  const biz = i.is_business ? one(`SELECT company_name name, legal_form, street, zip, city FROM business_sellers WHERE user_id = ? AND status = 'approved'`, p!.seller_id) : null;
  const pay = p!.paid_at ? one('SELECT * FROM market_payments WHERE purchase_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', p!.id) : null;
  const isSeller = p!.seller_id === uid, partial = (p!.partial_refund_cents ?? 0) as number, fee = pay ? (p!.fee_cents ?? 0) as number : 0;
  const lines: { label: string; amount: number }[] = [{ label: 'Artikel', amount: p!.price_cents / 100 }];
  if (!isSeller && fee) lines.push({ label: 'Servicegebühr BringMove', amount: fee / 100 });
  if (partial) lines.push({ label: 'Teilerstattung', amount: -partial / 100 });
  const refunded = pay?.status === 'refunded';
  return {
    number: `BM-K-${new Date(p!.created_at).getFullYear()}-${String(p!.id).replace(/^pu_?/, '').slice(0, 8).toUpperCase()}`,
    role: isSeller ? 'seller' : 'buyer', at: p!.completed_at ?? p!.paid_at, status: p!.status as string,
    itemId: i.id, itemTitle: i.title,
    seller: biz ? `${biz.name}${biz.legal_form ? ` ${biz.legal_form}` : ''}, ${biz.street}, ${biz.zip} ${biz.city}` : full(p!.seller_id), business: !!biz,
    buyer: full(p!.buyer_id),
    handover: p!.handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung beim Verkäufer',
    payment: p!.payment_mode === 'platform' ? 'Über BringMove' : 'Privat zwischen Käufer und Verkäufer',
    lines, total: refunded ? 0 : lines.reduce((s, l) => s + l.amount, 0),
    refunded: refunded ? pay!.amount_cents / 100 : 0, refundedAt: refunded ? pay!.refunded_at : null,
    paidOut: isSeller && pay?.paid_out_at ? { at: pay.paid_out_at, amount: (p!.price_cents - partial) / 100 } : null,
    test: !!pay?.test,
    note: biz ? 'Kaufbeleg über deinen Kauf beim Händler. Eine Rechnung stellt der Händler aus. Die Servicegebühr ist eine Leistung von BringMove; dieser Beleg ist keine Rechnung im steuerlichen Sinn.'
      : 'Kaufbeleg über einen Kauf zwischen Privatpersonen, vermittelt über BringMove. Keine Rechnung im steuerlichen Sinn.',
  };
}
function staffPromotions() {
  const rows = all(`SELECT p.*, i.title, u.first_name, u.last_name FROM item_promotions p JOIN items i ON i.id = p.item_id JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC LIMIT 300`);
  const since = now() - 30 * DAY;
  return {
    sum30: rows.filter(r => r.created_at > since).reduce((s, r) => s + r.amount_cents - (r.refunded_cents ?? 0), 0) / 100, count30: rows.filter(r => r.created_at > since).length,
    items: rows.map(r => ({ itemId: r.item_id, title: r.title, user: `${r.first_name} ${r.last_name}`, kind: r.kind, label: PROMOTIONS[r.kind]?.label ?? r.kind, amount: r.amount_cents / 100, refunded: (r.refunded_cents ?? 0) / 100, test: !!r.test, at: r.created_at, until: r.ends_at })),
  };
}
function offerOut(f: Row) {
  const expired = f.status === 'pending' && f.created_at < now() - OFFER_HOURS * 3600_000;
  return { id: f.id, itemId: f.item_id, amount: f.amount_cents / 100, status: expired ? 'expired' : f.status, buyer: userName(f.buyer_id), buyerId: f.buyer_id, at: f.created_at, expiresAt: f.created_at + OFFER_HOURS * 3600_000 };
}
export function itemDetail(i: Row, viewer?: string | null) {
  const mine = viewer === i.seller_id;
  const myPurchase = viewer && !mine ? one(`SELECT id, status FROM purchases WHERE item_id = ? AND buyer_id = ? ORDER BY created_at DESC LIMIT 1`, i.id, viewer) : null;
  const myOffer = viewer && !mine ? one(`SELECT * FROM price_offers WHERE item_id = ? AND buyer_id = ? ORDER BY created_at DESC LIMIT 1`, i.id, viewer) : null;
  return {
    ...itemCard(i, viewer), share: i.status === 'active' ? `${appBase()}/market/item/${i.id}` : null, description: i.description, images: images(i.id),
    imageIds: mine ? all('SELECT upload_id FROM item_images WHERE item_id = ? ORDER BY position', i.id).map(r => r.upload_id as string) : undefined, categoryName: MARKET_CATEGORIES.find(c => c.id === i.category)?.name ?? i.category,
    expiresAt: i.expires_at, reviewReason: mine ? i.review_reason : null, removedReason: mine ? i.removed_reason : null,
    seller: sellerOut(i.seller_id), transport: transportHint(i.size),
    attributes: attrList(i.category, i.attrs), attrs: i.attrs ? JSON.parse(i.attrs) : {},
    promotion: mine ? promotionOut(i) : undefined,
    // Händler: Impressum und Widerrufsbelehrung; Privatverkauf: Hinweis ohne Widerrufsrecht
    businessInfo: i.is_business ? businessPublic(i.seller_id) : null,
    myPurchase: myPurchase ? { id: myPurchase.id, status: myPurchase.status } : null,
    myOffer: myOffer ? offerOut(myOffer) : null,
    offers: mine ? all(`SELECT * FROM price_offers WHERE item_id = ? AND status IN ('pending','accepted') ORDER BY created_at DESC`, i.id).map(offerOut) : undefined,
    requests: mine ? all(`SELECT id, buyer_id, status, price_cents, handover, created_at FROM purchases WHERE item_id = ? AND status IN ('requested','accepted','paid','disputed') ORDER BY created_at`, i.id)
      .map(p => ({ id: p.id, buyer: userName(p.buyer_id), status: p.status, price: p.price_cents / 100, handover: p.handover, at: p.created_at })) : undefined,
    views: mine ? i.views : undefined,
    canBuy: !mine && i.kind !== 'wanted' && isLive(i) && (!myPurchase || ['declined', 'cancelled'].includes(myPurchase.status)),
  };
}
function purchaseOut(p: Row, viewer: string) {
  const i = one('SELECT * FROM items WHERE id = ?', p.item_id)!;
  const isSeller = viewer === p.seller_id;
  const rated = !!one('SELECT 1 FROM purchase_ratings WHERE purchase_id = ? AND from_id = ?', p.id, viewer);
  return {
    id: p.id, status: p.status, role: isSeller ? 'seller' : 'buyer', price: p.price_cents / 100, handover: p.handover, paymentMode: p.payment_mode,
    item: itemCard(i, viewer), other: sellerOut(isSeller ? p.buyer_id : p.seller_id), thread: itemThread(p.item_id, p.buyer_id),
    createdAt: p.created_at, acceptedAt: p.accepted_at, completedAt: p.completed_at, cancelledAt: p.cancelled_at, cancelReason: p.cancel_reason,
    history: all('SELECT text, created_at at FROM purchase_events WHERE purchase_id = ? ORDER BY id', p.id),
    canRate: p.status === 'completed' && !rated && p.resolution !== 'cancel', rated,
    transport: p.handover === 'bringmove' ? transportHint(i.size) : null,
    reservedUntil: p.status === 'accepted' ? p.reserved_until : null,
    sellerConfirmedAt: p.seller_confirmed_at, buyerConfirmedAt: p.buyer_confirmed_at,
    iConfirmed: !!(isSeller ? p.seller_confirmed_at : p.buyer_confirmed_at), otherConfirmed: !!(isSeller ? p.buyer_confirmed_at : p.seller_confirmed_at),
    autoCompleteAt: p.status === 'accepted' && (p.seller_confirmed_at || p.buyer_confirmed_at) ? (p.seller_confirmed_at ?? p.buyer_confirmed_at) + CONFIRM_DAYS * DAY : null,
    canCancel: p.status === 'requested' || (p.status === 'accepted' && !p.seller_confirmed_at && !p.buyer_confirmed_at),
    canConfirm: p.status === 'accepted' && !(isSeller ? p.seller_confirmed_at : p.buyer_confirmed_at) && (p.payment_mode !== 'platform' || !!p.paid_at),
    // Plattformzahlung (Testmodus): Positionen, Status, Auszahlung an den Verkäufer
    payment: marketPaymentOut(p, isSeller ? 'seller' : 'buyer'), paid: !!p.paid_at,
    mustPay: !isSeller && p.payment_mode === 'platform' && p.status === 'accepted' && !p.paid_at,
    payUntil: p.payment_mode === 'platform' && p.status === 'accepted' && !p.paid_at && p.accepted_at ? p.accepted_at + PAY_HOURS * 3600_000 : null,
    hasReceipt: hasReceipt(p),
    canDispute: p.status === 'accepted',
    dispute: p.disputed_at ? { at: p.disputed_at, byMe: p.disputed_by === viewer, reason: p.disputed_by === viewer ? p.dispute_reason : null, resolvedAt: p.resolved_at, resolution: p.resolution } : null,
    completedBy: p.completed_by,
    pickup: p.handover === 'bringmove' && p.pickup_street ? { street: p.pickup_street, floor: p.pickup_floor ?? 0, elevator: !!p.pickup_elevator, sharedAt: p.pickup_shared_at } : null,
    transportOrder: transportOut(p),
    canBookTransport: !isSeller && p.handover === 'bringmove' && ['accepted', 'paid'].includes(p.status) && !!p.pickup_street && !activeTransport(p) && (p.payment_mode !== 'platform' || !!p.paid_at),
    canSharePickup: isSeller && p.handover === 'bringmove' && ['accepted', 'paid'].includes(p.status) && !activeTransport(p, true),
  };
}

/* ---------- Transport aus Kauf ---------- */
const ACTIVE_ORDER = ['open', 'confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
const ORDER_LABEL: Record<string, string> = { open: 'Kuriere werden gesucht', confirmed: 'Kurier bestätigt', at_pickup: 'Kurier ist bei dir', in_transit: 'Unterwegs', at_dropoff: 'Am Lieferort', delivered: 'Zugestellt', cancelled: 'Storniert', expired: 'Abgelaufen' };
/** laufender (bzw. mit afterPickup: schon abgeholter) Transport zu einem Kauf */
function activeTransport(p: Row, beforePickupOnly = false) {
  if (!p.transport_order_id) return null;
  const o = one('SELECT status FROM orders WHERE id = ?', p.transport_order_id);
  if (!o) return null;
  return beforePickupOnly ? (['at_pickup', 'in_transit', 'at_dropoff', 'delivered'].includes(o.status) ? o : null) : (ACTIVE_ORDER.includes(o.status) || o.status === 'delivered' ? o : null);
}
function transportOut(p: Row) {
  if (!p.transport_order_id) return null;
  const o = one('SELECT id, status, win_date, win_slot, driver_id FROM orders WHERE id = ?', p.transport_order_id);
  if (!o) return null;
  return { id: o.id, status: o.status, statusLabel: ORDER_LABEL[o.status] ?? o.status, date: o.win_date, slot: o.win_slot, driver: o.driver_id ? userName(o.driver_id) : null };
}
/* ---------- Suche (gemeinsam für Suchanfragen und Suchaufträge) ---------- */
/** WHERE-Bedingungen einer Marktplatz-Suche (nur sichtbare Inserate aktiver Verkäufer) */
/** Suchvorschläge beim Tippen: echte Inserat-Titel (häufigste zuerst, Wortanfang bevorzugt) und passende Kategorien */
export function suggest(raw: unknown) {
  const q = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
  if (q.length < 2) return { terms: [], categories: [] };
  const { where, p } = searchWhere({ q });
  const rows = all(`SELECT i.title, i.category FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')} ORDER BY i.published_at DESC LIMIT 300`, ...p);
  const terms = new Map<string, { text: string; count: number; starts: boolean }>();
  const cats = new Map<string, number>();
  for (const r of rows) {
    const text = String(r.title).trim().replace(/\s+/g, ' ').slice(0, 60), key = text.toLowerCase();
    const t = terms.get(key) ?? { text, count: 0, starts: key.startsWith(q) || key.includes(' ' + q) };
    t.count++; terms.set(key, t);
    cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
  }
  return {
    terms: [...terms.values()].sort((a, b) => Number(b.starts) - Number(a.starts) || b.count - a.count || a.text.localeCompare(b.text)).slice(0, 6).map(({ text, count }) => ({ text, count })),
    categories: [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, count]) => ({ id, name: MARKET_CATEGORIES.find(c => c.id === id)?.name ?? id, count })),
  };
}

export function searchWhere(q: Record<string, any>) {
  const where = [`i.status = 'active'`, 'i.expires_at > ?', 'i.deleted_at IS NULL', 'u.deleted_at IS NULL', 'u.blocked_at IS NULL']; const p: any[] = [now()];
  if (q.cat) { where.push('i.category = ?'); p.push(q.cat); }
  if (q.kind && ITEM_KINDS[q.kind]) { where.push('i.kind = ?'); p.push(q.kind); }
  if (q.cond) { const c = String(q.cond).split(',').filter(x => CONDITIONS[x]); if (c.length) { where.push(`i.condition IN (${c.map(() => '?').join(',')})`); p.push(...c); } }
  if (q.min) { where.push('i.price_cents >= ?'); p.push(Math.round(Number(q.min) * 100) || 0); }
  if (q.max) { where.push('i.price_cents <= ?'); p.push(Math.round(Number(q.max) * 100) || 0); }
  if (q.free === '1') where.push(`i.price_type = 'free'`);
  if (q.bringmove === '1') where.push('i.bringmove = 1');
  if (q.sellerType === 'business') where.push('i.is_business = 1'); else if (q.sellerType === 'private') where.push('i.is_business = 0');
  if (q.seller) { where.push('i.seller_id = ?'); p.push(q.seller); }
  // Suche in SQL über den vorbereiteten Suchtext (klein geschrieben); jedes Wort muss vorkommen
  const words = String(q.q ?? '').toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 6);
  for (const w of words) { where.push(`i.search_text LIKE ? ESCAPE '\\'`); p.push(`%${w.replace(/[\\%_]/g, c => '\\' + c)}%`); }
  return { where, p };
}

/* Suchaufträge: gespeicherte Suche + Benachrichtigung bei neuen Treffern (Job „market.searches“, alle 5 Min.,
 * zusätzlich direkt nach dem Einstellen/Freigeben eines Inserats). Höchstens eine Benachrichtigung je
 * Suchauftrag und Stunde; Treffer stehen in saved_search_hits (jeder Artikel nur einmal je Suchauftrag). */
export const MAX_SAVED_SEARCHES = 20;
const SEARCH_KEYS = ['q', 'kind', 'cat', 'cond', 'min', 'max', 'free', 'bringmove', 'sellerType', 'zip', 'radius'] as const;
const SEARCH_NOTIFY_GAP = 3600_000;
/** Nur bekannte, gültige Felder einer Suche übernehmen (leere weglassen) */
export function cleanQuery(b: Record<string, any>) {
  const q: Record<string, string> = {};
  for (const k of SEARCH_KEYS) { const v = b?.[k]; if (v !== undefined && v !== null && String(v).trim() !== '') q[k] = String(v).trim().slice(0, 80); }
  if (q.cat && !MARKET_CATEGORIES.some(c => c.id === q.cat)) delete q.cat;
  if (q.kind && !ITEM_KINDS[q.kind]) delete q.kind;
  if (q.cond) { q.cond = q.cond.split(',').filter(c => CONDITIONS[c]).join(','); if (!q.cond) delete q.cond; }
  for (const k of ['min', 'max'] as const) if (q[k] && !(Number(q[k]) >= 0)) delete q[k];
  if (q.free && q.free !== '1') delete q.free; if (q.bringmove && q.bringmove !== '1') delete q.bringmove;
  if (q.sellerType && !['private', 'business'].includes(q.sellerType)) delete q.sellerType;
  if (q.zip && !place(q.zip)) { delete q.zip; delete q.radius; }
  if (q.radius && (!q.zip || !(Number(q.radius) > 0))) delete q.radius;
  return q;
}
/** Kurze Beschreibung für Liste und Benachrichtigung, z. B. „Sofa · Möbel & Wohnen · bis 100 € · 5 km um Bessungen“ */
export function describeQuery(q: Record<string, string>) {
  const parts: string[] = [];
  if (q.q) parts.push(`„${q.q}“`);
  if (q.kind) parts.push(q.kind === 'wanted' ? 'Gesuche' : 'Angebote');
  if (q.cat) parts.push(MARKET_CATEGORIES.find(c => c.id === q.cat)?.name ?? q.cat);
  if (q.min && q.max) parts.push(`${q.min}–${q.max} €`); else if (q.max) parts.push(`bis ${q.max} €`); else if (q.min) parts.push(`ab ${q.min} €`);
  if (q.cond) parts.push(q.cond.split(',').map(c => CONDITIONS[c]).join('/'));
  if (q.free) parts.push('zu verschenken'); if (q.bringmove) parts.push('Lieferung möglich');
  if (q.sellerType) parts.push(q.sellerType === 'business' ? 'Händler' : 'Privat');
  if (q.zip) parts.push(q.radius ? `${q.radius} km um ${place(q.zip)!.name}` : `nahe ${place(q.zip)!.name}`);
  return parts.join(' · ') || 'Alle Inserate';
}
/** Treffer eines Suchauftrags unter den Inseraten, die seit `since` veröffentlicht wurden */
function newMatches(userId: string, q: Record<string, string>, since: number) {
  const { where, p } = searchWhere(q);
  where.push('i.published_at > ?', 'i.seller_id != ?'); p.push(since, userId);
  let rows = all(`SELECT i.* FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')} ORDER BY i.published_at DESC LIMIT 200`, ...p);
  if (q.zip && q.radius) { const from = place(q.zip), r = Number(q.radius); rows = rows.filter(i => { const d = place(i.zip); return !d || km(from!, d) <= r; }); }
  return rows;
}
/** Alle Suchaufträge prüfen, neue Treffer merken und (gebündelt) benachrichtigen */
export function checkSavedSearches() {
  const t = now();
  for (const s of all(`SELECT s.* FROM saved_searches s JOIN users u ON u.id = s.user_id WHERE u.deleted_at IS NULL AND u.blocked_at IS NULL`)) {
    const q = JSON.parse(s.query);
    const fresh = newMatches(s.user_id, q, Math.max(s.created_at, t - 14 * DAY))
      .filter(i => !one('SELECT 1 FROM saved_search_hits WHERE search_id = ? AND item_id = ?', s.id, i.id));
    if (!fresh.length) continue;
    tx(() => { for (const i of fresh) run('INSERT OR IGNORE INTO saved_search_hits (search_id, item_id, created_at) VALUES (?,?,?)', s.id, i.id, t); });
    if (!s.notify || (s.last_notified_at && t - s.last_notified_at < SEARCH_NOTIFY_GAP)) continue;
    const unseen = one('SELECT COUNT(*) n FROM saved_search_hits WHERE search_id = ? AND created_at > ?', s.id, s.seen_at)!.n;
    const first = fresh[0];
    notify(s.user_id, {
      type: 'saved_search', title: unseen === 1 ? `Neuer Treffer für ${s.name}` : `${unseen} neue Treffer für ${s.name}`,
      body: `Zum Beispiel „${first.title}“ ${first.price_type === 'free' ? '(zu verschenken)' : `für ${money(first.price_cents)}`} in ${place(first.zip)?.name ?? 'Darmstadt'}.`,
      link: { screen: 'market/search', params: { id: s.id } },
    });
    run('UPDATE saved_searches SET last_notified_at = ? WHERE id = ?', t, s.id);
  }
}
const searchOut = (s: Row) => {
  const q = JSON.parse(s.query);
  return { id: s.id, name: s.name, query: q, summary: describeQuery(q), notify: !!s.notify, createdAt: s.created_at,
    newCount: one('SELECT COUNT(*) n FROM saved_search_hits h JOIN items i ON i.id = h.item_id WHERE h.search_id = ? AND h.created_at > ? AND i.status = \'active\' AND i.expires_at > ?', s.id, s.seen_at, now())!.n };
};
function registerSavedSearchRoutes(app: FastifyInstance) {
  const mine = (uid: string, sid: string) => one('SELECT * FROM saved_searches WHERE id = ? AND user_id = ?', sid, uid) ?? fail(404, 'not_found', 'Suchauftrag nicht gefunden.');
  app.get('/api/market/searches', async req => { const a = requireAuth(req); return all('SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC', a.userId).map(searchOut); });
  app.post('/api/market/searches', async req => {
    const a = requireAuth(req), b = B(req);
    const q = cleanQuery(b.query ?? {});
    const json = JSON.stringify(Object.fromEntries(Object.entries(q).sort()));
    const dup = all('SELECT * FROM saved_searches WHERE user_id = ?', a.userId).find(s => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(s.query)).sort())) === json);
    if (dup) fail(409, 'duplicate', 'Diese Suche hast du schon gespeichert.');
    if (one('SELECT COUNT(*) n FROM saved_searches WHERE user_id = ?', a.userId)!.n >= MAX_SAVED_SEARCHES) fail(409, 'too_many', `Du kannst höchstens ${MAX_SAVED_SEARCHES} Suchaufträge speichern. Lösche einen alten.`);
    const name = (str(b, 'name', { optional: true, max: 60 }) || (q.q ? `„${q.q}“` : describeQuery(q))).slice(0, 60);
    const sid = id('ss'), t = now();
    run('INSERT INTO saved_searches (id, user_id, name, query, notify, created_at, seen_at) VALUES (?,?,?,?,?,?,?)', sid, a.userId, name, JSON.stringify(q), b.notify === false ? 0 : 1, t, t);
    return searchOut(mine(a.userId, sid)!);
  });
  app.patch('/api/market/searches/:sid', async req => {
    const a = requireAuth(req), b = B(req); const s = mine(a.userId, P(req).sid)!;
    if (typeof b.notify === 'boolean') run('UPDATE saved_searches SET notify = ? WHERE id = ?', b.notify ? 1 : 0, s.id);
    if ('name' in b) run('UPDATE saved_searches SET name = ? WHERE id = ?', str(b, 'name', { max: 60 }), s.id);
    return searchOut(mine(a.userId, s.id)!);
  });
  app.post('/api/market/searches/:sid/seen', async req => { const a = requireAuth(req); const s = mine(a.userId, P(req).sid)!; run('UPDATE saved_searches SET seen_at = ? WHERE id = ?', now(), s.id); return searchOut(mine(a.userId, s.id)!); });
  app.delete('/api/market/searches/:sid', async req => { const a = requireAuth(req); const s = mine(a.userId, P(req).sid)!; tx(() => { run('DELETE FROM saved_search_hits WHERE search_id = ?', s.id); run('DELETE FROM saved_searches WHERE id = ?', s.id); }); return { ok: true }; });
}

/** Marktplatz-Kategorie → Transport-Kategorie (domain.ts CATEGORIES) */
const TRANSPORT_CAT: Record<string, string> = { moebel: 'Möbel', haushalt: 'Elektrogeräte', elektronik: 'Elektrogeräte', fahrrad: 'Fahrrad & Sport', sport: 'Fahrrad & Sport' };
/** Käufer bucht den Transport: Angaben kommen aus Kauf und Inserat, Abholadresse und Telefon vom Verkäufer (nicht vom Käufer) */
export function transportFor(pid: string, uid: string) {
  const p = getPurchase(pid)!;
  if (p.buyer_id !== uid) fail(404, 'not_found', 'Kauf nicht gefunden.');
  if (p.handover !== 'bringmove') fail(409, 'state', 'Für diesen Kauf ist Abholung vereinbart.');
  if (!['accepted', 'paid'].includes(p.status)) fail(409, 'state', 'Den Transport kannst du buchen, sobald der Verkäufer die Kaufanfrage angenommen hat.');
  if (p.payment_mode === 'platform' && !p.paid_at) fail(409, 'not_paid', 'Bitte bezahle den Artikel zuerst – danach buchst du den Transport.');
  if (!p.pickup_street) fail(409, 'pickup_missing', 'Der Verkäufer hat die Abholadresse noch nicht freigegeben. Wir sagen dir Bescheid.');
  if (activeTransport(p)) fail(409, 'exists', 'Für diesen Kauf ist schon ein Transport gebucht.');
  const i = one('SELECT * FROM items WHERE id = ?', p.item_id)!;
  const s = one('SELECT id, first_name, last_name, phone FROM users WHERE id = ?', p.seller_id)!;
  return {
    title: i.title.slice(0, 80), category: TRANSPORT_CAT[i.category] ?? 'Sonstiges', size: i.size, value: String(p.price_cents / 100),
    pickupStreet: p.pickup_street, pickupZip: i.zip, pickupFloor: p.pickup_floor ?? 0, pickupElevator: !!p.pickup_elevator,
    sellerName: s.last_name, sellerPhone: phoneOf(s) ? normPhone(phoneOf(s)!) : '',
  };
}
export function linkTransport(pid: string, orderId: string, slotEnd: number) {
  const p = getPurchase(pid)!;
  run('UPDATE orders SET purchase_id = ? WHERE id = ?', pid, orderId);
  // Reservierung hält mindestens bis einen Tag nach dem Abholfenster
  run('UPDATE purchases SET transport_order_id = ?, reserved_until = MAX(COALESCE(reserved_until, 0), ?) WHERE id = ?', orderId, slotEnd + DAY, pid);
  const o = one('SELECT win_date, win_slot FROM orders WHERE id = ?', orderId)!;
  event(pid, `Transport gebucht: Abholung ${o.win_date.split('-').reverse().join('.')}, ${o.win_slot} Uhr`);
  notify(p.seller_id, { type: 'market', important: true, link: { screen: 'market/purchase', params: { id: pid } }, title: 'Transport gebucht',
    body: `Ein BringMove-Kurier holt den Artikel am ${o.win_date.split('-').reverse().join('.')} zwischen ${o.win_slot} Uhr bei dir ab. Den Abholcode bekommst du per SMS, sobald ein Kurier bestätigt ist.` });
}
/* Statuswechsel des Transports im Kauf sichtbar machen; Zustellung = Käufer hat erhalten */
orderListeners.push((o, what) => {
  if (!o.purchase_id) return;
  const p = one('SELECT * FROM purchases WHERE id = ?', o.purchase_id); if (!p) return;
  const link = { screen: 'market/purchase', params: { id: p.id } };
  if (what === 'confirmed') { event(p.id, 'Kurier für den Transport bestätigt'); notify(p.seller_id, { type: 'market', link, title: 'Kurier bestätigt', body: `${userName(o.driver_id)} holt „${o.title}“ ab. Den Abholcode bekommst du per SMS – gib ihn erst bei der Übergabe weiter.` }); }
  else if (what === 'picked_up') { event(p.id, 'Kurier hat den Artikel abgeholt'); notify(p.seller_id, { type: 'market', link, title: 'Artikel abgeholt', body: `„${o.title}“ ist unterwegs zum Käufer. Bestätige „übergeben und bezahlt“, sobald du das Geld hast.` }); }
  else if (what === 'delivered') {
    if (p.status !== 'accepted' || p.buyer_confirmed_at) return;
    tx(() => { run('UPDATE purchases SET buyer_confirmed_at = ? WHERE id = ?', now(), p.id); event(p.id, 'Transport zugestellt – Erhalt bestätigt'); if (p.seller_confirmed_at) completePurchase(p.id, 'both'); });
    notify(p.seller_id, { type: 'market', important: true, link, title: 'Artikel zugestellt', body: p.seller_confirmed_at ? `„${o.title}“ ist verkauft.` : `„${o.title}“ wurde dem Käufer zugestellt. Bestätige „übergeben und bezahlt“, sobald du das Geld hast – sonst gilt der Kauf in ${CONFIRM_DAYS} Tagen automatisch als abgeschlossen.` });
  } else if (what === 'cancelled' || what === 'expired') {
    event(p.id, what === 'cancelled' ? 'Transport storniert' : 'Transport ohne Kurier abgelaufen');
    notify(p.seller_id, { type: 'market', link, title: what === 'cancelled' ? 'Transport storniert' : 'Kein Kurier gefunden', body: `Der Transport für „${o.title}“ findet nicht statt. Der Käufer kann einen neuen buchen.` });
    if (what === 'expired') notify(p.buyer_id, { type: 'market', link, title: 'Kein Kurier gefunden', body: `Für „${o.title}“ hat sich kein Kurier gemeldet. Buche einen neuen Transport oder sprich mit dem Verkäufer.` });
  }
});

/* ---------- Chat zum Inserat ---------- */
const THREAD = /^item:([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)$/;
export const itemThread = (iid: string, buyerId: string) => `item:${iid}:${buyerId}`;
/** Zugriff prüfen (Käufer oder Verkäufer); liefert die Gegenseite */
export function itemThreadAccess(uid: string, thread: string): { other: string; item: Row } | null {
  const m = thread.match(THREAD); if (!m) return null;
  const i = one('SELECT * FROM items WHERE id = ?', m[1]) ?? fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
  if (uid === m[2] && uid !== i!.seller_id) return { other: i!.seller_id, item: i! };
  if (uid === i!.seller_id && m[2] !== uid) return { other: m[2], item: i! };
  return fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
}
/** Unterhaltung in `item_threads` eintragen bzw. Zeitpunkt der letzten Nachricht setzen */
export function touchItemThread(thread: string, item: Row) {
  const m = thread.match(THREAD); if (!m) return;
  run(`INSERT INTO item_threads (thread, item_id, buyer_id, seller_id, created_at, last_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(thread) DO UPDATE SET last_at = excluded.last_at`, thread, item.id, m[2], item.seller_id, now(), now());
}
/** Alle Marktplatz-Unterhaltungen eines Kontos – eine Abfrage über `item_threads` (Indizes auf Käufer/Verkäufer) */
export function itemThreadsOf(uid: string) {
  const rows = all(`SELECT t.thread, t.buyer_id, t.seller_id, i.id item_id, i.title, i.status,
      b.first_name bf, b.last_name bl, s.first_name sf, s.last_name sl, (${FIRST_IMAGE}) image
    FROM item_threads t JOIN items i ON i.id = t.item_id JOIN users b ON b.id = t.buyer_id JOIN users s ON s.id = t.seller_id
    WHERE t.buyer_id = ? OR t.seller_id = ? ORDER BY t.last_at DESC LIMIT 200`, uid, uid);
  return rows.map(r => {
    const isSeller = r.seller_id === uid;
    return { thread: r.thread as string, orderId: null, title: isSeller ? `${shortName(r.bf, r.bl)} (Interessent)` : shortName(r.sf, r.sl), subtitle: `Marktplatz: ${r.title}`,
      image: r.image ? uploadUrl(r.image) : null, canWrite: r.status !== 'removed' };
  });
}

/* ---------- Kaufablauf ---------- */
function declineOthers(itemId: string, except: string | null, reason: string) {
  for (const p of all(`SELECT id, buyer_id FROM purchases WHERE item_id = ? AND status = 'requested' AND id != ?`, itemId, except ?? '')) {
    run(`UPDATE purchases SET status = 'declined', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, now(), reason, p.id); event(p.id, `Abgelehnt: ${reason}`);
    notify(p.buyer_id, { type: 'market', title: 'Kaufanfrage abgelehnt', body: reason, link: { screen: 'market/purchase', params: { id: p.id } } });
  }
}
/** Offene Kaufanfragen und Preisvorschläge beenden (Inserat entfernt, gelöscht oder Konto gelöscht) */
export function closeItem(itemId: string, reason: string) {
  for (const p of all(`SELECT id, buyer_id, seller_id, status FROM purchases WHERE item_id = ? AND status IN ('requested','accepted','paid','disputed')`, itemId)) {
    run(`UPDATE purchases SET status = 'cancelled', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, now(), reason, p.id); event(p.id, `Storniert: ${reason}`);
    notify(p.buyer_id, { type: 'market', title: 'Kaufanfrage storniert', body: reason, link: { screen: 'market/purchase', params: { id: p.id } }, important: p.status !== 'requested' });
  }
  run(`UPDATE price_offers SET status = 'withdrawn', decided_at = ? WHERE item_id = ? AND status = 'pending'`, now(), itemId);
}
/** Konto wird gelöscht: Inserate entfernen, offene Käufe beenden */
export function onAccountDeleted(uid: string) {
  for (const i of all('SELECT id, status FROM items WHERE seller_id = ? AND deleted_at IS NULL', uid)) { closeItem(i.id, 'Der Verkäufer hat sein Konto gelöscht.'); if (!['sold', 'removed'].includes(i.status)) notifyWatchers(i.id, 'gone'); run('UPDATE items SET deleted_at = ?, updated_at = ? WHERE id = ?', now(), now(), i.id); }
  for (const p of all(`SELECT * FROM purchases WHERE buyer_id = ? AND status IN ('requested','accepted','paid','disputed')`, uid)) cancelPurchase(p, uid, 'Der Käufer hat sein Konto gelöscht.');
  run(`UPDATE price_offers SET status = 'withdrawn', decided_at = ? WHERE buyer_id = ? AND status = 'pending'`, now(), uid);
  run('DELETE FROM favorites WHERE user_id = ?', uid);
  run('DELETE FROM item_drafts WHERE user_id = ?', uid);
  run('DELETE FROM saved_search_hits WHERE search_id IN (SELECT id FROM saved_searches WHERE user_id = ?)', uid);
  run('DELETE FROM saved_searches WHERE user_id = ?', uid);
}
function cancelPurchase(p: Row, by: string, reason: string) {
  run(`UPDATE purchases SET status = 'cancelled', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, now(), reason, p.id);
  refundIfPaid(p.id);
  if (p.status !== 'requested') run(`UPDATE items SET status = 'active', updated_at = ? WHERE id = ? AND status = 'reserved'`, now(), p.item_id);
  event(p.id, `Storniert von ${by === p.seller_id ? 'Verkäufer' : 'Käufer'}${reason ? `: ${reason}` : ''}`);
  const other = by === p.seller_id ? p.buyer_id : p.seller_id;
  const back = p.status === 'accepted' && by === p.buyer_id ? ' Dein Inserat ist wieder sichtbar – falls der Artikel schon weg ist, markiere es als verkauft.' : '';
  notify(other, { type: 'market', title: 'Kauf storniert', body: `${userName(by)} hat den Kauf storniert${reason ? `: ${reason}` : '.'}${back}`, link: { screen: 'market/purchase', params: { id: p.id } }, important: true });
}
/** Kauf abschließen: Artikel verkauft. how = both (beide bestätigt), auto (Frist abgelaufen), staff (Team) */
function completePurchase(pid: string, how: 'both' | 'auto' | 'staff') {
  const p = getPurchase(pid)!;
  run(`UPDATE purchases SET status = 'completed', completed_at = ?, completed_by = ? WHERE id = ?`, now(), how, p.id);
  run(`UPDATE items SET status = 'sold', sold_at = ?, updated_at = ? WHERE id = ?`, now(), now(), p.item_id);
  event(p.id, how === 'both' ? 'Beide haben bestätigt – verkauft' : how === 'auto' ? `Ohne Einspruch nach ${CONFIRM_DAYS} Tagen abgeschlossen – verkauft` : 'Vom BringMove-Team abgeschlossen – verkauft');
  const released = releasePayout(p.id);
  if (released) { event(p.id, `Auszahlung an den Verkäufer freigegeben: ${money(p.price_cents - (p.partial_refund_cents ?? 0))}`); payOut(released); }
  notifyWatchers(p.item_id, 'sold', [p.buyer_id]);
}
/** Wer den Artikel gemerkt hat, erfährt, dass er verkauft bzw. nicht mehr verfügbar ist (Käufer/Verkäufer ausgenommen) */
export function notifyWatchers(itemId: string, kind: 'sold' | 'gone', except: string[] = []) {
  const i = one('SELECT id, title, seller_id FROM items WHERE id = ?', itemId); if (!i) return 0;
  const skip = new Set([i.seller_id, ...except]);
  let n = 0;
  for (const f of all('SELECT f.user_id FROM favorites f JOIN users u ON u.id = f.user_id WHERE f.item_id = ? AND u.deleted_at IS NULL', itemId)) {
    if (skip.has(f.user_id)) continue;
    notify(f.user_id, kind === 'sold'
      ? { type: 'market', title: 'Gemerkter Artikel verkauft', body: `„${i.title}“ ist leider schon verkauft. Schau dir ähnliche Angebote im Marktplatz an.`, link: { screen: 'market/item', params: { id: i.id } } }
      : { type: 'market', title: 'Gemerkter Artikel nicht mehr verfügbar', body: `„${i.title}“ ist nicht mehr im Marktplatz. Schau dir ähnliche Angebote an.`, link: { screen: 'market' } });
    n++;
  }
  return n;
}
/** Plattformzahlung bei Storno erstatten (Ereignis im Verlauf) */
function refundIfPaid(pid: string) { const c = refundPurchase(pid); if (c) event(pid, `Zahlung erstattet: ${money(c)}`); return c; }

/** Fristen im Marktplatz (läuft bei Anfragen und alle paar Minuten auf dem Server):
 *  - Reservierung ohne Bestätigung: Erinnerung 2 Tage vor Ablauf, danach automatisch storniert
 *  - einseitig bestätigt: nach CONFIRM_DAYS ohne Einspruch abgeschlossen
 *  - Inserat läuft bald ab: Erinnerung an den Verkäufer */
let lastTick = 0;
export function marketTick(force = false) {
  const t = now();
  if (!force && t - lastTick < 30_000) return; lastTick = t;
  // Plattformzahlung: Käufer bezahlt nicht rechtzeitig → Erinnerung nach der Hälfte der Frist, danach Storno (Artikel wieder frei)
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND payment_mode = 'platform' AND paid_at IS NULL AND accepted_at < ?`, t - PAY_HOURS * 3600_000)) {
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    tx(() => {
      run(`UPDATE purchases SET status = 'cancelled', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, t, 'Nicht rechtzeitig bezahlt', p.id);
      run(`UPDATE items SET status = 'active', updated_at = ? WHERE id = ? AND status = 'reserved'`, t, p.item_id);
      event(p.id, `Nicht innerhalb von ${PAY_HOURS} Stunden bezahlt – Reservierung aufgehoben`);
    });
    notify(p.buyer_id, { type: 'market', link: { screen: 'market/purchase', params: { id: p.id } }, title: 'Reservierung aufgehoben', body: `Du hast „${title}“ nicht innerhalb von ${PAY_HOURS} Stunden bezahlt. Die Reservierung ist aufgehoben – es wurde nichts abgebucht.` });
    notify(p.seller_id, { type: 'market', important: true, link: { screen: 'market/item', params: { id: p.item_id } }, title: 'Käufer hat nicht bezahlt', body: `„${title}“: Der Käufer hat nicht rechtzeitig bezahlt. Dein Inserat ist wieder sichtbar.` });
  }
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND payment_mode = 'platform' AND paid_at IS NULL AND pay_reminder_at IS NULL AND accepted_at < ?`, t - PAY_HOURS / 2 * 3600_000)) {
    run('UPDATE purchases SET pay_reminder_at = ? WHERE id = ?', t, p.id);
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    notify(p.buyer_id, { type: 'market', important: true, link: { screen: 'market/purchase', params: { id: p.id } }, title: 'Bitte bezahle deinen Kauf', body: `„${title}“ ist für dich reserviert. Bezahle bis ${fmtDateTime(p.accepted_at + PAY_HOURS * 3600_000)} – sonst wird die Reservierung aufgehoben.` });
  }
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND seller_confirmed_at IS NULL AND buyer_confirmed_at IS NULL AND reserved_until IS NOT NULL AND reserved_until < ?`, t)) {
    if (p.transport_order_id && one(`SELECT 1 FROM orders WHERE id = ? AND status IN ('open','confirmed','at_pickup','in_transit','at_dropoff')`, p.transport_order_id)) continue;
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    tx(() => {
      run(`UPDATE purchases SET status = 'cancelled', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, t, 'Reservierung abgelaufen', p.id);
      run(`UPDATE items SET status = 'active', updated_at = ? WHERE id = ? AND status = 'reserved'`, t, p.item_id);
      event(p.id, `Reservierung nach ${RESERVE_DAYS} Tagen ohne Bestätigung abgelaufen`);
      refundIfPaid(p.id);
    });
    for (const u of [p.buyer_id, p.seller_id]) notify(u, { type: 'market', title: 'Reservierung abgelaufen', body: `Die Reservierung für „${title}“ ist abgelaufen${u === p.seller_id ? ' – dein Inserat ist wieder sichtbar.' : '.'}`, link: { screen: 'market/purchase', params: { id: p.id } } });
  }
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND seller_confirmed_at IS NULL AND buyer_confirmed_at IS NULL AND reminder_at IS NULL AND reserved_until < ?`, t + 2 * DAY)) {
    run('UPDATE purchases SET reminder_at = ? WHERE id = ?', t, p.id);
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    for (const u of [p.buyer_id, p.seller_id]) notify(u, { type: 'market', title: 'Reservierung läuft bald ab', body: `„${title}“: Bitte bestätigt die Übergabe bis ${new Date(p.reserved_until).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })} – sonst wird die Reservierung aufgehoben.`, link: { screen: 'market/purchase', params: { id: p.id } } });
  }
  // Einen Tag vor dem automatischen Abschluss: wer noch nicht bestätigt hat, wird erinnert (letzte Chance für „Problem melden“)
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND confirm_reminder_at IS NULL AND ((seller_confirmed_at IS NOT NULL AND buyer_confirmed_at IS NULL AND seller_confirmed_at < ?) OR (buyer_confirmed_at IS NOT NULL AND seller_confirmed_at IS NULL AND buyer_confirmed_at < ?))`, t - (CONFIRM_DAYS - 1) * DAY, t - (CONFIRM_DAYS - 1) * DAY)) {
    run('UPDATE purchases SET confirm_reminder_at = ? WHERE id = ?', t, p.id);
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    const buyerMissing = !p.buyer_confirmed_at, at = fmtDateTime((p.seller_confirmed_at ?? p.buyer_confirmed_at) + CONFIRM_DAYS * DAY);
    notify(buyerMissing ? p.buyer_id : p.seller_id, { type: 'market', important: true, link: { screen: 'market/purchase', params: { id: p.id } },
      title: buyerMissing ? 'Hast du den Artikel erhalten?' : 'Bitte bestätige die Übergabe',
      body: buyerMissing ? `„${title}“ gilt am ${at} als erhalten${p.payment_mode === 'platform' && p.paid_at ? ' und das Geld geht an den Verkäufer' : ''}. Stimmt etwas nicht, melde jetzt ein Problem.`
        : `„${title}“ gilt am ${at} als abgeschlossen. Stimmt etwas nicht, melde jetzt ein Problem.` });
  }
  for (const p of all(`SELECT * FROM purchases WHERE status = 'accepted' AND ((seller_confirmed_at IS NOT NULL AND buyer_confirmed_at IS NULL AND seller_confirmed_at < ?) OR (buyer_confirmed_at IS NOT NULL AND seller_confirmed_at IS NULL AND buyer_confirmed_at < ?))`, t - CONFIRM_DAYS * DAY, t - CONFIRM_DAYS * DAY)) {
    tx(() => completePurchase(p.id, 'auto'));
    const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
    for (const u of [p.buyer_id, p.seller_id]) notify(u, { type: 'market', title: 'Kauf abgeschlossen', body: `„${title}“ gilt als verkauft. Du kannst jetzt bewerten.`, link: { screen: 'market/purchase', params: { id: p.id } } });
  }
  for (const i of all(`SELECT id, seller_id, title, expires_at FROM items WHERE status = 'active' AND deleted_at IS NULL AND expiry_notified_at IS NULL AND expires_at > ? AND expires_at < ?`, t, t + EXPIRY_NOTICE_DAYS * DAY)) {
    run('UPDATE items SET expiry_notified_at = ? WHERE id = ?', t, i.id);
    notify(i.seller_id, { type: 'market', title: 'Inserat läuft bald ab', body: `„${i.title}“ läuft am ${new Date(i.expires_at).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })} ab. Verlängere es mit einem Tipp, damit es weiter gefunden wird.`, link: { screen: 'market/item', params: { id: i.id } } });
  }
}

/** Darf uid in diesem Inserats-Chat schreiben? (Käufer: bestätigte Handynummer, Inserat aktiv/reserviert oder eigener Kauf) */
export function assertItemMessage(uid: string, it: { other: string; item: Row }) {
  const i = it.item, isSeller = i.seller_id === uid;
  if (i.status === 'removed') fail(409, 'closed', 'Dieses Inserat wurde entfernt.');
  if (!sellerActive(it.other)) fail(409, 'closed', 'Dieses Konto ist nicht mehr aktiv.');
  if (isSeller) return;
  requirePhone(uid, 'Verkäufern zu schreiben');
  const ownPurchase = one(`SELECT 1 FROM purchases WHERE item_id = ? AND buyer_id = ? AND status IN ('accepted','paid','disputed','completed')`, i.id, uid);
  if (ownPurchase) return;
  if (i.deleted_at || !['active', 'reserved'].includes(i.status) || (i.status === 'active' && i.expires_at <= now())) fail(409, 'closed', 'Dieses Inserat ist nicht mehr verfügbar.');
}

/* ---------- Routen ---------- */

export function registerMarketRoutes(app: FastifyInstance) {
  // Suchtext für ältere Inserate nachtragen (einmalig, danach bei jeder Änderung)
  for (const i of all('SELECT id, title, description, category FROM items WHERE search_text IS NULL')) run('UPDATE items SET search_text = ? WHERE id = ?', searchText(i.title, i.description, i.category), i.id);
  // Ausgeschaltet (Konsole → Schalter): Stöbern, Einstellen und Anschreiben sind auch am Server zu. Laufende Käufe, Belege und das Händlerprofil der Geschäfte bleiben erreichbar
  app.addHook('onRequest', async req => { if (!config.market && /^\/api\/market\/(items|suggest|sellers|favorites|my|drafts|searches|reports|offers)([/?]|$)/.test(req.url)) fail(404, 'market_off', 'Der Marktplatz ist gerade nicht geöffnet.'); });
  registerMarketStaffRoutes(app);
  registerSavedSearchRoutes(app);
  app.get('/api/market/meta', async () => ({ categories: MARKET_CATEGORIES, conditions: CONDITIONS, reportReasons: REPORT_REASONS, kinds: ITEM_KINDS, attributes: CATEGORY_ATTRS,
    payModes: config.directPay ? ['private'] : ['private', 'platform'], promotions: config.directPay ? [] : Object.entries(PROMOTIONS).map(([id, x]) => ({ id, label: x.label, price: x.cents / 100, days: x.days, text: x.text })), districts: Object.entries(DISTRICTS).map(([zip, d]) => ({ zip, name: d.name })), itemDays: ITEM_DAYS, offerHours: OFFER_HOURS }));

  /* Suche (auch ohne Anmeldung) */
  /** Galerie ganz oben im Marktplatz: gebuchte Plätze, stündlich steht eine andere vorn */
  app.get('/api/market/gallery', async req => {
    const a = optAuth(req), { where, p } = searchWhere({}), rows = all(`SELECT i.* FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')} AND i.gallery_until > ?`, ...p, now()) as (Row & { id: string })[];
    const shown = pickTops(rows, now(), GALLERY_MAX), turn = shown.length ? Math.floor(now() / HOUR) % shown.length : 0;
    return { items: [...shown.slice(turn), ...shown.slice(0, turn)].map(i => itemCard(i, a?.userId, Q(req).zip)).filter(c => c.image) };
  });
  app.get('/api/market/suggest', async req => suggest(Q(req).q));
  app.get('/api/market/items', async req => {
    const a = optAuth(req), q = Q(req);
    const { where, p } = searchWhere(q);
    const from = q.zip && place(q.zip) ? q.zip : null;
    const offset = Math.max(0, Number(q.offset) || 0), limit = Math.min(60, Math.max(1, Number(q.limit) || 40));
    const select = `SELECT i.*, (${FIRST_IMAGE}) first_image, (SELECT COUNT(*) FROM item_images m WHERE m.item_id = i.id) image_count, ${a ? 'EXISTS (SELECT 1 FROM favorites f WHERE f.item_id = i.id AND f.user_id = ?)' : '0'} is_favorite
      FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')}`;
    const sp = a ? [a.userId, ...p] : p;
    // Entfernung: Stadtteile sind wenige feste Punkte → Umkreis/Nähe nach dem Laden der Treffer (max. 1000)
    if (from && (q.radius || q.sort === 'near')) {
      let cards = all(`${select} ORDER BY i.published_at DESC LIMIT 1000`, ...sp).map(i => itemCard(i, a?.userId, from));
      if (q.radius) { const r = Number(q.radius); cards = cards.filter(c => c.km == null || c.km <= r); }
      if (q.sort === 'near') cards.sort((x, y) => (x.km ?? 99) - (y.km ?? 99));
      else if (q.sort === 'price_asc') cards.sort((x, y) => x.price - y.price);
      else if (q.sort === 'price_desc') cards.sort((x, y) => y.price - x.price);
      else { const tops = new Set(pickTops(cards.filter(c => c.top)).map(c => c.id)); cards = [...cards.filter(c => tops.has(c.id)), ...cards.filter(c => !tops.has(c.id))]; }
      return { total: cards.length, items: cards.slice(offset, offset + limit) };
    }
    // „Neueste“: höchstens TOP_SLOTS Top-Anzeigen stehen oben (stündlich wechselnd, gekennzeichnet); bei Preis-Sortierung zählt nur der Preis
    const newest = q.sort !== 'price_asc' && q.sort !== 'price_desc';
    const tops = newest ? pickTops(all(`${select} AND COALESCE(i.top_until, 0) > ?`, ...sp, now()) as (Row & { id: string })[]) : [];
    const ex = tops.length ? ` AND i.id NOT IN (${tops.map(() => '?').join(',')})` : '', exP = tops.map(t => t.id);
    const order = q.sort === 'price_asc' ? 'i.price_cents ASC, i.published_at DESC' : q.sort === 'price_desc' ? 'i.price_cents DESC, i.published_at DESC' : 'i.published_at DESC';
    const total = one(`SELECT COUNT(*) n FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')}`, ...p)!.n;
    const first = offset === 0 ? tops : [];
    const rest = all(`${select}${ex} ORDER BY ${order} LIMIT ? OFFSET ?`, ...sp, ...exP, limit - first.length, offset === 0 ? 0 : Math.max(0, offset - tops.length)).map(i => itemCard(i, a?.userId, from));
    return { total, items: [...first.map(i => itemCard(i, a?.userId, from)), ...rest] };
  });

  app.get('/api/market/items/:iid', async req => {
    const a = optAuth(req); const i = getItem(P(req).iid)!;
    const mine = a?.userId === i.seller_id;
    marketTick();
    if (!mine && (!['active', 'reserved', 'sold'].includes(i.status) || !sellerActive(i.seller_id))) fail(404, 'not_found', 'Dieses Inserat ist nicht mehr verfügbar.');
    if (!mine) run('UPDATE items SET views = views + 1 WHERE id = ?', i.id);
    return itemDetail(i, a?.userId);
  });

  app.get('/api/market/sellers/:uid', async req => {
    const a = optAuth(req); const uid = P(req).uid;
    // Nur echte Verkäufer (mindestens ein Inserat), nur aktive Konten
    if (!sellerActive(uid) || !one('SELECT 1 FROM items WHERE seller_id = ? AND deleted_at IS NULL', uid)) fail(404, 'not_found', 'Verkäufer nicht gefunden.');
    const s = sellerOut(uid)!;
    const items = all(`SELECT * FROM items WHERE seller_id = ? AND status = 'active' AND expires_at > ? AND deleted_at IS NULL ORDER BY published_at DESC LIMIT 60`, P(req).uid, now()).map(i => itemCard(i, a?.userId));
    const reviews = all('SELECT r.stars, r.comment, r.created_at, r.from_id, r.role FROM purchase_ratings r WHERE r.to_id = ? ORDER BY r.created_at DESC LIMIT 30', P(req).uid)
      .map(r => ({ stars: r.stars, comment: r.comment, at: r.created_at, name: userName(r.from_id), as: r.role === 'buyer' ? 'Käufer' : 'Verkäufer' }));
    return { seller: s, items, reviews, businessInfo: s.business ? businessPublic(uid) : null };
  });

  /* Eigene Inserate */
  app.get('/api/market/my/items', async req => {
    const a = requireAuth(req); marketTick();
    return all('SELECT * FROM items WHERE seller_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC', a.userId).map(i => ({
      ...itemCard(i, a.userId), views: i.views, reviewReason: i.review_reason, removedReason: i.removed_reason, soldAt: i.sold_at,
      openOffers: one(`SELECT COUNT(*) n FROM price_offers WHERE item_id = ? AND status = 'pending' AND created_at > ?`, i.id, now() - OFFER_HOURS * 3600_000)!.n,
      openRequests: one(`SELECT COUNT(*) n FROM purchases WHERE item_id = ? AND status = 'requested'`, i.id)!.n,
    }));
  });

  /* ---------- Entwürfe: unvollständige Inserate zwischenspeichern ---------- */
  const myDraft = (uid: string, did: string) => one('SELECT * FROM item_drafts WHERE id = ? AND user_id = ?', did, uid) ?? fail(404, 'not_found', 'Entwurf nicht gefunden.');
  app.get('/api/market/drafts', async req => { const a = requireAuth(req); return all('SELECT * FROM item_drafts WHERE user_id = ? ORDER BY updated_at DESC', a.userId).map(d => draftOut(d, false)); });
  app.get('/api/market/drafts/:did', async req => { const a = requireAuth(req); return draftOut(myDraft(a.userId, P(req).did)!, true); });
  app.post('/api/market/drafts', async req => {
    const a = requireAuth(req); blockedCheck(a.userId);
    const b = B(req); const data = parseDraft(a.userId, b.data ?? {});
    const t = now();
    if (b.id) { const d = myDraft(a.userId, String(b.id))!; run('UPDATE item_drafts SET data = ?, updated_at = ? WHERE id = ?', data, t, d.id); return draftOut(myDraft(a.userId, d.id)!, true); }
    throttle('draftday:' + a.userId, 60, 24 * 60 * 60_000, 'Du hast heute schon sehr viele Entwürfe angelegt. Morgen geht es weiter.');
    if (one('SELECT COUNT(*) n FROM item_drafts WHERE user_id = ?', a.userId)!.n >= MAX_DRAFTS) fail(409, 'too_many', `Du kannst höchstens ${MAX_DRAFTS} Entwürfe speichern. Lösche einen alten Entwurf.`);
    const did = id('dr'); run('INSERT INTO item_drafts (id, user_id, data, created_at, updated_at) VALUES (?,?,?,?,?)', did, a.userId, data, t, t);
    return draftOut(myDraft(a.userId, did)!, true);
  });
  app.delete('/api/market/drafts/:did', async req => { const a = requireAuth(req); const d = myDraft(a.userId, P(req).did)!; run('DELETE FROM item_drafts WHERE id = ?', d.id); return { ok: true }; });

  app.post('/api/market/items', async req => {
    // Inserieren geht ohne bestätigte Handynummer (Entscheidung Eigentümer 21.12.2026); gesperrte Konten bleiben ausgeschlossen
    const a = requireAuth(req); requireTerms(a.userId); blockedCheck(a.userId);
    const f = parseItem(a.userId, B(req));
    throttle('itemday:' + a.userId, 30, 24 * 60 * 60_000, 'Du hast heute schon sehr viele Inserate aufgegeben. Morgen geht es weiter.');
    const active = one(`SELECT COUNT(*) n FROM items WHERE seller_id = ? AND status IN ('active','review','reserved') AND deleted_at IS NULL`, a.userId)!.n;
    if (active >= MAX_ACTIVE_ITEMS) fail(409, 'too_many', `Du kannst höchstens ${MAX_ACTIVE_ITEMS} Inserate gleichzeitig haben.`);
    const today = one('SELECT COUNT(*) n FROM items WHERE seller_id = ? AND created_at > ?', a.userId, now() - 86400_000)!.n;
    if (today >= MAX_NEW_ITEMS_PER_DAY) fail(429, 'rate_limited', `Du kannst höchstens ${MAX_NEW_ITEMS_PER_DAY} Inserate pro Tag einstellen. Bitte versuche es morgen erneut.`);
    const review = riskCheck(f.title, `${f.description ?? ''}\n${attrText(f.attrs)}`);
    const iid = id('it'), t = now();
    tx(() => {
      run(`INSERT INTO items (id, seller_id, category, title, description, condition, price_cents, price_type, zip, size, pickup, bringmove, status, review_reason, views, created_at, updated_at, published_at, expires_at, kind, quantity, trade, weight, attrs)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,?)`, iid, a.userId, f.category, f.title, f.description, f.condition, f.price_cents, f.price_type, f.zip, f.size, f.pickup, f.bringmove,
        review ? 'review' : 'active', review, t, t, t, t + ITEM_DAYS * 86400_000, f.kind, f.quantity, f.trade, f.weight, f.attrs);
      if (isApprovedBusiness(a.userId)) run('UPDATE items SET is_business = 1 WHERE id = ?', iid);
      (f.imageIds as string[]).forEach((u, n) => run('INSERT INTO item_images (item_id, upload_id, position) VALUES (?,?,?)', iid, u, n));
      run('UPDATE items SET search_text = ? WHERE id = ?', searchText(f.title, f.description, f.category, f.attrs), iid);
    });
    if (B(req).draftId) run('DELETE FROM item_drafts WHERE id = ? AND user_id = ?', String(B(req).draftId), a.userId); // Entwurf ist jetzt ein Inserat
    if (!review) { try { checkSavedSearches(); } catch { /* Suchaufträge dürfen das Einstellen nie scheitern lassen */ } }
    return itemDetail(getItem(iid)!, a.userId);
  });

  app.patch('/api/market/items/:iid', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id !== a.userId) fail(404, 'not_found', 'Inserat nicht gefunden.');
    if (['sold', 'removed'].includes(i.status)) fail(409, 'locked', i.status === 'sold' ? 'Verkaufte Inserate können nicht mehr geändert werden.' : 'Dieses Inserat wurde vom Team entfernt.');
    if (i.status === 'reserved' || one(`SELECT 1 FROM purchases WHERE item_id = ? AND status IN ('accepted','paid','disputed')`, i.id)) fail(409, 'reserved', 'Während einer Reservierung kannst du das Inserat nicht ändern.');
    const f = parseItem(a.userId, B(req), true, i);
    const imageIds = f.imageIds as string[] | undefined; delete f.imageIds;
    const title = f.title ?? i.title, description = 'description' in f ? f.description : i.description;
    const attrs = 'attrs' in f ? f.attrs : i.attrs;
    const review = riskCheck(title, `${description ?? ''}\n${attrText(attrs)}`);
    tx(() => {
      const keys = Object.keys(f);
      if (keys.length) run(`UPDATE items SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...keys.map(k => f[k]), now(), i.id);
      run('UPDATE items SET search_text = ? WHERE id = ?', searchText(title, description, f.category ?? i.category, attrs), i.id);
      if (imageIds) { run('DELETE FROM item_images WHERE item_id = ?', i.id); imageIds.forEach((u, n) => run('INSERT INTO item_images (item_id, upload_id, position) VALUES (?,?,?)', i.id, u, n)); }
      if (review && i.status === 'active') run(`UPDATE items SET status = 'review', review_reason = ? WHERE id = ?`, review, i.id);
      else if (!review && i.status === 'review' && i.review_reason && !i.review_reason.startsWith('Meldungen')) run(`UPDATE items SET status = 'active', review_reason = NULL WHERE id = ?`, i.id);
    });
    // Preis gesenkt: wer das Inserat gemerkt hat, erfährt es (höchstens einmal am Tag pro Inserat)
    const after = getItem(i.id)!;
    if ('price_cents' in f && after.status === 'active' && i.price_cents > 0 && after.price_cents < i.price_cents && after.price_type !== 'free' && after.kind !== 'wanted' && !hitsFor('pricedrop:' + i.id, DAY)) {
      recordHit('pricedrop:' + i.id);
      for (const w of all('SELECT f.user_id FROM favorites f JOIN users u ON u.id = f.user_id WHERE f.item_id = ? AND u.deleted_at IS NULL AND f.user_id != ?', i.id, i.seller_id))
        notify(w.user_id, { type: 'market', title: 'Preis gesenkt', body: `„${after.title}“ kostet jetzt ${money(after.price_cents)} statt ${money(i.price_cents)}.`, link: { screen: 'market/item', params: { id: i.id } } });
    }
    return itemDetail(after, a.userId);
  });

  /* Verlängern (nach Ablauf oder kurz davor) */
  app.post('/api/market/items/:iid/renew', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id !== a.userId) fail(404, 'not_found', 'Inserat nicht gefunden.');
    if (i.status !== 'active') fail(409, 'not_active', 'Nur aktive Inserate können verlängert werden.');
    // Kostenlos verlängern erst kurz vor oder nach Ablauf – sonst wäre es ein kostenloses Hochschieben
    if (i.expires_at - now() > 7 * DAY) fail(409, 'too_early', 'Verlängern geht ab 7 Tage vor Ablauf. Nach oben bringst du dein Inserat mit „Hochschieben“.');
    run('UPDATE items SET expires_at = ?, published_at = ?, updated_at = ? WHERE id = ?', now() + ITEM_DAYS * 86400_000, now(), now(), i.id);
    return itemDetail(getItem(i.id)!, a.userId);
  });
  app.get('/api/market/promotions/:pid/receipt', async req => promotionReceipt(P(req).pid, requireAuth(req).userId));
  app.get('/api/market/purchases/:pid/receipt', async req => purchaseReceipt(P(req).pid, requireAuth(req).userId));
  /* Werbung kaufen */
  app.post('/api/market/items/:iid/promote', async req => { const a = requireAuth(req); const b = B(req); const r = promoteItem(a.userId, P(req).iid, String(b.kind ?? ''), b.confirm); return { ...r, item: itemDetail(getItem(P(req).iid)!, a.userId) }; });
  /* Anderweitig verkauft */
  app.post('/api/market/items/:iid/sold', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id !== a.userId) fail(404, 'not_found', 'Inserat nicht gefunden.');
    if (!['active', 'reserved'].includes(i.status)) fail(409, 'not_active', 'Dieses Inserat ist nicht aktiv.');
    if (one(`SELECT 1 FROM purchases WHERE item_id = ? AND status IN ('accepted','paid','disputed')`, i.id)) fail(409, 'reserved', 'Für dieses Inserat läuft ein Kauf. Schließe ihn in der Kaufanfrage ab.');
    tx(() => { closeItem(i.id, 'Der Artikel wurde bereits verkauft.'); run(`UPDATE items SET status = 'sold', sold_at = ?, updated_at = ? WHERE id = ?`, now(), now(), i.id); notifyWatchers(i.id, 'sold'); });
    return itemDetail(getItem(i.id)!, a.userId);
  });
  app.delete('/api/market/items/:iid', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id !== a.userId) fail(404, 'not_found', 'Inserat nicht gefunden.');
    if (one(`SELECT 1 FROM purchases WHERE item_id = ? AND status IN ('accepted','paid','disputed')`, i.id)) fail(409, 'reserved', 'Für dieses Inserat läuft ein Kauf. Storniere ihn zuerst.');
    tx(() => { closeItem(i.id, 'Der Verkäufer hat das Inserat gelöscht.'); if (i.status !== 'sold') notifyWatchers(i.id, 'gone'); run('UPDATE items SET deleted_at = ?, updated_at = ? WHERE id = ?', now(), now(), i.id); });
    return { ok: true };
  });

  /* Merkliste */
  app.get('/api/market/favorites', async req => {
    const a = requireAuth(req);
    return all(`SELECT i.* FROM favorites f JOIN items i ON i.id = f.item_id JOIN users u ON u.id = i.seller_id WHERE f.user_id = ? AND i.deleted_at IS NULL AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND i.status IN ('active','reserved','sold') ORDER BY f.created_at DESC`, a.userId).map(i => itemCard(i, a.userId));
  });
  app.put('/api/market/favorites/:iid', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id === a.userId) fail(400, 'own_item', 'Eigene Inserate kannst du nicht merken.');
    run('INSERT OR IGNORE INTO favorites (user_id, item_id, created_at) VALUES (?,?,?)', a.userId, i.id, now());
    return { ok: true };
  });
  app.delete('/api/market/favorites/:iid', async req => { run('DELETE FROM favorites WHERE user_id = ? AND item_id = ?', requireAuth(req).userId, P(req).iid); return { ok: true }; });

  /* Verkäufer anschreiben */
  app.post('/api/market/items/:iid/contact', async req => {
    const a = requireAuth(req); const i = getItem(P(req).iid)!;
    if (i.seller_id === a.userId) fail(400, 'own_item', 'Das ist dein eigenes Inserat.');
    requirePhone(a.userId, 'Verkäufern zu schreiben');
    if ((!isLive(i) && i.status !== 'reserved') || !sellerActive(i.seller_id)) fail(409, 'unavailable', 'Dieses Inserat ist nicht mehr verfügbar.');
    const thread = itemThread(i.id, a.userId);
    touchItemThread(thread, i);
    return { thread };
  });

  /* Preisvorschläge */
  app.post('/api/market/items/:iid/offers', async req => {
    const a = requireAuth(req); requirePhone(a.userId, 'Preisvorschläge zu machen');
    throttle('offerday:' + a.userId, 40, 24 * 60 * 60_000, 'Du hast heute schon sehr viele Preisvorschläge gemacht. Morgen geht es weiter.');
    const i = getItem(P(req).iid)!;
    if (i.seller_id === a.userId) fail(400, 'own_item', 'Das ist dein eigenes Inserat.');
    if (!isLive(i)) fail(409, 'unavailable', 'Dieses Inserat ist gerade nicht verfügbar.');
    if (i.kind === 'wanted') fail(400, 'wanted', 'Das ist ein Gesuch – schreib eine Nachricht, wenn du den Artikel hast.');
    if (i.price_type === 'free') fail(400, 'free', 'Dieser Artikel wird verschenkt.');
    const v = Number(String(B(req).amount ?? '').replace(',', '.'));
    if (!Number.isFinite(v) || v < 1) fail(400, 'validation', 'Bitte gib einen Betrag ab 1 € an.');
    const cents = Math.round(v * 100);
    if (cents >= i.price_cents) fail(400, 'validation', `Dein Vorschlag muss unter dem Preis von ${money(i.price_cents)} liegen – zum vollen Preis kannst du direkt kaufen.`);
    const recent = one(`SELECT COUNT(*) n FROM price_offers WHERE item_id = ? AND buyer_id = ? AND created_at > ?`, i.id, a.userId, now() - 86400_000)!.n;
    if (recent >= 3) fail(429, 'rate_limited', 'Du hast für diesen Artikel heute schon 3 Vorschläge gemacht.');
    const oid = id('po');
    tx(() => {
      run(`UPDATE price_offers SET status = 'withdrawn', decided_at = ? WHERE item_id = ? AND buyer_id = ? AND status = 'pending'`, now(), i.id, a.userId);
      run('INSERT INTO price_offers (id, item_id, buyer_id, amount_cents, status, created_at) VALUES (?,?,?,?,?,?)', oid, i.id, a.userId, cents, 'pending', now());
      postMessage(itemThread(i.id, a.userId), null, `Preisvorschlag: ${money(cents)} (statt ${money(i.price_cents)})`, true);
    });
    notify(i.seller_id, { type: 'market', title: 'Neuer Preisvorschlag', body: `${userName(a.userId)} bietet ${money(cents)} für „${i.title}“.`, link: { screen: 'market/item', params: { id: i.id } } });
    return offerOut(one('SELECT * FROM price_offers WHERE id = ?', oid)!);
  });
  app.post('/api/market/offers/:oid/:action', async req => {
    const a = requireAuth(req); const { oid, action } = P(req);
    const f = one('SELECT * FROM price_offers WHERE id = ?', oid) ?? fail(404, 'not_found', 'Preisvorschlag nicht gefunden.');
    const i = getItem(f!.item_id)!;
    const o = offerOut(f!);
    if (o.status !== 'pending') fail(409, 'closed', o.status === 'expired' ? 'Dieser Preisvorschlag ist abgelaufen.' : 'Über diesen Preisvorschlag wurde schon entschieden.');
    if (action === 'withdraw') {
      if (f!.buyer_id !== a.userId) fail(404, 'not_found', 'Preisvorschlag nicht gefunden.');
      run(`UPDATE price_offers SET status = 'withdrawn', decided_at = ? WHERE id = ?`, now(), oid);
    } else if (action === 'accept' || action === 'decline') {
      if (i.seller_id !== a.userId) fail(404, 'not_found', 'Preisvorschlag nicht gefunden.');
      if (action === 'accept' && !isLive(i)) fail(409, 'unavailable', 'Das Inserat ist nicht mehr verfügbar.');
      run(`UPDATE price_offers SET status = ?, decided_at = ? WHERE id = ?`, action === 'accept' ? 'accepted' : 'declined', now(), oid);
      postMessage(itemThread(i.id, f!.buyer_id), null, action === 'accept' ? `Preisvorschlag ${money(f!.amount_cents)} angenommen. Du kannst jetzt zu diesem Preis kaufen.` : `Preisvorschlag ${money(f!.amount_cents)} abgelehnt.`, true);
      notify(f!.buyer_id, { type: 'market', title: action === 'accept' ? 'Preisvorschlag angenommen' : 'Preisvorschlag abgelehnt', body: `„${i.title}“ – ${money(f!.amount_cents)}${action === 'accept' ? '. Sende jetzt deine Kaufanfrage.' : ''}`, link: { screen: 'market/item', params: { id: i.id } } });
    } else fail(404, 'not_found', 'Unbekannte Aktion.');
    return offerOut(one('SELECT * FROM price_offers WHERE id = ?', oid)!);
  });

  /* Kaufanfrage (private Zahlung) */
  app.post('/api/market/items/:iid/buy', async req => {
    const a = requireAuth(req); assertPrivateAccount(a.userId); requireTerms(a.userId); assertIdentity(a.userId); requirePhone(a.userId, 'Kaufanfragen zu senden');
    throttle('buyday:' + a.userId, 30, 24 * 60 * 60_000, 'Du hast heute schon sehr viele Kaufanfragen gesendet. Morgen geht es weiter.');
    const i = getItem(P(req).iid)!, b = B(req);
    if (i.seller_id === a.userId) fail(400, 'own_item', 'Das ist dein eigenes Inserat.');
    if (i.kind === 'wanted') fail(400, 'wanted', 'Das ist ein Gesuch – schreib eine Nachricht, wenn du den Artikel hast.');
    if (!isLive(i)) fail(409, 'unavailable', i.status === 'reserved' ? 'Dieser Artikel ist gerade reserviert.' : 'Dieser Artikel ist nicht mehr verfügbar.');
    const handover = String(b.handover ?? 'pickup');
    if (handover !== 'pickup' && handover !== 'bringmove') fail(400, 'validation', 'Bitte wähle die Übergabe.');
    if (handover === 'pickup' && !i.pickup) fail(400, 'validation', 'Der Verkäufer bietet keine Abholung an. Wähle Lieferung mit BringMove.');
    if (handover === 'bringmove' && !i.bringmove) fail(400, 'validation', 'Der Verkäufer bietet für diesen Artikel keine Lieferung mit BringMove an.');
    // Zahlung: privat (ohne Käuferschutz, gebührenfrei) oder über BringMove (Testmodus, 5 % Servicegebühr)
    const mode = String(b.paymentMode ?? 'private');
    if (mode !== 'private' && mode !== 'platform') fail(400, 'validation', 'Bitte wähle, wie du bezahlst.');
    if (mode === 'platform') assertPlatformPay('Bezahlt wird zurzeit direkt beim Verkäufer.');
    if (mode === 'platform' && i.price_type === 'free') fail(400, 'validation', 'Verschenktes geht ohne Zahlung.');
    if (mode === 'private' && b.acceptPrivate !== true) fail(400, 'confirm_private', 'Bitte bestätige, dass du privat und ohne Käuferschutz von BringMove bezahlst.');
    if (one(`SELECT 1 FROM purchases WHERE item_id = ? AND buyer_id = ? AND status IN ('requested','accepted','paid','disputed')`, i.id, a.userId)) fail(409, 'exists', 'Du hast für diesen Artikel schon eine Kaufanfrage gesendet.');
    let price = i.price_cents, offerId: string | null = null;
    const accepted = one(`SELECT * FROM price_offers WHERE item_id = ? AND buyer_id = ? AND status = 'accepted' ORDER BY decided_at DESC LIMIT 1`, i.id, a.userId);
    if (accepted && accepted.decided_at > now() - OFFER_HOURS * 3600_000) { price = accepted.amount_cents; offerId = accepted.id; }
    const pid = id('pu');
    tx(() => {
      run(`INSERT INTO purchases (id, item_id, buyer_id, seller_id, price_cents, price_offer_id, payment_mode, handover, status, created_at, fee_cents) VALUES (?,?,?,?,?,?,?,?,'requested',?,?)`,
        pid, i.id, a.userId, i.seller_id, price, offerId, mode, handover, now(), mode === 'platform' ? feeFor(price) : 0);
      const payText = mode === 'platform' ? 'Zahlung über BringMove (Testmodus)' : 'private Zahlung';
      event(pid, `Kaufanfrage gesendet: ${money(price)}, ${handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung beim Verkäufer'}, ${payText}`);
      postMessage(itemThread(i.id, a.userId), null, `Kaufanfrage gesendet: ${money(price)} · ${handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung'} · ${mode === 'platform' ? 'Zahlung über BringMove' : 'Zahlung privat'}`, true);
    });
    notify(i.seller_id, { type: 'market', title: 'Neue Kaufanfrage', body: `${userName(a.userId)} möchte „${i.title}“ für ${money(price)} kaufen.`, link: { screen: 'market/purchase', params: { id: pid } }, important: true });
    return purchaseOut(getPurchase(pid)!, a.userId);
  });

  app.get('/api/market/purchases', async req => {
    const a = requireAuth(req); marketTick(); const role = Q(req).role === 'seller' ? 'seller_id' : 'buyer_id';
    return all(`SELECT * FROM purchases WHERE ${role} = ? ORDER BY created_at DESC LIMIT 200`, a.userId).map(p => purchaseOut(p, a.userId));
  });
  app.get('/api/market/purchases/:pid', async req => {
    const a = requireAuth(req); marketTick(); const p = getPurchase(P(req).pid)!;
    if (p.buyer_id !== a.userId && p.seller_id !== a.userId) fail(404, 'not_found', 'Kaufanfrage nicht gefunden.');
    return purchaseOut(p, a.userId);
  });
  app.post('/api/market/purchases/:pid/:action', async req => {
    const a = requireAuth(req); const { pid, action } = P(req); const p = getPurchase(pid)!, b = B(req);
    if (p.buyer_id !== a.userId && p.seller_id !== a.userId) fail(404, 'not_found', 'Kaufanfrage nicht gefunden.');
    const isSeller = p.seller_id === a.userId; const i = one('SELECT * FROM items WHERE id = ?', p.item_id)!;
    const link = { screen: 'market/purchase', params: { id: p.id } };
    const other = isSeller ? p.buyer_id : p.seller_id;
    if (action === 'accept' || action === 'decline') {
      if (!isSeller) fail(403, 'forbidden', 'Nur der Verkäufer kann die Anfrage annehmen oder ablehnen.');
      if (p.status !== 'requested') fail(409, 'state', 'Über diese Kaufanfrage wurde schon entschieden.');
      if (action === 'accept') {
        if (!isLive(i)) fail(409, 'unavailable', 'Das Inserat ist nicht mehr aktiv.');
        if (!sellerActive(p.buyer_id)) fail(409, 'unavailable', 'Das Konto des Käufers ist nicht mehr aktiv.');
        tx(() => {
          run(`UPDATE purchases SET status = 'accepted', accepted_at = ?, reserved_until = ? WHERE id = ?`, now(), now() + RESERVE_DAYS * DAY, p.id);
          run(`UPDATE items SET status = 'reserved', updated_at = ? WHERE id = ?`, now(), i.id);
          event(p.id, `Verkäufer hat angenommen – Artikel ist ${RESERVE_DAYS} Tage reserviert`);
          declineOthers(i.id, p.id, 'Der Artikel ist an jemand anderen reserviert.');
        });
        notify(p.buyer_id, { type: 'market', title: 'Kaufanfrage angenommen', body: `„${i.title}“ ist ${RESERVE_DAYS} Tage für dich reserviert. ${p.payment_mode === 'platform' ? `Bitte bezahle innerhalb von ${PAY_HOURS} Stunden über BringMove.` : p.handover === 'bringmove' ? 'Buche jetzt den Transport.' : 'Vereinbare die Abholung im Chat.'}`, link, important: true });
      } else {
        const reason = str(b, 'reason', { optional: true, max: 200 }) || 'Der Verkäufer hat abgelehnt.';
        run(`UPDATE purchases SET status = 'declined', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, now(), reason, p.id); event(p.id, `Abgelehnt: ${reason}`);
        notify(p.buyer_id, { type: 'market', title: 'Kaufanfrage abgelehnt', body: `„${i.title}“: ${reason}`, link });
      }
    } else if (action === 'cancel') {
      if (p.status === 'accepted' && (p.seller_confirmed_at || p.buyer_confirmed_at)) fail(409, 'confirmed', 'Die Übergabe wurde schon bestätigt. Wenn etwas nicht stimmt, melde ein Problem.');
      if (!['requested', 'accepted'].includes(p.status)) fail(409, 'state', 'Dieser Kauf kann nicht mehr storniert werden.');
      tx(() => cancelPurchase(p, a.userId, str(b, 'reason', { optional: true, max: 200 })));
    } else if (action === 'pay') {
      if (isSeller) fail(403, 'forbidden', 'Bezahlen kann nur der Käufer.');
      if (p.payment_mode !== 'platform') fail(409, 'state', 'Für diesen Kauf ist private Zahlung vereinbart.');
      if (p.status !== 'accepted') fail(409, 'state', p.status === 'requested' ? 'Bezahlen kannst du, sobald der Verkäufer angenommen hat.' : 'Dieser Kauf kann nicht mehr bezahlt werden.');
      if (b.confirm !== true) fail(400, 'confirm', 'Bitte bestätige die Zahlung.');
      let paid = { total: 0, fee: 0, test: true };
      tx(() => { paid = payPurchase(p); event(p.id, `Käufer hat ${money(paid.total)} über BringMove bezahlt${paid.test ? ' (Testzahlung – es fließt kein Geld)' : ''}. Das Geld wird bis zum Erhalt zurückgehalten.`); });
      notify(p.seller_id, { type: 'market', important: true, link, title: 'Kauf bezahlt', body: `„${i.title}“ ist bezahlt${paid.test ? ' (Testzahlung)' : ''}. Übergib den Artikel – du erhältst ${money(p.price_cents)}, sobald der Käufer den Erhalt bestätigt.${payeeOf(p.seller_id)?.status === 'active' ? '' : ' Richte schon jetzt dein Auszahlungskonto ein (Marktplatz → Verkaufserlöse).'}` });
    } else if (action === 'complete' || action === 'received') {
      if (p.payment_mode === 'platform' && !p.paid_at && p.status === 'accepted') fail(409, 'not_paid', 'Der Käufer hat noch nicht bezahlt. Übergib den Artikel erst nach der Zahlung.');
      // Verkäufer: „übergeben und bezahlt“ · Käufer: „erhalten“
      if (action === 'complete' && !isSeller) fail(403, 'forbidden', 'Die Übergabe bestätigt der Verkäufer. Als Käufer bestätigst du den Erhalt.');
      if (action === 'received' && isSeller) fail(403, 'forbidden', 'Den Erhalt bestätigt der Käufer.');
      if (p.status !== 'accepted') fail(409, 'state', p.status === 'requested' ? 'Bitte nimm die Kaufanfrage zuerst an.' : 'Dieser Kauf kann nicht mehr bestätigt werden.');
      const col = isSeller ? 'seller_confirmed_at' : 'buyer_confirmed_at';
      if (p[col]) fail(409, 'confirmed', 'Du hast schon bestätigt.');
      const both = isSeller ? !!p.buyer_confirmed_at : !!p.seller_confirmed_at;
      tx(() => {
        run(`UPDATE purchases SET ${col} = ? WHERE id = ?`, now(), p.id);
        event(p.id, isSeller ? 'Verkäufer hat Übergabe und Bezahlung bestätigt' : 'Käufer hat den Erhalt bestätigt');
        if (both) completePurchase(p.id, 'both');
      });
      if (both) for (const u of [p.buyer_id, p.seller_id]) notify(u, { type: 'market', title: 'Kauf abgeschlossen', body: `„${i.title}“ ist verkauft. Bewerte jetzt ${userName(u === p.buyer_id ? p.seller_id : p.buyer_id)}.`, link });
      else notify(other, { type: 'market', important: true, link,
        title: isSeller ? 'Hast du den Artikel erhalten?' : 'Käufer hat den Erhalt bestätigt',
        body: isSeller ? `${userName(a.userId)} hat die Übergabe von „${i.title}“ bestätigt. Bitte bestätige den Erhalt – oder melde ein Problem. Ohne Rückmeldung gilt der Kauf nach ${CONFIRM_DAYS} Tagen als abgeschlossen.`
          : `${userName(a.userId)} hat „${i.title}“ erhalten. Bitte bestätige Übergabe und Bezahlung – oder melde ein Problem. Ohne Rückmeldung gilt der Kauf nach ${CONFIRM_DAYS} Tagen als abgeschlossen.` });
    } else if (action === 'pickup') {
      // Verkäufer gibt die Abholadresse für den Transport frei (sehen Käufer und Fahrer)
      if (!isSeller) fail(403, 'forbidden', 'Die Abholadresse gibt der Verkäufer an.');
      if (p.handover !== 'bringmove') fail(409, 'state', 'Für diesen Kauf ist Abholung durch den Käufer vereinbart.');
      if (!['accepted', 'paid'].includes(p.status)) fail(409, 'state', 'Die Abholadresse gibst du nach dem Annehmen an.');
      if (activeTransport(p, true)) fail(409, 'state', 'Der Artikel wurde schon abgeholt.');
      const st = street(b, 'street', 'Abholung'), floor = Math.max(0, Math.min(20, Number(b.floor) || 0));
      tx(() => {
        run('UPDATE purchases SET pickup_street = ?, pickup_floor = ?, pickup_elevator = ?, pickup_shared_at = ? WHERE id = ?', st, floor, b.elevator ? 1 : 0, now(), p.id);
        event(p.id, p.pickup_street ? 'Verkäufer hat die Abholadresse geändert' : 'Verkäufer hat die Abholadresse freigegeben');
        // läuft schon ein Transport (noch nicht abgeholt): Adresse im Auftrag mitziehen
        if (p.transport_order_id) run(`UPDATE orders SET pickup_street = ?, pickup_floor = ?, pickup_elevator = ? WHERE id = ? AND status IN ('open','confirmed')`, st, floor, b.elevator ? 1 : 0, p.transport_order_id);
      });
      if (!p.transport_order_id) notify(p.buyer_id, { type: 'market', important: true, link, title: 'Abholadresse freigegeben', body: `Du kannst jetzt den Transport für „${i.title}“ buchen.` });
    } else if (action === 'problem') {
      if (p.status !== 'accepted') fail(409, 'state', 'Ein Problem kannst du melden, solange der Kauf läuft.');
      const reason = str(b, 'reason', { min: 5, max: 1000 });
      tx(() => {
        run(`UPDATE purchases SET status = 'disputed', disputed_at = ?, disputed_by = ?, dispute_reason = ? WHERE id = ?`, now(), a.userId, reason, p.id);
        event(p.id, `${isSeller ? 'Verkäufer' : 'Käufer'} hat ein Problem gemeldet – das BringMove-Team prüft`);
      });
      notify(other, { type: 'market', important: true, link, title: 'Problem beim Kauf gemeldet', body: `Zu „${i.title}“ wurde ein Problem gemeldet. Unser Team meldet sich bei euch beiden. Bis dahin bleibt der Artikel reserviert.` });
      notify(a.userId, { type: 'market', link, title: 'Problem gemeldet', body: 'Danke – unser Team sieht sich den Kauf an und meldet sich. Schreib uns gern im Support-Chat, falls du Fotos oder Belege hast.' });
    } else if (action === 'rating') {
      if (p.status !== 'completed') fail(409, 'state', 'Bewerten kannst du nach dem Abschluss.');
      if (one('SELECT 1 FROM purchase_ratings WHERE purchase_id = ? AND from_id = ?', p.id, a.userId)) fail(409, 'rated', 'Du hast schon bewertet.');
      if (p.resolution === 'cancel') fail(409, 'state', 'Dieser Kauf wurde vom Team storniert.');
      const stars = Number(b.stars); if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, 'validation', 'Bitte vergib 1 bis 5 Sterne.');
      run('INSERT INTO purchase_ratings (purchase_id, from_id, to_id, role, stars, comment, created_at) VALUES (?,?,?,?,?,?,?)', p.id, a.userId, other, isSeller ? 'seller' : 'buyer', stars, str(b, 'comment', { optional: true, max: 500 }) || null, now());
      event(p.id, `${isSeller ? 'Verkäufer' : 'Käufer'} hat bewertet`);
    } else fail(404, 'not_found', 'Unbekannte Aktion.');
    return purchaseOut(getPurchase(p.id)!, a.userId);
  });

  /* Meldungen (DSA Art. 16) – auch ohne Konto, gedrosselt (in der Datenbank, pro Konto bzw. IP).
   * Ausgeblendet wird ein Inserat erst durch mehrere ANGEMELDETE Melder; Meldungen ohne Konto sieht das Team. */
  app.post('/api/market/reports', async req => {
    const a = optAuth(req), b = B(req), t = now();
    const recent = a ? one('SELECT COUNT(*) n FROM reports WHERE reporter_id = ? AND created_at > ?', a.userId, t - 3600_000)!.n
      : one('SELECT COUNT(*) n FROM reports WHERE reporter_id IS NULL AND reporter_ip = ? AND created_at > ?', req.ip, t - 3600_000)!.n;
    if (recent >= MAX_REPORTS_PER_HOUR) fail(429, 'rate_limited', 'Zu viele Meldungen. Bitte versuche es später erneut.');
    const type = String(b.targetType ?? 'item'); if (type !== 'item' && type !== 'user') fail(400, 'validation', 'Unbekanntes Ziel.');
    const reason = str(b, 'reason'); if (!REPORT_REASONS[reason]) fail(400, 'validation', 'Bitte wähle einen Grund.');
    const targetId = str(b, 'targetId', { max: 40 });
    if (type === 'item') getItem(targetId); else one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL', targetId) ?? fail(404, 'not_found', 'Nutzer nicht gefunden.');
    if (a && type === 'user' && targetId === a.userId) fail(400, 'validation', 'Du kannst dich nicht selbst melden.');
    if (a && type === 'item' && one('SELECT 1 FROM items WHERE id = ? AND seller_id = ?', targetId, a.userId)) fail(400, 'validation', 'Du kannst dein eigenes Inserat nicht melden.');
    if (a && one(`SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'`, a.userId, type, targetId)) return { ok: true, duplicate: true };
    const details = str(b, 'details', { optional: true, max: 1000 }) || null;
    const contact = a ? null : (str(b, 'email', { optional: true, max: 200 }) || null);
    const rid = id('rp');
    run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reporter_email, reporter_ip, reason, details, status, created_at) VALUES (?,?,?,?,?,?,?,?,'open',?)`, rid, type, targetId, a?.userId ?? null, contact, a ? null : req.ip, reason, details, t);
    if (type === 'item') {
      const n = one(`SELECT COUNT(DISTINCT reporter_id) n FROM reports WHERE target_type = 'item' AND target_id = ? AND status = 'open' AND reporter_id IS NOT NULL`, targetId)!.n;
      if (n >= REPORTS_FOR_REVIEW) run(`UPDATE items SET status = 'review', review_reason = ? WHERE id = ? AND status = 'active'`, `Meldungen (${n}) – bis zur Prüfung ausgeblendet`, targetId);
    }
    if (a) notify(a.userId, { type: 'market', title: 'Meldung eingegangen', body: `Danke! Wir prüfen deine Meldung (${REPORT_REASONS[reason]}) und melden uns mit dem Ergebnis.` });
    return { ok: true, id: rid };
  });
}

/* ---------- Konsole: Moderation ---------- */
export function staffItems(status: string) {
  const where = status === 'reported'
    ? `i.id IN (SELECT target_id FROM reports WHERE target_type = 'item' AND status = 'open')`
    : status === 'all' ? '1=1' : 'i.status = ?';
  const rows = all(`SELECT i.* FROM items i WHERE ${where} AND i.deleted_at IS NULL ORDER BY i.updated_at DESC LIMIT 300`, ...(status === 'reported' || status === 'all' ? [] : [status]));
  return rows.map(i => ({
    ...itemCard(i), description: i.description, images: images(i.id), seller: { ...sellerOut(i.seller_id), email: one('SELECT email FROM users WHERE id = ?', i.seller_id)?.email },
    reviewReason: i.review_reason, removedReason: i.removed_reason, createdAt: i.created_at, views: i.views,
    reports: all(`SELECT id, reason, details, created_at, reporter_id FROM reports WHERE target_type = 'item' AND target_id = ? AND status = 'open' ORDER BY created_at`, i.id)
      .map(r => ({ id: r.id, reason: REPORT_REASONS[r.reason] ?? r.reason, details: r.details, at: r.created_at, by: r.reporter_id ? userName(r.reporter_id) : 'ohne Konto' })),
  }));
}
/** Team gibt frei: Inserat wird sichtbar, offene Meldungen werden als unbegründet geschlossen */
export function approveItem(iid: string, staffLabel: string) {
  const i = getItem(iid)!;
  if (!['review', 'active'].includes(i.status)) fail(409, 'state', 'Dieses Inserat kann nicht freigegeben werden.');
  tx(() => {
    run(`UPDATE items SET status = 'active', review_reason = NULL, updated_at = ? WHERE id = ?`, now(), i.id);
    closeReports(i.id, 'dismissed', `Geprüft von ${staffLabel}: kein Verstoß`);
  });
  if (i.status === 'review') notify(i.seller_id, { type: 'market', title: 'Inserat freigegeben', body: `„${i.title}“ ist jetzt sichtbar.`, link: { screen: 'market/item', params: { id: i.id } } });
}
/** Team entfernt: Begründung an den Verkäufer (DSA Art. 17: Grund, kein automatisiertes Verfahren, Widerspruch über den Support) */
export function removeItem(iid: string, reason: string, staffLabel: string) {
  const i = getItem(iid)!;
  if (i.status === 'removed') fail(409, 'state', 'Dieses Inserat ist schon entfernt.');
  tx(() => {
    closeItem(i.id, 'Das Inserat wurde vom BringMove-Team entfernt.');
    if (i.status !== 'sold') notifyWatchers(i.id, 'gone');
    run(`UPDATE items SET status = 'removed', removed_reason = ?, updated_at = ? WHERE id = ?`, reason, now(), i.id);
    closeReports(i.id, 'actioned', `Inserat entfernt von ${staffLabel}: ${reason}`);
  });
  const refunded = refundPromotions(i.id);
  notify(i.seller_id, { type: 'market', title: 'Inserat entfernt', important: true, link: { screen: 'market/item', params: { id: i.id } },
    body: `„${i.title}“ wurde von unserem Team entfernt. Grund: ${reason}. Die Entscheidung hat ein Mensch getroffen. Wenn du nicht einverstanden bist, schreib uns im Support-Chat.${refunded ? ` Für die nicht genutzten Werbetage erstatten wir dir ${money(refunded)}.` : ''}` });
}
function closeReports(itemId: string, status: 'dismissed' | 'actioned', note: string) {
  for (const r of all(`SELECT id, reporter_id FROM reports WHERE target_type = 'item' AND target_id = ? AND status = 'open'`, itemId)) {
    run('UPDATE reports SET status = ?, resolved_at = ?, note = ? WHERE id = ?', status, now(), note, r.id);
    if (r.reporter_id) notify(r.reporter_id, { type: 'market', title: 'Deine Meldung wurde geprüft', body: status === 'actioned' ? 'Danke! Das gemeldete Inserat wurde entfernt.' : 'Danke! Wir haben das Inserat geprüft und keinen Verstoß festgestellt.' });
  }
}

/* ---------- Datenauskunft ---------- */
export function marketExport(uid: string) {
  return {
    entwuerfe: all('SELECT * FROM item_drafts WHERE user_id = ? ORDER BY created_at', uid).map(d => ({ ...JSON.parse(d.data), angelegt: new Date(d.created_at).toISOString(), geaendert: new Date(d.updated_at).toISOString() })),
    suchauftraege: all('SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at', uid).map(s => ({ name: s.name, suche: describeQuery(JSON.parse(s.query)), benachrichtigung: !!s.notify, angelegt: new Date(s.created_at).toISOString() })),
    inserate: all('SELECT * FROM items WHERE seller_id = ? ORDER BY created_at', uid).map(i => ({ id: i.id, titel: i.title, beschreibung: i.description, kategorie: i.category, zustand: CONDITIONS[i.condition], preis: i.price_cents / 100, preisart: i.price_type, stadtteil: place(i.zip)?.name ?? i.zip, status: i.deleted_at ? 'gelöscht' : i.status, angelegt: new Date(i.created_at).toISOString(), fotos: images(i.id), art: ITEM_KINDS[i.kind ?? 'offer'], anzahl: i.quantity ?? 1, tausch: !!i.trade, gewicht: i.weight, angaben: attrList(i.category, i.attrs) })),
    werbung: all('SELECT p.kind, p.amount_cents, p.test, p.created_at, p.ends_at, i.title FROM item_promotions p JOIN items i ON i.id = p.item_id WHERE p.user_id = ? ORDER BY p.created_at', uid)
      .map(r => ({ inserat: r.title, paket: PROMOTIONS[r.kind]?.label ?? r.kind, betrag: r.amount_cents / 100, testzahlung: !!r.test, gekauft: new Date(r.created_at).toISOString(), bis: r.ends_at ? new Date(r.ends_at).toISOString() : null })),
    kaeufeUndVerkaeufe: all('SELECT * FROM purchases WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at', uid, uid).map(p => ({ id: p.id, rolle: p.seller_id === uid ? 'Verkäufer' : 'Käufer', artikel: one('SELECT title FROM items WHERE id = ?', p.item_id)?.title, gegenseite: userName(p.seller_id === uid ? p.buyer_id : p.seller_id), preis: p.price_cents / 100, zahlung: p.payment_mode, uebergabe: p.handover, status: p.status, am: new Date(p.created_at).toISOString() })),
    preisvorschlaege: all('SELECT * FROM price_offers WHERE buyer_id = ? ORDER BY created_at', uid).map(f => ({ artikel: one('SELECT title FROM items WHERE id = ?', f.item_id)?.title, betrag: f.amount_cents / 100, status: f.status, am: new Date(f.created_at).toISOString() })),
    merkliste: all('SELECT item_id, created_at FROM favorites WHERE user_id = ?', uid).map(f => ({ inserat: f.item_id, am: new Date(f.created_at).toISOString() })),
    meineMeldungen: all('SELECT target_type, target_id, reason, status, created_at FROM reports WHERE reporter_id = ?', uid).map(r => ({ ziel: `${r.target_type}:${r.target_id}`, grund: reportLabel(r.reason), status: r.status, am: new Date(r.created_at).toISOString() })),
    bewertungenAbgegeben: all('SELECT stars, comment, created_at FROM purchase_ratings WHERE from_id = ?', uid).map(r => ({ sterne: r.stars, text: r.comment, am: new Date(r.created_at).toISOString() })),
  };
}

/** Käufe für die Konsole (Streitfälle zuerst) */
export function staffPurchases(status: string) {
  const where = status === 'disputed' ? `status = 'disputed'` : status === 'open' ? `status IN ('requested','accepted','paid','disputed')` : '1=1';
  return all(`SELECT * FROM purchases WHERE ${where} ORDER BY CASE status WHEN 'disputed' THEN 0 ELSE 1 END, created_at DESC LIMIT 300`).map(p => {
    const i = one('SELECT id, title, status FROM items WHERE id = ?', p.item_id);
    return {
      id: p.id, status: p.status, price: p.price_cents / 100, handover: p.handover, paymentMode: p.payment_mode, createdAt: p.created_at, acceptedAt: p.accepted_at, reservedUntil: p.reserved_until,
      item: i ? { id: i.id, title: i.title, status: i.status } : null,
      buyer: { id: p.buyer_id, name: userName(p.buyer_id) }, seller: { id: p.seller_id, name: userName(p.seller_id) },
      sellerConfirmedAt: p.seller_confirmed_at, buyerConfirmedAt: p.buyer_confirmed_at,
      dispute: p.disputed_at ? { at: p.disputed_at, by: p.disputed_by === p.buyer_id ? 'Käufer' : 'Verkäufer', reason: p.dispute_reason } : null,
      resolution: p.resolution, resolvedAt: p.resolved_at, thread: itemThread(p.item_id, p.buyer_id), payment: marketPaymentOut(p, 'staff'),
      history: all('SELECT text, created_at at FROM purchase_events WHERE purchase_id = ? ORDER BY id', p.id),
    };
  });
}
/** Team entscheidet einen Streitfall: abschließen (verkauft) oder stornieren (Artikel wieder aktiv) */
export function resolvePurchase(pid: string, outcome: string, note: string, staffLabel: string, refundCents = 0) {
  const p = getPurchase(pid)!;
  if (p.status !== 'disputed') fail(409, 'state', 'Nur gemeldete Käufe werden vom Team entschieden.');
  if (outcome !== 'complete' && outcome !== 'cancel' && outcome !== 'partial') fail(400, 'validation', 'Bitte wähle „abschließen“, „Teilerstattung“ oder „stornieren“.');
  if (outcome === 'partial' && p.payment_mode !== 'platform') fail(409, 'state', 'Bei privater Zahlung kann BringMove nichts erstatten.');
  tx(() => {
    run('UPDATE purchases SET resolved_at = ?, resolved_by = ?, resolution = ? WHERE id = ?', now(), staffLabel, outcome, p.id);
    if (outcome === 'partial') {
      const c = partialRefund(p.id, refundCents);
      event(p.id, `Teilerstattung an den Käufer: ${money(c)} (Entscheidung BringMove-Team)`);
      completePurchase(p.id, 'staff');
    } else if (outcome === 'complete') completePurchase(p.id, 'staff');
    else {
      run(`UPDATE purchases SET status = 'cancelled', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, now(), `Vom BringMove-Team storniert: ${note}`, p.id);
      run(`UPDATE items SET status = 'active', updated_at = ? WHERE id = ? AND status = 'reserved'`, now(), p.item_id);
      event(p.id, 'Vom BringMove-Team storniert');
      refundIfPaid(p.id);
    }
  });
  const title = one('SELECT title FROM items WHERE id = ?', p.item_id)?.title ?? '';
  for (const u of [p.buyer_id, p.seller_id]) notify(u, { type: 'market', important: true, link: { screen: 'market/purchase', params: { id: p.id } },
    title: outcome === 'complete' ? 'Kauf vom Team abgeschlossen' : outcome === 'partial' ? 'Teilerstattung vom Team' : 'Kauf vom Team storniert',
    body: `„${title}“: ${outcome === 'partial' ? `Der Käufer erhält ${money(refundCents)} zurück, der Kauf ist abgeschlossen. ` : ''}${note} Die Entscheidung hat ein Mensch getroffen. Wenn du nicht einverstanden bist, schreib uns im Support-Chat.` });
}
/** Gemeldete Nutzer (offene Meldungen, gruppiert) */
export function staffUserReports() {
  const ids = all(`SELECT target_id, COUNT(*) n, MAX(created_at) last FROM reports WHERE target_type = 'user' AND status = 'open' GROUP BY target_id ORDER BY last DESC LIMIT 200`);
  return ids.map(r => {
    const u = one('SELECT id, first_name, last_name, email, role, blocked_at FROM users WHERE id = ?', r.target_id);
    const rows = all(`SELECT id, reason, details, created_at, reporter_id, triage FROM reports WHERE target_type = 'user' AND target_id = ? AND status = 'open' ORDER BY created_at`, r.target_id);
    return {
      triage: worstTriage(rows),
      user: u ? { id: u.id, name: `${u.first_name} ${u.last_name}`, email: u.email, role: u.role, blocked: !!u.blocked_at } : { id: r.target_id, name: '–' },
      count: r.n, reports: rows.map(x => ({ id: x.id, triage: triageOf(x), reason: reportLabel(x.reason), details: x.details, at: x.created_at, by: x.reporter_id ? userName(x.reporter_id) : x.details?.startsWith('Automatisch erkannt') ? 'System' : 'ohne Konto' })),
    };
  }).sort(byTriage);
}
export function closeUserReports(uid: string, status: 'dismissed' | 'actioned', note: string) {
  for (const r of all(`SELECT id, reporter_id FROM reports WHERE target_type = 'user' AND target_id = ? AND status = 'open'`, uid)) {
    run('UPDATE reports SET status = ?, resolved_at = ?, note = ? WHERE id = ?', status, now(), note, r.id);
    if (r.reporter_id) notify(r.reporter_id, { type: 'market', title: 'Deine Meldung wurde geprüft', body: status === 'actioned' ? 'Danke! Wir haben Maßnahmen ergriffen.' : 'Danke! Wir haben das Konto geprüft und keinen Verstoß festgestellt.' });
  }
  if (status === 'dismissed') liftLocks(uid); // gesperrte Chats wieder öffnen (watch.ts)
}

export function registerMarketStaffRoutes(app: FastifyInstance) {
  app.get('/api/staff/market/purchases', async req => { requireStaff(req, 'market.read'); marketTick(); return staffPurchases(Q(req).status || 'disputed'); });
  app.post('/api/staff/market/purchases/:pid/resolve', async req => {
    const s = requireStaff(req, 'market.moderate'); const b = B(req); const note = str(b, 'note', { min: 5, max: 500 });
    const refundCents = Math.round(Number(String(b.refund ?? '0').replace(',', '.')) * 100);
    resolvePurchase(P(req).pid, String(b.outcome), note, s.label, refundCents);
    audit(s, b.outcome === 'complete' ? 'Kauf abgeschlossen (Streitfall)' : b.outcome === 'partial' ? `Teilerstattung ${money(refundCents)} (Streitfall)` : 'Kauf storniert (Streitfall)', P(req).pid, note); return { ok: true };
  });
  app.get('/api/staff/market/user-reports', async req => { requireStaff(req, 'market.read'); return staffUserReports(); });
  app.post('/api/staff/market/user-reports/:uid/close', async req => {
    const s = requireStaff(req, 'market.moderate'); const b = B(req); const st = b.status === 'actioned' ? 'actioned' : 'dismissed';
    const note = str(b, 'note', { optional: true, max: 300 }) || (st === 'actioned' ? 'Maßnahme ergriffen' : 'Kein Verstoß');
    closeUserReports(P(req).uid, st, note); audit(s, st === 'actioned' ? 'Nutzer-Meldungen: Maßnahme' : 'Nutzer-Meldungen: kein Verstoß', P(req).uid, note); return { ok: true };
  });
  app.get('/api/staff/market/promotions', async req => { requireStaff(req, 'market.read'); return staffPromotions(); });
  app.get('/api/staff/market/items', async req => { requireStaff(req, 'market.read'); return staffItems(Q(req).status || 'review'); });
  app.post('/api/staff/market/items/:iid/approve', async req => {
    const s = requireStaff(req, 'market.moderate'); approveItem(P(req).iid, s.label); audit(s, 'Inserat freigegeben', P(req).iid);
    try { checkSavedSearches(); } catch { /* nie die Freigabe scheitern lassen */ }
    return { ok: true };
  });
  app.post('/api/staff/market/items/:iid/remove', async req => {
    const s = requireStaff(req, 'market.moderate'); const reason = str(B(req), 'reason', { min: 5, max: 300 });
    removeItem(P(req).iid, reason, s.label); audit(s, 'Inserat entfernt', P(req).iid, reason); return { ok: true };
  });
}
