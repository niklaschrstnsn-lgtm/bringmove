/* Anzeigen von Geschäften auf der Startseite der Kunden und in der Community (Wunsch Eigentümer 25.12.2026).
 *
 * Ablauf: Geschäft bestellt in der App → das Team prüft Text und Bild → das Geschäft bekommt die Bankverbindung → das Team bestätigt den
 * Geldeingang in der Konsole → erst dann läuft die Anzeige AD_DAYS Tage, und die Rechnung steht in der App. Wird abgelehnt, war nie etwas zu zahlen.
 *  - Nur Geschäfte mit freigegebener Webseite (local.ts): Name, Adresse und Impressum sind dann geprüft. Die Anzeige führt immer auf diese Seite.
 *  - Je Platz höchstens MAX_PER_PLACE Anzeigen gleichzeitig, sie wechseln stündlich. So bekommt jede einen festen Mindestanteil.
 *  - Alle Kunden sehen dieselben Anzeigen, es gibt keine Auswahl nach Person. Immer als „Anzeige“ und mit dem Namen des Geschäfts gekennzeichnet.
 *  - Gezählt wird, wie viele Leute sie gesehen und angetippt haben (jede Person einmal am Tag), nie wer.
 *  - Es wird nie etwas abgebucht, und nichts verlängert sich von selbst.
 * Bereich live aus, bis der Inhaber ihn einschaltet (switches.ts, config.ads). Preise: config.adPrices. */
import { randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, money, str } from './domain.ts';
import { requireAuth } from './auth.ts';
import { throttle, hitsFor, recordHit } from './ratelimit.ts';
import { notify } from './messaging.ts';
import { uploadUrl } from './orders.ts';
import { dropPhoto, ownPhoto } from './groups.ts';
import { isShopAccount } from './shopaccount.ts';
import { siteCardOf } from './local.ts';
import { payTo, invoiceReady, writeInvoice } from './planorders.ts';
import { riskCheck } from './market.ts';
import { audit, requireStaff } from './staff.ts';

const DAY = 86400_000, HOUR = 3600_000;
export const AD_DAYS = 7, AD_PAY_DAYS = 7, MAX_PER_PLACE = 4;
type Place = 'home' | 'community' | 'market';
const PLACES: Record<Place, { name: string; text: string }> = {
  home: { name: 'Startseite', text: 'Für alle Kunden, direkt auf der ersten Seite der App.' },
  community: { name: 'Community', text: 'Für alle, die in den Gruppen aus Darmstadt und Umgebung unterwegs sind.' },
  market: { name: 'Marktplatz', text: 'Für alle, die gerade etwas kaufen wollen, mitten in der Liste der Artikel.' },
};
const isPlace = (v: unknown): v is Place => typeof v === 'string' && Object.hasOwn(PLACES, v);
type Size = 'small' | 'medium' | 'large';
/** Größen: Höhe der Karte in der App (AdSlot.tsx) und wie viel Text hineinpasst */
const SIZES: Record<Size, { name: string; text: string; maxText: number }> = {
  small: { name: 'Klein', text: 'Schmale Zeile mit kleinem Bild', maxText: 45 }, medium: { name: 'Mittel', text: 'Karte mit Bild und kurzem Text', maxText: 90 }, large: { name: 'Groß', text: 'Breites Bild über die ganze Karte', maxText: 140 },
};
const SIZE_IDS = Object.keys(SIZES) as Size[], isSize = (v: unknown): v is Size => typeof v === 'string' && Object.hasOwn(SIZES, v);
const price = (p: Place, s: Size) => { const n = Number(config.adPrices.split(',')[Object.keys(PLACES).indexOf(p) * SIZE_IDS.length + SIZE_IDS.indexOf(s)]); return Number.isInteger(n) && n > 0 ? n : null; };
const image = (uid: string | null) => { const u = uid ? one('SELECT file FROM uploads WHERE id = ?', uid) : null; return u ? uploadUrl(u.file) : null; };
const label = (a: Row) => `Anzeige „${PLACES[a.place as Place].name}“ (${SIZES[a.size as Size].name.toLowerCase()}), ${AD_DAYS} Tage`;
const TAKEN = `status IN ('review','accepted','running')`;
/** Wann wird der nächste Platz frei? null = es ist einer frei, 0 = noch nicht absehbar */
function nextFree(p: Place): number | null {
  const rows = all(`SELECT status, ends_at FROM business_ads WHERE place = ? AND ${TAKEN}`, p), ends = rows.filter(r => r.status === 'running').map(r => r.ends_at as number);
  return rows.length < MAX_PER_PLACE ? null : ends.length ? Math.min(...ends) : 0;
}
const placesOut = () => (Object.keys(PLACES) as Place[]).map(p => ({ id: p, ...PLACES[p], days: AD_DAYS, sizes: SIZE_IDS.map(s => { const c = price(p, s); return { id: s, ...SIZES[s], price: c === null ? null : c / 100 }; }), fullUntil: nextFree(p) }));

