/* Laden-Profile: Geschäfte vor Ort zeigen sich mit Profil, Öffnungszeiten, Artikeln und Neuigkeiten; andere folgen und bewerten.
 *
 * Grundlage ist das vom Team freigegebene Händlerprofil (business.ts, Impressum). Nur solange es freigegeben ist, ist der Laden sichtbar.
 * Gekauft wird im Laden: Es gibt hier keine Bestellung und keine Zahlung. Eine Lieferung ist eine normale Transportanfrage.
 * Bewerten darf jedes bestätigte Konto einmal je Laden, nicht den eigenen. Ein Einkauf wird nicht geprüft, das steht so in der App.
 * Wie viel ein Laden zeigen kann, hängt am Tarif (shopplans.ts); Reservierungen, Aktionen, Filialen usw. stehen in shopextras.ts.
 * Vorerst nur Vorschau: im Live-Betrieb sehen ihn nur die freigegebenen Konten (shopsFor), für alle anderen 404 und in der App „Bald“.
 * Adresse: maßgeblich ist das Händlerprofil; street/zip/city in shops sind nur eine Kopie vom letzten Speichern. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { one, all, run, id, now, tx, type Row } from './db.ts';
import { config } from './config.ts';
import { fail, str, place, shortName } from './domain.ts';
import { requireAuth, type Auth } from './auth.ts';
import { businessPublic, isApprovedBusiness } from './business.ts';
import { requireVerifiedContact } from './terms.ts';
import { contactFindings } from './contact.ts';
import { notify } from './messaging.ts';
import { throttle, hitsFor, recordHit } from './ratelimit.ts';
import { uploadUrl } from './orders.ts';
import { requireStaff, audit } from './staff.ts';
import { openOrders, ordersExport } from './planorders.ts';
import { dropPlanOrder, payPlanOrder, grantPlan, limitsOf, planOf, subscriptionOut, PLANS } from './shopplans.ts';
import { assertPrivateAccount, requireShopAccount, samePhone } from './shopaccount.ts';
import { adsFor, branchesOut, count, extrasOut, isTeam, nearest, needShop, offersOut, rulesOf, shopOf } from './shopextras.ts';

type Body = Record<string, any>;
export const SHOP_CATEGORIES: Record<string, string> = {
  food: 'Lebensmittel & Feinkost', bakery: 'Bäckerei & Café', flowers: 'Blumen & Pflanzen', fashion: 'Mode & Schuhe', home: 'Möbel & Wohnen',
  tech: 'Technik & Elektronik', books: 'Bücher & Schreibwaren', sport: 'Sport & Fahrrad', health: 'Drogerie & Gesundheit', services: 'Dienstleistung & Handwerk', other: 'Sonstiges',
};
/** Lebensmittel sind als Transport nicht erlaubt → kein „Liefern lassen“ */
export const NO_DELIVERY = ['food', 'bakery'];
export const DAYS = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'] as const;
const DAY_NAME: Record<string, string> = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
export type Hours = Partial<Record<(typeof DAYS)[number], [string, string][]>>;
const DAY_MS = 86400_000;

const B = (r: FastifyRequest) => (r.body ?? {}) as Body;
const P = (r: FastifyRequest) => r.params as Record<string, string>;
export const optAuth = (r: FastifyRequest): Auth | null => { if (!r.headers.authorization) return null; try { return requireAuth(r); } catch { return null; } };
export const image = (pid?: string | null) => { const u = pid ? one('SELECT file FROM uploads WHERE id = ?', pid) : null; return u ? uploadUrl(u.file) : null; };
const active = (uid: string) => !!one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL AND blocked_at IS NULL', uid);
export const visible = (s: Row) => s.status === 'active' && !s.hidden_at && active(s.owner_id) && isApprovedBusiness(s.owner_id);
export const ownShop = (uid: string) => one('SELECT * FROM shops WHERE owner_id = ?', uid);
export function publicShop(sid: string, viewer?: string) {
  const s = one('SELECT * FROM shops WHERE id = ?', sid);
  if (!s || (!visible(s) && !isTeam(s, viewer))) fail(404, 'not_found', 'Diesen Laden gibt es nicht (mehr).');
  return s!;
}

/* ---------- Öffnungszeiten ---------- */
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export function parseHours(v: unknown): Hours {
  const out: Hours = {};
  if (!v || typeof v !== 'object') return out;
  for (const d of DAYS) {
    const list = (v as Body)[d]; if (!Array.isArray(list) || !list.length) continue;
    if (list.length > 2) fail(400, 'hours', `${DAY_NAME[d]}: höchstens zwei Zeiten.`);
    let last = -1;
    out[d] = list.map(r => {
      const [a, b] = Array.isArray(r) ? r.map(String) : [];
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(a ?? '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b ?? '')) fail(400, 'hours', `${DAY_NAME[d]}: Bitte Zeiten wie 09:00 angeben.`);
      if (mins(a) >= mins(b) || mins(a) <= last) fail(400, 'hours', `${DAY_NAME[d]}: Die Zeiten passen nicht zusammen.`);
      last = mins(b);
      return [a, b] as [string, string];
    });
  }
  return out;
}
/** Bundesweiter Feiertag an diesem Tag (JJJJ-MM-TT)? Feiertage einzelner Länder (z. B. Fronleichnam) sind nicht dabei, weil wir das Bundesland eines Geschäfts nicht speichern. */
export function holiday(iso: string): string | null {
  const fixed: Record<string, string> = { '01-01': 'Neujahr', '05-01': 'Tag der Arbeit', '10-03': 'Tag der Deutschen Einheit', '12-25': '1. Weihnachtstag', '12-26': '2. Weihnachtstag' };
  if (fixed[iso.slice(5)]) return fixed[iso.slice(5)];
  const y = Number(iso.slice(0, 4)), a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const off = Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1)) / 86400_000); // Tage seit Ostersonntag
  return ({ '-2': 'Karfreitag', '1': 'Ostermontag', '39': 'Christi Himmelfahrt', '50': 'Pfingstmontag' } as Record<string, string>)[off] ?? null;
}
/** Jetzt geöffnet? Rechnet in deutscher Zeit; ohne Angaben null. An Feiertagen gelten die Wochenzeiten nicht: Wir sagen dann nie „geöffnet“. */
export function openState(h: Hours, ts = now()): { open: boolean; label: string } | null {
  if (!DAYS.some(d => h[d]?.length)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ts).map(x => [x.type, x.value]));
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), t = Number(p.hour) * 60 + Number(p.minute);
  const today = `${p.year}-${p.month}-${p.day}`, off = (i: number) => holiday(new Date(Date.parse(today + 'T12:00:00Z') + i * 86400_000).toISOString().slice(0, 10));
  if (off(0)) return { open: false, label: `Heute ist Feiertag (${off(0)}). Bitte vorher nachfragen` };
  const current = h[DAYS[day]]?.find(r => t >= mins(r[0]) && t < mins(r[1]));
  if (current) return { open: true, label: `Geöffnet bis ${current[1]} Uhr` };
  for (let i = 0; i < 12; i++) {
    if (off(i)) continue;
    const r = h[DAYS[(day + i) % 7]]?.find(x => i > 0 || mins(x[0]) > t);
    if (r) return { open: false, label: `Geschlossen, öffnet ${i === 0 ? 'heute' : i === 1 ? 'morgen' : i > 6 ? `am ${new Date(Date.parse(today + 'T12:00:00Z') + i * 86400_000).toISOString().slice(5, 10).split('-').reverse().join('.')}.` : DAY_NAME[DAYS[(day + i) % 7]]} um ${r[0]} Uhr` };
  }
  return { open: false, label: 'Geschlossen' };
}