const adOut = (a: Row) => ({
  id: a.id as string, place: a.place as Place, placeName: PLACES[a.place as Place].name, size: a.size as Size, sizeName: SIZES[a.size as Size].name, title: a.title as string, text: a.text as string, image: image(a.image_id) ?? siteCardOf(a.owner_id)?.image ?? null, status: a.status as string,
  amount: a.amount_cents / 100, at: a.created_at as number, startsAt: a.starts_at as number | null, endsAt: a.ends_at as number | null, reason: a.reason as string | null, seen: a.seen as number, taps: a.taps as number,
  pay: a.status === 'accepted' ? { ...payTo(), code: a.code as string, dueAt: a.due_at as number } : null, invoice: a.invoice_no as string | null,
});
const mineOut = (uid: string) => ({ open: config.ads && invoiceReady(), site: siteCardOf(uid), places: placesOut(), ads: all('SELECT * FROM business_ads WHERE owner_id = ? AND hidden = 0 ORDER BY created_at DESC, rowid DESC LIMIT 60', uid).map(adOut) });
const getAd = (aid: string) => one('SELECT * FROM business_ads WHERE id = ?', aid) ?? fail(404, 'not_found', 'Anzeige nicht gefunden.')!;
const set = (a: Row, from: string, sql: string, ...v: any[]) => { if (Number(run(`UPDATE business_ads SET ${sql} WHERE id = ? AND status = ?`, ...v, a.id, from).changes) !== 1) fail(409, 'state', 'Der Stand hat sich geändert. Bitte neu laden.'); };
const tell = (a: Row, title: string, body: string, reminder = false) => notify(a.owner_id, { type: 'shop', title, body, important: !reminder, reminder, link: { screen: 'local/ads' } });

/** Welche Anzeige steht gerade auf dem Platz? Wechselt stündlich der Reihe nach, damit jede gleich oft dran ist */
export function currentAd(p: Place, t = now()): Row | null {
  const rows = all(`SELECT * FROM business_ads WHERE place = ? AND status = 'running' AND ends_at > ? ORDER BY starts_at, id`, p, t).filter(a => siteCardOf(a.owner_id));
  return rows.length ? rows[Math.floor(t / HOUR) % rows.length] : null;
}
const once = (what: string, a: Row, uid: string, column: 'seen' | 'taps') => {
  const key = `ad-${what}:${a.id}:${uid}`; if (a.owner_id === uid || hitsFor(key, DAY)) return;
  recordHit(key); run(`UPDATE business_ads SET ${column} = ${column} + 1 WHERE id = ?`, a.id);
};

/** Fristen: nicht bezahlt → geschlossen, abgelaufen → beendet mit den Zahlen */
export function adsTick(t = now()) {
  for (const a of all(`SELECT * FROM business_ads WHERE status = 'accepted' AND due_at < ?`, t)) { run(`UPDATE business_ads SET status = 'cancelled', reason = 'Nicht rechtzeitig bezahlt' WHERE id = ?`, a.id); tell(a, 'Anzeige geschlossen', 'Es ist keine Zahlung angekommen. Du kannst jederzeit neu bestellen.', true); }
  for (const a of all(`SELECT * FROM business_ads WHERE status = 'running' AND ends_at <= ?`, t)) { run(`UPDATE business_ads SET status = 'ended' WHERE id = ?`, a.id); tell(a, 'Deine Anzeige ist beendet', `${a.seen} ${a.seen === 1 ? 'Person hat' : 'Personen haben'} sie gesehen, ${a.taps} ${a.taps === 1 ? 'hat' : 'haben'} darauf getippt. Sie verlängert sich nicht von selbst.`, true); }
}

export function registerAdRoutes(app: FastifyInstance) {
  const P = (r: FastifyRequest) => r.params as Record<string, string>, B = (r: FastifyRequest) => (r.body ?? {}) as Record<string, any>;
  const live = () => { if (!config.ads) fail(404, 'not_found', 'Werbung gibt es noch nicht.'); };

  /* Kunden: die Anzeige des Platzes */
  app.get('/api/ads/:place', async req => {
    const a = requireAuth(req), p = P(req).place; if (!config.ads || !isPlace(p) || isShopAccount(a.userId)) return { ad: null };
    const ad = currentAd(p); if (!ad) return { ad: null };
    const s = siteCardOf(ad.owner_id)!; once('seen', ad, a.userId, 'seen');
    return { ad: { id: ad.id, size: ad.size, title: ad.title, text: ad.text, image: image(ad.image_id) ?? s.image, name: s.name, slug: s.slug } };
  });
  app.post('/api/ads/:aid/tap', async req => { const a = requireAuth(req), ad = one(`SELECT * FROM business_ads WHERE id = ? AND status = 'running'`, P(req).aid); if (ad && !isShopAccount(a.userId)) once('tap', ad, a.userId, 'taps'); return { ok: true }; });

  /* Geschäft: buchen, ansehen, zurückziehen */
  app.get('/api/biz-ads', async req => { const a = requireAuth(req); live(); return mineOut(a.userId); });
  app.get('/api/biz-ads/invoices/:aid', async req => { const a = requireAuth(req), r = one('SELECT owner_id, invoice FROM business_ads WHERE id = ? AND invoice IS NOT NULL', P(req).aid); if (!r || r.owner_id !== a.userId) fail(404, 'not_found', 'Diese Rechnung gibt es nicht.'); return JSON.parse(r!.invoice); });
  app.post('/api/biz-ads', async req => {
    const a = requireAuth(req), b = B(req), p = b.place, size = b.size ?? 'medium'; live();
    if (!invoiceReady()) fail(409, 'closed', 'Anzeigen lassen sich gerade nicht bestellen.');
    if (!isPlace(p)) fail(400, 'validation', 'Bitte wähle einen Platz aus.');
    if (!isSize(size)) fail(400, 'validation', 'Bitte wähle eine Größe aus.');
    const site = siteCardOf(a.userId) ?? fail(409, 'no_site', 'Anzeigen gehen, sobald deine Webseite geprüft und online ist.');
    if (site!.test && !config.dev) fail(409, 'test_site', 'Für die Testseite gibt es keine Anzeigen.');
    const cents = price(p as Place, size as Size) ?? fail(409, 'closed', 'Für diesen Platz steht noch kein Preis fest.')!;
    const title = str(b, 'title', { min: 3, max: 50 }), text = str(b, 'text', { min: 3, max: SIZES[size as Size].maxText }), photo = b.imageId ? ownPhoto(a.userId, b.imageId) : null;
    if (size === 'large' && !photo && !site!.image) fail(400, 'photo', 'Für die große Anzeige brauchst du ein Foto.');
    riskCheck(title, text); // Verbotenes gleich ablehnen, alles andere sieht das Team
    if (b.confirm !== true || Math.round(Number(b.amount) * 100) !== cents) fail(400, 'confirm', 'Bitte bestätige den Preis.');
    throttle(`biz-ad:${a.userId}`, 10, DAY, 'Heute kannst du keine weitere Anzeige bestellen. Bitte versuche es morgen wieder.');
    tx(() => {
      if (one(`SELECT 1 FROM business_ads WHERE owner_id = ? AND place = ? AND ${TAKEN}`, a.userId, p)) fail(409, 'running', 'Für diesen Platz hast du schon eine Anzeige.');
      if (nextFree(p as Place) !== null) fail(409, 'full', 'Dieser Platz ist gerade ausgebucht.');
      let code: string; do code = 'ANZ-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(0, 32)]).join(''); while (one('SELECT 1 FROM business_ads WHERE code = ?', code));
      run(`INSERT INTO business_ads (id, code, owner_id, place, size, title, text, image_id, amount_cents, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,'review',?)`, id('ba'), code, a.userId, p, size, title, text, photo, cents, now());
    });
    return mineOut(a.userId);
  });
  app.post('/api/biz-ads/:aid/cancel', async req => {
    const a = requireAuth(req), ad = getAd(P(req).aid); if (ad.owner_id !== a.userId) fail(404, 'not_found', 'Anzeige nicht gefunden.');
    if (!['review', 'accepted'].includes(ad.status)) fail(409, 'state', 'Eine bezahlte Anzeige läuft bis zum Ende.');
    set(ad, ad.status, `status = 'cancelled', reason = 'Von dir zurückgezogen'`); return mineOut(a.userId);
  });

  /* Konsole */
  app.get('/api/staff/biz-ads', async req => {
    requireStaff(req, 'market.read');
    return { live: config.ads, ready: invoiceReady(), places: placesOut(), ads: all(`SELECT * FROM business_ads WHERE hidden = 0 ORDER BY CASE status WHEN 'review' THEN 0 WHEN 'accepted' THEN 1 WHEN 'running' THEN 2 ELSE 3 END, created_at DESC LIMIT 200`)
      .map(a => { const s = siteCardOf(a.owner_id); return { ...adOut(a), code: a.code, dueAt: a.due_at, userId: a.owner_id, shop: s?.name ?? 'Webseite nicht online', url: s?.url ?? null }; }) };
  });
  app.post('/api/staff/biz-ads/:aid/:action', async req => {
    const st = requireStaff(req, 'market.business'), ad = getAd(P(req).aid), action = P(req).action;
    if (action === 'accept') {
      if (!invoiceReady()) fail(409, 'closed', 'Bankverbindung und Rechnungsangaben fehlen auf dem Server.');
      set(ad, 'review', `status = 'accepted', due_at = ?`, now() + AD_PAY_DAYS * DAY);
      tell(ad, 'Deine Anzeige ist freigegeben', `Bitte überweise ${money(ad.amount_cents)}. Sobald das Geld da ist, läuft sie ${AD_DAYS} Tage. Die Bankverbindung steht in der App.`);
      audit(st, 'Anzeige freigegeben', ad.id, ad.title);
    } else if (action === 'reject') {
      const reason = str(B(req), 'reason', { min: 5, max: 300 });
      set(ad, 'review', `status = 'rejected', reason = ?`, reason); tell(ad, 'Bitte ändere etwas an deiner Anzeige', reason); audit(st, 'Anzeige abgelehnt', ad.id, reason);
    } else if (action === 'paid') {
      const card = siteCardOf(ad.owner_id) ?? fail(409, 'no_site', 'Die Webseite des Geschäfts ist gerade nicht online. Die Anzeige würde ins Leere führen.')!;
      const from = now(), to = from + AD_DAYS * DAY;
      tx(() => {
        const inv = writeInvoice({ code: ad.code, label: label(ad), amount: ad.amount_cents, credit: 0, from, to, buyer: { name: card.company, address: card.address } });
        set(ad, 'accepted', `status = 'running', starts_at = ?, ends_at = ?, invoice_no = ?, invoice = ?`, from, to, inv.number, JSON.stringify(inv));
      });
      tell(ad, 'Deine Anzeige läuft', `Danke, das Geld ist da. Die Anzeige läuft jetzt ${AD_DAYS} Tage, deine Rechnung steht in der App.`); audit(st, 'Anzeige: Zahlung bestätigt', ad.id, `${money(ad.amount_cents)}, ${ad.code}`);
    } else if (action === 'stop') {
      const reason = str(B(req), 'reason', { min: 5, max: 300 });
      if (!['accepted', 'running'].includes(ad.status)) fail(409, 'state', 'Diese Anzeige läuft nicht.');
      set(ad, ad.status, `status = 'cancelled', reason = ?`, reason); tell(ad, 'Deine Anzeige wurde beendet', reason); audit(st, 'Anzeige beendet', ad.id, reason);
    } else fail(404, 'not_found', 'Unbekannte Aktion.');
    return { ok: true };
  });
}

/** Kontolöschung: Text und Bild weg, bezahlte Anzeigen bleiben nur als Rechnung (gesetzliche Aufbewahrung) */
export function forgetAds(uid: string) {
  for (const a of all('SELECT id, image_id, invoice FROM business_ads WHERE owner_id = ?', uid)) {
    if (a.invoice) run(`UPDATE business_ads SET status = CASE WHEN status = 'running' THEN 'cancelled' ELSE status END, title = '', text = '', image_id = NULL, reason = NULL, hidden = 1 WHERE id = ?`, a.id); else run('DELETE FROM business_ads WHERE id = ?', a.id);
    if (a.image_id) dropPhoto(a.image_id);
  }
}
/** Datenauskunft */
export const adsExport = (uid: string) => all('SELECT * FROM business_ads WHERE owner_id = ? ORDER BY created_at', uid).map(a => ({ anzeige: label(a), titel: a.title, text: a.text, stand: a.status, betrag: a.amount_cents / 100, bestellt: new Date(a.created_at).toISOString(), gesehen: a.seen, angetippt: a.taps, rechnung: a.invoice ? JSON.parse(a.invoice) : null }));