/* ---------- Ausgabe ---------- */
const articleOut = (a: Row) => ({ id: a.id, name: a.title, description: a.description || null, price: a.price_cents == null ? null : a.price_cents / 100, group: a.grp, image: image(a.image_id), imageId: a.image_id, available: !!a.available, paused: !!a.paused });
export const articles = (sid: string) => all('SELECT * FROM shop_products WHERE shop_id = ? ORDER BY grp IS NULL, created_at, rowid', sid);
/** Öffentlich sichtbar: nicht pausiert und innerhalb der Grenze des Tarifs */
export const shownArticles = (sid: string) => articles(sid).filter(a => !a.paused).slice(0, limitsOf(sid).articles);
const ratingOf = (sid: string) => { const r = one('SELECT COUNT(*) n, AVG(stars) a FROM shop_reviews WHERE shop_id = ? AND hidden = 0', sid)!; return { rating: r.n ? Math.round(r.a * 10) / 10 : null, ratingCount: r.n as number }; };
export function cardOut(s: Row, viewer?: string, from?: { lat: number; lng: number } | null) {
  const b = one('SELECT street, zip, city FROM business_sellers WHERE user_id = ?', s.owner_id), media = limitsOf(s.id).media;
  return {
    id: s.id, name: s.name, category: s.category, categoryName: SHOP_CATEGORIES[s.category], logo: media ? image(s.logo_id) : null, cover: media ? image(s.cover_id) : null,
    street: b?.street ?? null, zip: b?.zip ?? null, city: b?.city ?? null, open: openState(JSON.parse(s.hours)), ...ratingOf(s.id),
    followers: one('SELECT COUNT(*) n FROM shop_follows WHERE shop_id = ?', s.id)!.n as number, articleCount: Math.min(limitsOf(s.id).articles, one('SELECT COUNT(*) n FROM shop_products WHERE shop_id = ? AND paused = 0', s.id)!.n as number),
    following: !!viewer && !!one('SELECT 1 FROM shop_follows WHERE shop_id = ? AND user_id = ?', s.id, viewer), mine: isTeam(s, viewer), branchCount: branchesOut(s.id).length,
    km: from ? nearest(s, from, b?.zip) : null,
  };
}
const postOut = (p: Row) => ({ id: p.id, text: p.text, image: image(p.image_id), at: p.created_at });
function reviewOut(r: Row, viewer?: string) {
  const u = one('SELECT first_name, last_name FROM users WHERE id = ?', r.user_id);
  return { id: r.id, stars: r.stars, comment: r.comment || null, at: r.created_at, name: u ? shortName(u.first_name, u.last_name) : 'Gelöschtes Konto', reply: r.reply, replyAt: r.reply_at, mine: r.user_id === viewer };
}
function detailOut(s: Row, viewer?: string) {
  return {
    ...cardOut(s, viewer), about: s.description || null, website: s.website || null, hours: JSON.parse(s.hours) as Hours, delivery: !!s.delivery && !NO_DELIVERY.includes(s.category), published: s.status === 'active',
    articles: shownArticles(s.id).map(articleOut), offers: offersOut(s.id), branches: branchesOut(s.id), rules: rulesOf(s), posts: all('SELECT * FROM shop_posts WHERE shop_id = ? ORDER BY created_at DESC LIMIT 10', s.id).map(postOut),
    reviews: all('SELECT * FROM shop_reviews WHERE shop_id = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 50', s.id).map(r => reviewOut(r, viewer)), businessInfo: businessPublic(s.owner_id),
  };
}
/** „Mein Laden“ für Inhaber und Mitarbeiter; das Händlerprofil gehört immer zum Inhaber */
export function mineOut(uid: string) {
  const x = shopOf(uid), s = x?.s, owner = x ? x.owner : true, b = one('SELECT status, company_name FROM business_sellers WHERE user_id = ?', s?.owner_id ?? uid), l = s ? limitsOf(s.id) : PLANS.free.limits;
  return { business: (b?.status ?? null) as string | null, businessName: b?.company_name ?? null, categories: SHOP_CATEGORIES, owner, limits: { ...l, postsPer30Days: l.posts }, visible: !!s && visible(s), hiddenByTeam: !!s?.hidden_at,
    postsLeft: s ? postsLeft(s.id) : 0, logoId: s?.logo_id ?? null, coverId: s?.cover_id ?? null, logoUrl: image(s?.logo_id), coverUrl: image(s?.cover_id), deliveryWanted: s ? !!s.delivery : true,
    shop: s ? { ...detailOut(s, uid), articles: articles(s.id).map(articleOut) } : null, extras: s ? extrasOut(s, owner) : null };
}
const postsLeft = (sid: string) => Math.max(0, limitsOf(sid).posts - (one('SELECT COUNT(*) n FROM shop_post_log WHERE shop_id = ? AND created_at > ?', sid, now() - 30 * DAY_MS)!.n as number));

/* ---------- Eingaben ---------- */
/** `keep`: schon gespeichertes Foto darf bleiben, auch wenn es jemand anderes aus dem Laden hochgeladen hat */
function picture(b: Body, key: string, uid: string, keep?: string | null): string | null {
  const v = b[key]; if (v == null || v === '') return null;
  if (keep && String(v) === keep) return keep;
  const u = one('SELECT file FROM uploads WHERE id = ? AND user_id = ?', String(v), uid) ?? fail(400, 'photos', 'Foto nicht gefunden. Bitte lade es erneut hoch.');
  if (!uploadUrl(u!.file)) fail(400, 'photos', 'Dieses Foto kann hier nicht verwendet werden.'); // Prüfunterlagen bleiben privat
  return String(v);
}
/** Kontaktdaten stehen im Impressum; in Texten sind sie nicht nötig */
export function clean(text: string, where: string) {
  const found = contactFindings(text);
  if (found.length) fail(400, 'contact_blocked', `Bitte entferne aus ${where}: ${found.join(', ')}. Deine Kontaktdaten stehen schon im Impressum.`);
  return text;
}
/** Eigene Webseite: nur https, steht getrennt vom Text im Profil */
function website(v: unknown): string {
  const t = String(v ?? '').trim(); if (!t) return '';
  let u: URL | null = null; try { u = new URL(t); } catch { /* unten */ }
  if (t.length > 120 || /\s/.test(t) || u?.protocol !== 'https:' || !u.hostname.includes('.') || u.username) fail(400, 'website', 'Bitte gib die Webseite mit https:// an, zum Beispiel https://www.mein-laden.de.');
  return t;
}
/** Wer dem Laden folgt, erfährt von neuen Artikeln – höchstens einmal am Tag je Laden, nicht bei hochgeladenen Listen */
function tellNewArticle(s: Row, title: string) {
  if (!visible(s) || hitsFor('shopnews:' + s.id, DAY_MS) > 0) return;
  recordHit('shopnews:' + s.id);
  for (const f of all('SELECT user_id FROM shop_follows WHERE shop_id = ?', s.id)) if (active(f.user_id)) notify(f.user_id, { type: 'shop', title: `Neu bei ${s.name}`, body: title, link: { screen: 'shops/shop', params: { id: s.id } } });
}
export function parseArticle(b: Body, uid: string, keep?: string | null) {
  const raw = b.price == null || b.price === '' ? null : Number(String(b.price).replace(',', '.'));
  if (raw != null && !(raw >= 0.01 && raw <= 100000)) fail(400, 'price', 'Bitte prüfe den Preis.');
  return { title: clean(str(b, 'name', { min: 2, max: 80 }), 'dem Namen'), description: clean(str(b, 'description', { optional: true, max: 500 }), 'der Beschreibung'), price_cents: raw == null ? null : Math.round(raw * 100),
    grp: str(b, 'group', { optional: true, max: 40 }) || null, image_id: picture(b, 'imageId', uid, keep), available: b.available === false ? 0 : 1 };
}

/** Darf dieses Konto den Laden-Bereich sehen? Für alle offen (config.shops) oder Vorschau im Live-Betrieb mit bestätigter E-Mail-Adresse */
export function shopsFor(uid?: string): boolean {
  if (config.shops) return true;
  const u = uid && config.shopsPreviewEmails.length ? one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid) : null;
  return !!u?.email_verified && config.shopsPreviewEmails.includes(String(u.email).toLowerCase());
}

export function registerShopRoutes(app: FastifyInstance) {
  /* Im Live-Betrieb ist der ganze Bereich auch am Server aus, außer für freigegebene Konten (shopsFor). Die Konsole prüft die Rechte selbst */
  app.addHook('onRequest', async req => {
    if (config.shops || !/^\/api\/(shops?|staff\/shops)([/?]|$)/.test(req.url)) return;
    if (req.url.startsWith('/api/staff/') ? !config.shopsPreviewEmails.length : !shopsFor(optAuth(req)?.userId)) fail(404, 'not_found', 'Nicht gefunden.');
  });

  /* Ansehen, auch ohne Konto */
  app.get('/api/shops', async req => {
    const viewer = optAuth(req)?.userId, q = (req.query ?? {}) as Record<string, string>;
    const from = /^\d{5}$/.test(q.zip ?? '') ? place(q.zip) : null, term = String(q.q ?? '').trim().toLowerCase().slice(0, 60);
    const rows = all(`SELECT * FROM shops WHERE status = 'active' AND hidden_at IS NULL ORDER BY created_at DESC LIMIT 500`)
      .filter(s => (!q.cat || s.category === q.cat) && visible(s))
      .filter(s => !term || [s.name, s.description, SHOP_CATEGORIES[s.category]].some(t => t.toLowerCase().includes(term)) || shownArticles(s.id).some(a => a.title.toLowerCase().includes(term)));
    let list = rows.map(s => cardOut(s, viewer, from));
    if (q.following === '1') list = list.filter(s => s.following);
    if (from) list.sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999)); // sonst: neueste zuerst
    // Werbeplätze getrennt und gekennzeichnet; nicht bei der Suche und nicht unter „Ich folge“
    return { categories: SHOP_CATEGORIES, shops: list.slice(0, 100), ads: term || q.following === '1' ? [] : adsFor(req, q.cat, viewer, from) };
  });
  app.get('/api/shops/:sid', async req => { const v = optAuth(req)?.userId, s = publicShop(P(req).sid, v); if (visible(s)) count(req, s, 'view'); return detailOut(s, v); });

  /* Folgen */
  app.post('/api/shops/:sid/follow', async req => {
    const a = requireAuth(req), s = publicShop(P(req).sid, a.userId);
    if (isTeam(s, a.userId)) fail(400, 'own_shop', 'Das ist dein eigener Laden.');
    if (B(req).follow !== false) assertPrivateAccount(a.userId);
    if (B(req).follow === false) run('DELETE FROM shop_follows WHERE shop_id = ? AND user_id = ?', s.id, a.userId);
    else run('INSERT OR IGNORE INTO shop_follows (shop_id, user_id, created_at) VALUES (?,?,?)', s.id, a.userId, now());
    return detailOut(s, a.userId);
  });

  /* Bewerten */
  app.put('/api/shops/:sid/review', async req => {
    const a = requireAuth(req), s = publicShop(P(req).sid, a.userId), b = B(req);
    if (isTeam(s, a.userId) || samePhone(a.userId, s.owner_id)) fail(403, 'own_shop', 'Den eigenen Laden kannst du nicht bewerten.');
    assertPrivateAccount(a.userId);
    requireVerifiedContact(a.userId, 'zu bewerten');
    throttle('shopreview:' + a.userId, 10, 3600_000, 'Du hast gerade viele Bewertungen geschrieben. Bitte versuche es später erneut.');
    const stars = Number(b.stars); if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, 'stars', 'Bitte wähle 1 bis 5 Sterne.');
    const comment = str(b, 'comment', { optional: true, max: 600 });
    if (comment && contactFindings(comment).length) fail(400, 'contact_blocked', 'Bitte schreib keine Kontaktdaten in die Bewertung.');
    const old = one('SELECT id, hidden FROM shop_reviews WHERE shop_id = ? AND user_id = ?', s.id, a.userId);
    if (old?.hidden) fail(403, 'review_hidden', 'Deine Bewertung wurde vom Team ausgeblendet. Bei Fragen hilft dir der Support.');
    // Geänderte Bewertung: Die alte Antwort des Ladens passt dann nicht mehr
    if (old) run('UPDATE shop_reviews SET stars = ?, comment = ?, created_at = ?, reply = NULL, reply_at = NULL WHERE id = ?', stars, comment, now(), old.id);
    else run('INSERT INTO shop_reviews (id, shop_id, user_id, stars, comment, hidden, created_at) VALUES (?,?,?,?,?,0,?)', id('sr'), s.id, a.userId, stars, comment, now());
    if (!old) notify(s.owner_id, { type: 'shop', title: 'Neue Bewertung für deinen Laden', body: `${stars} von 5 Sternen${comment ? `: „${comment.slice(0, 80)}“` : ''}`, link: { screen: 'shops/shop', params: { id: s.id } } });
    return detailOut(s, a.userId);
  });
  app.delete('/api/shops/:sid/review', async req => { const a = requireAuth(req), s = publicShop(P(req).sid, a.userId); run('DELETE FROM shop_reviews WHERE shop_id = ? AND user_id = ? AND hidden = 0', s.id, a.userId); return detailOut(s, a.userId); });

  /* Melden (DSA Art. 16): landet bei den Nutzer-Meldungen in der Konsole */
  app.post('/api/shops/:sid/report', async req => {
    const a = requireAuth(req), s = publicShop(P(req).sid, a.userId), b = B(req);
    throttle('shopreport:' + a.userId, 10, 3600_000, 'Zu viele Meldungen. Bitte versuche es später erneut.');
    const r = b.reviewId ? one('SELECT * FROM shop_reviews WHERE id = ? AND shop_id = ?', String(b.reviewId), s.id) ?? fail(404, 'not_found', 'Bewertung nicht gefunden.') : null;
    const target = r ? r.user_id : s.owner_id; if (target === a.userId) fail(400, 'validation', 'Du kannst dich nicht selbst melden.');
    const what = r ? `Bewertung ${r.id} zum Laden „${s.name}“: „${r.comment || `${r.stars} Sterne`}“` : `Laden-Profil „${s.name}“ (${s.id})`;
    run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,'user',?,?,'other',?,'open',?)`, id('rp'), target, a.userId, `${what} · ${str(b, 'details', { min: 5, max: 800 })}`, now());
    return { ok: true };
  });

  /* Eigener Laden */
  app.get('/api/shop/mine', async req => mineOut(requireAuth(req).userId));
  app.put('/api/shop/mine', async req => {
    const a = requireAuth(req), b = B(req), old = ownShop(a.userId);
    if (!old && shopOf(a.userId)) fail(403, 'owner_only', 'Das kann nur der Inhaber des Ladens.');
    if (!old) requireShopAccount(a.userId, 'einen Laden');
    const biz = one('SELECT street, zip, city FROM business_sellers WHERE user_id = ?', a.userId) ?? fail(409, 'business_required', 'Bitte gib zuerst dein Händlerprofil mit Impressum an.');
    const category = str(b, 'category', { max: 20 }); if (!SHOP_CATEGORIES[category]) fail(400, 'validation', 'Bitte wähle eine Kategorie.');
    const f = { name: clean(str(b, 'name', { min: 2, max: 60 }), 'dem Namen'), category, description: clean(str(b, 'about', { optional: true, max: 600 }), 'der Beschreibung'), website: website(b.website), street: biz!.street, zip: biz!.zip, city: biz!.city, hours: JSON.stringify(parseHours(b.hours)),
      // Feld fehlt = bisheriges Foto behalten, leer = entfernen
      logo_id: b.logoId === undefined ? old?.logo_id ?? null : picture(b, 'logoId', a.userId, old?.logo_id), cover_id: b.coverId === undefined ? old?.cover_id ?? null : picture(b, 'coverId', a.userId, old?.cover_id), delivery: b.delivery ? 1 : 0, status: b.published === false ? 'hidden' : 'active' };
    // Logo und Titelbild gehören zu Plus; schon gespeicherte bleiben liegen, bis der Tarif sie wieder zeigt
    if (!(old && limitsOf(old.id).media) && ((f.logo_id && f.logo_id !== old?.logo_id) || (f.cover_id && f.cover_id !== old?.cover_id))) fail(403, 'plan_required', `Logo und Titelbild gibt es mit ${PLANS.plus.name}.`);
    const k = Object.keys(f) as (keyof typeof f)[];
    if (old) run(`UPDATE shops SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map(x => f[x]), now(), old.id);
    else run(`INSERT INTO shops (id, owner_id, ${k.join(', ')}, created_at, updated_at) VALUES (?,?,${k.map(() => '?').join(',')},?,?)`, id('sh'), a.userId, ...k.map(x => f[x]), now(), now());
    return mineOut(a.userId);
  });
  app.delete('/api/shop/mine', async req => {
    const a = requireAuth(req), s = ownShop(a.userId) ?? fail(404, 'not_found', 'Du hast keinen Laden.'), sub = subscriptionOut(s!.id);
    if (sub.interval && sub.interval !== 'grant' && !sub.cancelled && !sub.transfer) fail(409, 'plan_active', 'Bitte kündige zuerst dein Abo.');
    if (one(`SELECT 1 FROM shop_reservations WHERE shop_id = ? AND status IN ('open','ready')`, s!.id)) fail(409, 'open_reservations', 'Es gibt noch offene Reservierungen. Bitte schließe sie zuerst ab.');
    tx(() => forgetOwnShop(s!));
    return mineOut(a.userId);
  });
  app.post('/api/shop/articles', async req => {
    const a = requireAuth(req), s = needShop(a.userId), f = parseArticle(B(req), a.userId), k = Object.keys(f) as (keyof typeof f)[];
    const max = limitsOf(s.id).articles;
    if (shownArticles(s.id).length >= max) fail(409, 'article_limit', `Mit ${PLANS[planOf(s.id)].name} kannst du bis zu ${max} Artikel zeigen. Pausiere oder lösche einen, um einen neuen anzulegen.`);
    if (one('SELECT COUNT(*) n FROM shop_products WHERE shop_id = ?', s.id)!.n >= PLANS.business.limits.articles) fail(409, 'article_limit', 'Du hast sehr viele pausierte Artikel. Bitte lösche einige.');
    run(`INSERT INTO shop_products (id, shop_id, ${k.join(', ')}, created_at, updated_at) VALUES (?,?,${k.map(() => '?').join(',')},?,?)`, id('sa'), s.id, ...k.map(x => f[x]), now(), now());
    if (f.available) tellNewArticle(s, f.title);
    return mineOut(a.userId);
  });
  const ownRow = (table: 'shop_products' | 'shop_posts', req: FastifyRequest) => {
    const a = requireAuth(req), s = needShop(a.userId), r = one(`SELECT * FROM ${table} WHERE id = ? AND shop_id = ?`, P(req).rid, s.id) ?? fail(404, 'not_found', 'Eintrag nicht gefunden.');
    return { a, s, r: r! };
  };
  app.put('/api/shop/articles/:rid', async req => {
    const { a, r } = ownRow('shop_products', req), f = parseArticle(B(req), a.userId, r.image_id), k = Object.keys(f) as (keyof typeof f)[];
    run(`UPDATE shop_products SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map(x => f[x]), now(), r.id);
    return mineOut(a.userId);
  });
  app.delete('/api/shop/articles/:rid', async req => { const { a, r } = ownRow('shop_products', req); run('DELETE FROM shop_products WHERE id = ?', r.id); return mineOut(a.userId); });

  /* Neuigkeiten: gehen an alle, die dem Laden folgen */
  app.post('/api/shop/posts', async req => {
    const a = requireAuth(req), s = needShop(a.userId), b = B(req);
    if (!limitsOf(s.id).posts) fail(403, 'plan_required', `Neuigkeiten gibt es mit ${PLANS.plus.name}.`);
    if (!visible(s)) fail(409, 'not_visible', 'Neuigkeiten gehen, sobald dein Laden sichtbar ist.');
    if (!postsLeft(s.id)) fail(409, 'post_limit', `Du kannst in 30 Tagen ${limitsOf(s.id).posts} Neuigkeiten veröffentlichen.`);
    const text = clean(str(b, 'text', { min: 5, max: 400 }), 'der Neuigkeit'), t = now(), img = picture(b, 'imageId', a.userId);
    run('INSERT INTO shop_posts (id, shop_id, text, image_id, created_at) VALUES (?,?,?,?,?)', id('sp'), s.id, text, img, t);
    run('INSERT INTO shop_post_log (shop_id, created_at) VALUES (?,?)', s.id, t); // zählt auch nach dem Löschen, sonst wäre die Zahl der Mitteilungen unbegrenzt
    for (const f of all('SELECT user_id FROM shop_follows WHERE shop_id = ?', s.id)) if (active(f.user_id)) notify(f.user_id, { type: 'shop', title: `Neues von ${s.name}`, body: text.slice(0, 140), link: { screen: 'shops/shop', params: { id: s.id } } });
    return mineOut(a.userId);
  });
  app.delete('/api/shop/posts/:rid', async req => { const { a, r } = ownRow('shop_posts', req); run('DELETE FROM shop_posts WHERE id = ?', r.id); return mineOut(a.userId); });
  app.post('/api/shop/reviews/:rid/reply', async req => {
    const a = requireAuth(req), s = needShop(a.userId), r = one('SELECT * FROM shop_reviews WHERE id = ? AND shop_id = ? AND hidden = 0', P(req).rid, s.id) ?? fail(404, 'not_found', 'Bewertung nicht gefunden.');
    const reply = clean(str(B(req), 'reply', { min: 2, max: 400 }), 'der Antwort');
    run('UPDATE shop_reviews SET reply = ?, reply_at = ? WHERE id = ?', reply, now(), r!.id);
    notify(r!.user_id, { type: 'shop', title: `${s.name} hat geantwortet`, body: reply.slice(0, 140), link: { screen: 'shops/shop', params: { id: s.id } } });
    return detailOut(s, a.userId);
  });

  /* Konsole */
  app.get('/api/staff/shops', async req => {
    requireStaff(req, 'market.read');
    return all('SELECT * FROM shops ORDER BY created_at DESC LIMIT 300').map(s => ({ ...cardOut(s), plan: subscriptionOut(s.id), userId: s.owner_id, visible: visible(s), published: s.status === 'active', hiddenReason: s.hidden_at ? s.hidden_reason : null, about: s.description || null, website: s.website || null,
      reviews: all('SELECT * FROM shop_reviews WHERE shop_id = ? ORDER BY created_at DESC LIMIT 50', s.id).map(r => ({ ...reviewOut(r), hidden: !!r.hidden })) }));
  });
  app.post('/api/staff/shops/:sid/visibility', async req => {
    const st = requireStaff(req, 'market.moderate'), s = one('SELECT * FROM shops WHERE id = ?', P(req).sid) ?? fail(404, 'not_found', 'Laden nicht gefunden.'), hide = B(req).hidden !== false;
    const reason = hide ? str(B(req), 'reason', { min: 5, max: 300 }) : null;
    run('UPDATE shops SET hidden_at = ?, hidden_reason = ? WHERE id = ?', hide ? now() : null, reason, s!.id);
    notify(s!.owner_id, { type: 'shop', important: true, title: hide ? 'Dein Laden ist nicht mehr sichtbar' : 'Dein Laden ist wieder sichtbar', body: reason ?? 'Kunden können deinen Laden wieder ansehen.', link: { screen: 'shops/mine' } });
    audit(st, hide ? 'Laden ausgeblendet' : 'Laden wieder eingeblendet', s!.id, reason ?? s!.name);
    return { ok: true };
  });
  /* Kostenloser Testzeitraum, z. B. für Gründungspartner. Ein gebuchtes Abo ändert das Team hier nicht */
  app.post('/api/staff/shops/:sid/plan', async req => {
    const st = requireStaff(req, 'market.business'), s = one('SELECT * FROM shops WHERE id = ?', P(req).sid) ?? fail(404, 'not_found', 'Laden nicht gefunden.'), b = B(req);
    grantPlan(s!, b.plan, b.days);
    audit(st, b.plan === 'free' ? 'Laden-Testzeitraum beendet' : 'Laden-Testzeitraum freigeschaltet', s!.id, b.plan === 'free' ? s!.name : `${s!.name}: ${b.plan}, ${b.days} Tage`);
    return { ok: true };
  });
  /* Abo per Überweisung: Geldeingang bestätigen oder Bestellung schließen (planorders.ts) */
  app.get('/api/staff/shop-orders', async req => { requireStaff(req, 'market.business'); return openOrders(); });
  app.post('/api/staff/shop-orders/:oid/paid', async req => {
    const st = requireStaff(req, 'market.business');
    if (B(req).confirm !== true) fail(400, 'confirm', 'Bitte bestätige, dass das Geld auf dem Konto ist.');
    const r = payPlanOrder(P(req).oid, st.userId ?? st.label);
    audit(st, 'Laden-Abo: Zahlung bestätigt', P(req).oid, `${r.shop}, Rechnung ${r.invoice}`);
    return r;
  });
  app.post('/api/staff/shop-orders/:oid/cancel', async req => {
    const st = requireStaff(req, 'market.business'), o = dropPlanOrder(P(req).oid, st.userId ?? st.label);
    audit(st, 'Laden-Abo: Bestellung geschlossen', P(req).oid, o.code);
    return { ok: true };
  });
  app.post('/api/staff/shops/reviews/:rid/visibility', async req => {
    const st = requireStaff(req, 'reviews.moderate'), r = one('SELECT * FROM shop_reviews WHERE id = ?', P(req).rid) ?? fail(404, 'not_found', 'Bewertung nicht gefunden.'), hide = B(req).hidden !== false;
    run('UPDATE shop_reviews SET hidden = ? WHERE id = ?', hide ? 1 : 0, r!.id);
    audit(st, hide ? 'Laden-Bewertung ausgeblendet' : 'Laden-Bewertung eingeblendet', r!.id, String(r!.comment ?? '').slice(0, 120));
    return { ok: true };
  });
}

function forgetOwnShop(s: Row) {
  for (const t of ['shop_products', 'shop_posts', 'shop_post_log', 'shop_follows', 'shop_reviews']) run(`DELETE FROM ${t} WHERE shop_id = ?`, s.id);
  run('DELETE FROM shops WHERE id = ?', s.id);
}
/** Kontolöschung: Laden mit allem, was dazugehört, eigene Bewertungen und gefolgte Läden */
export function forgetShops(uid: string) {
  const s = ownShop(uid);
  if (s) forgetOwnShop(s);
  run('DELETE FROM shop_staff WHERE user_id = ?', uid); run('DELETE FROM shop_reservations WHERE user_id = ?', uid);
  run('DELETE FROM shop_follows WHERE user_id = ?', uid); run('DELETE FROM shop_reviews WHERE user_id = ?', uid);
}
/** für Datenauskunft */
export function shopExport(uid: string) {
  const s = ownShop(uid), when = (t: number) => new Date(t).toISOString(), nameOf = (sid: string) => one('SELECT name FROM shops WHERE id = ?', sid)?.name ?? null;
  return { meinLaden: s ? { name: s.name, kategorie: SHOP_CATEGORIES[s.category], beschreibung: s.description, webseite: s.website, oeffnungszeiten: JSON.parse(s.hours), artikel: articles(s.id).map(a => ({ name: a.title, beschreibung: a.description, preis: a.price_cents == null ? null : a.price_cents / 100 })),
    neuigkeiten: all('SELECT text, created_at FROM shop_posts WHERE shop_id = ?', s.id).map(p => ({ text: p.text, am: when(p.created_at) })),
    abo: subscriptionOut(s.id), aboBestellungen: ordersExport(uid), filialen: branchesOut(s.id), aktionen: offersOut(s.id) } : null,
  mitarbeitIn: (() => { const m = one('SELECT shop_id, created_at FROM shop_staff WHERE user_id = ?', uid); return m ? { laden: nameOf(m.shop_id), seit: when(m.created_at) } : null; })(),
  reservierungen: all('SELECT * FROM shop_reservations WHERE user_id = ?', uid).map(r => ({ laden: nameOf(r.shop_id), artikel: r.article_name, anzahl: r.qty, nachricht: r.note, stand: r.status, am: when(r.created_at) })),
  gefolgt: all('SELECT shop_id, created_at FROM shop_follows WHERE user_id = ?', uid).map(f => ({ laden: nameOf(f.shop_id), seit: when(f.created_at) })),
  bewertungen: all('SELECT shop_id, stars, comment, created_at FROM shop_reviews WHERE user_id = ?', uid).map(r => ({ laden: nameOf(r.shop_id), sterne: r.stars, text: r.comment, am: when(r.created_at) })) };
}
