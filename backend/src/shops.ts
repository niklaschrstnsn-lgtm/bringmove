/* Läden und Firmen aus der Region (Wunsch Eigentümer 23.12.2026, Vorlage „Drei Abo-Modelle“):
 * eigenes Ladenprofil mit Logo, Titelbild, Beschreibung, Öffnungszeiten und Standort, Katalog mit Artikeln,
 * Folgen und Bewertungen. Tarife/Abos baut eine andere Sitzung (Eigentümer 23.12.2026) – hier gibt es keine;
 * nur eine feste Obergrenze an Artikeln gegen Missbrauch (MAX_PRODUCTS).
 *
 * Nur Vorschau: Im Live-Betrieb (NODE_ENV=production) sind alle Routen aus (404), in Demo, Entwicklung und Tests an.
 * Tabellen: shops, shop_products, shop_follows, shop_reviews (Migration 2026-12-23-06).
 */
import type { FastifyInstance } from 'fastify';
import { all, id, now, one, run, type Row } from './db.ts';
import { fail, place } from './domain.ts';
import { requireAuth } from './auth.ts';
import type { FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { contactFindings } from './contact.ts';
import { uploadUrl } from './orders.ts';
import { notify } from './messaging.ts';
import { throttle } from './ratelimit.ts';

/** Höchstzahl Artikel je Laden (Schutz vor Missbrauch, keine Tarifgrenze) */
export const MAX_PRODUCTS = 200;

export const SHOP_CATEGORIES: Record<string, string> = {
  food: 'Lebensmittel & Feinkost', bakery: 'Bäckerei & Café', flowers: 'Blumen & Pflanzen', fashion: 'Mode & Schuhe', home: 'Möbel & Wohnen',
  tech: 'Technik & Elektronik', books: 'Bücher & Schreibwaren', sport: 'Sport & Fahrrad', health: 'Drogerie & Gesundheit', services: 'Dienstleistung & Handwerk', other: 'Sonstiges',
};
export const DAYS = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'] as const;
const DAY_NAMES: Record<string, string> = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
type Hours = Record<string, { open: string; close: string } | null>;

const optionalAuth = (req: FastifyRequest) => { if (!req.headers.authorization) return undefined; try { return requireAuth(req); } catch { return undefined; } };
const enabled = () => config.shops;
const guard = () => { if (!enabled()) fail(404, 'not_found', 'Nicht gefunden.'); };
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
function clean(v: unknown, max: number, label: string, required = false) {
  const t = text(v, max);
  if (required && !t) fail(400, 'validation', `Bitte gib ${label} an.`);
  if (t && contactFindings(t).length) fail(400, 'contact_blocked', `Bitte keine Telefonnummern, E-Mail-Adressen oder Links in ${label} – Kunden schreiben dir in der App.`);
  return t;
}
const ownUpload = (pid: unknown, uid: string) => {
  if (pid == null || pid === '') return null;
  const u = one('SELECT id, file FROM uploads WHERE id = ? AND user_id = ?', String(pid), uid) ?? fail(400, 'photos', 'Foto nicht gefunden. Bitte lade es erneut hoch.');
  return u!.id as string;
};
const fileUrl = (uploadId: string | null) => uploadId ? uploadUrl(one('SELECT file FROM uploads WHERE id = ?', uploadId)?.file) : null;

function parseHours(v: unknown): Hours {
  const h: Hours = {};
  const src = (v && typeof v === 'object') ? v as Record<string, any> : {};
  for (const d of DAYS) {
    const x = src[d];
    if (!x || !x.open || !x.close) { h[d] = null; continue; }
    const ok = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
    if (!ok(String(x.open)) || !ok(String(x.close)) || String(x.open) >= String(x.close)) fail(400, 'hours', `Bitte prüfe die Öffnungszeiten am ${DAY_NAMES[d]} (z. B. 09:00 bis 18:00).`);
    h[d] = { open: String(x.open), close: String(x.close) };
  }
  return h;
}
/** Jetzt geöffnet? Zeit in Berlin */
export function openNow(hours: Hours, at = new Date()) {
  const parts = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(at);
  const wd = (parts.find(p => p.type === 'weekday')?.value ?? '').slice(0, 2).toLowerCase();
  const hm = `${parts.find(p => p.type === 'hour')?.value}:${parts.find(p => p.type === 'minute')?.value}`;
  const d = hours[wd];
  return !!d && hm >= d.open && hm < d.close;
}

const rating = (sid: string) => {
  const r = one('SELECT COUNT(*) n, AVG(stars) avg FROM shop_reviews WHERE shop_id = ?', sid)!;
  return { count: r.n as number, avg: r.n ? Math.round((r.avg as number) * 10) / 10 : null };
};
const followers = (sid: string) => (one('SELECT COUNT(*) n FROM shop_follows WHERE shop_id = ?', sid)!.n as number);

function shopCard(s: Row) {
  const hours: Hours = JSON.parse(s.hours || '{}');
  return {
    id: s.id, name: s.name, category: s.category, categoryLabel: SHOP_CATEGORIES[s.category] ?? 'Sonstiges', city: s.city || place(s.zip)?.name || '', zip: s.zip,
    logoUrl: fileUrl(s.logo_id), coverUrl: fileUrl(s.cover_id), rating: rating(s.id), followers: followers(s.id), openNow: openNow(hours),
    products: (one(`SELECT COUNT(*) n FROM shop_products WHERE shop_id = ? AND available = 1`, s.id)!.n as number),
  };
}
const productOut = (p: Row) => ({ id: p.id, title: p.title, description: p.description, price: p.price_cents == null ? null : p.price_cents / 100, imageUrl: fileUrl(p.image_id), imageId: p.image_id, available: !!p.available, at: p.created_at });
function reviewOut(r: Row) {
  const u = one('SELECT first_name, last_name FROM users WHERE id = ?', r.user_id);
  return { id: r.id, stars: r.stars, comment: r.comment, at: r.created_at, author: u ? `${u.first_name} ${String(u.last_name || '').slice(0, 1)}.`.trim() : 'Gelöschtes Konto', reply: r.reply || null, replyAt: r.reply_at || null };
}
export function shopDetail(s: Row, viewer?: string) {
  const hours: Hours = JSON.parse(s.hours || '{}');
  const owner = viewer === s.owner_id;
  return {
    ...shopCard(s), description: s.description, street: s.street, website: s.website, hours, owner,
    following: viewer ? !!one('SELECT 1 FROM shop_follows WHERE shop_id = ? AND user_id = ?', s.id, viewer) : false,
    myReview: viewer ? (r => r ? reviewOut(r) : null)(one('SELECT * FROM shop_reviews WHERE shop_id = ? AND user_id = ?', s.id, viewer)) : null,
    catalog: all(`SELECT * FROM shop_products WHERE shop_id = ? ${owner ? '' : 'AND available = 1'} ORDER BY sort, created_at DESC`, s.id).map(productOut),
    reviews: all('SELECT * FROM shop_reviews WHERE shop_id = ? ORDER BY created_at DESC LIMIT 30', s.id).map(reviewOut),
    maxProducts: MAX_PRODUCTS, status: s.status,
  };
}
const shopOfOwner = (uid: string) => one('SELECT * FROM shops WHERE owner_id = ?', uid);
const activeShop = (sid: string) => one(`SELECT * FROM shops WHERE id = ? AND status = 'active'`, sid) ?? fail(404, 'not_found', 'Diesen Laden gibt es nicht (mehr).');

export function saveShop(uid: string, b: Record<string, any>) {
  const name = clean(b.name, 60, 'den Namen deines Ladens', true);
  const category = String(b.category ?? '');
  if (!Object.hasOwn(SHOP_CATEGORIES, category)) fail(400, 'validation', 'Bitte wähle eine Kategorie.');
  const zip = text(b.zip, 5);
  if (!/^\d{5}$/.test(zip) || !place(zip)) fail(400, 'zip', 'Bitte gib eine gültige Postleitzahl an.');
  const street = clean(b.street, 80, 'die Straße und Hausnummer', true);
  const description = clean(b.description, 800, 'der Beschreibung');
  const website = text(b.website, 120);
  if (website && !/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(website)) fail(400, 'website', 'Bitte gib die Webseite mit https:// an.');
  const hours = JSON.stringify(parseHours(b.hours));
  const mine = shopOfOwner(uid);
  // Feld fehlt = bisheriges Foto behalten, leer = entfernen
  const logo = b.logoId === undefined ? (mine?.logo_id ?? null) : ownUpload(b.logoId, uid);
  const cover = b.coverId === undefined ? (mine?.cover_id ?? null) : ownUpload(b.coverId, uid);
  const city = place(zip)!.name;
  if (mine) {
    run('UPDATE shops SET name=?, category=?, description=?, street=?, zip=?, city=?, website=?, hours=?, logo_id=?, cover_id=?, updated_at=? WHERE id = ?',
      name, category, description, street, zip, city, website, hours, logo, cover, now(), mine.id);
    return mine.id as string;
  }
  const sid = id('shp');
  run(`INSERT INTO shops (id, owner_id, name, category, description, street, zip, city, website, hours, logo_id, cover_id, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'active', ?, ?)`, sid, uid, name, category, description, street, zip, city, website, hours, logo, cover, now(), now());
  return sid;
}

function saveProduct(uid: string, b: Record<string, any>, pid?: string) {
  const s = shopOfOwner(uid) ?? fail(409, 'no_shop', 'Lege zuerst dein Ladenprofil an.');
  const title = clean(b.title, 80, 'den Namen des Artikels', true);
  const description = clean(b.description, 600, 'der Beschreibung');
  let price: number | null = null;
  if (b.price != null && b.price !== '') {
    const n = Number(String(b.price).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 100000) fail(400, 'price', 'Bitte gib einen gültigen Preis an (oder lass ihn leer = „Preis auf Anfrage“).');
    price = Math.round(n * 100);
  }
  const image = ownUpload(b.imageId, uid);
  const available = b.available === false ? 0 : 1;
  if (pid) {
    const p = one('SELECT id FROM shop_products WHERE id = ? AND shop_id = ?', pid, s!.id) ?? fail(404, 'not_found', 'Artikel nicht gefunden.');
    run('UPDATE shop_products SET title=?, description=?, price_cents=?, image_id=?, available=?, updated_at=? WHERE id = ?', title, description, price, image, available, now(), p!.id);
    return p!.id as string;
  }
  const n = one('SELECT COUNT(*) n FROM shop_products WHERE shop_id = ?', s!.id)!.n as number;
  if (n >= MAX_PRODUCTS) fail(409, 'product_limit', `Es sind bis zu ${MAX_PRODUCTS} Artikel möglich. Lösche einen Artikel, um einen neuen anzulegen.`);
  const newId = id('prd');
  run('INSERT INTO shop_products (id, shop_id, title, description, price_cents, image_id, available, sort, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    newId, s!.id, title, description, price, image, available, 0, now(), now());
  // Folgende erfahren von Neuem, höchstens einmal am Tag je Laden
  if (available) {
    try { throttle(`shopnews:${s!.id}`, 1, 24 * 3600_000); } catch { return newId; }
    for (const f of all('SELECT user_id FROM shop_follows WHERE shop_id = ?', s!.id))
      notify(f.user_id, { type: 'shop_news', title: `Neu bei ${s!.name}`, body: title, link: { screen: 'shop', params: { id: s!.id } } });
  }
  return newId;
}

export function registerShopRoutes(app: FastifyInstance) {
  app.get('/api/shops/meta', async () => { guard(); return { categories: SHOP_CATEGORIES, days: DAYS, maxProducts: MAX_PRODUCTS }; });

  app.get('/api/shops', async req => {
    guard();
    const q = req.query as Record<string, string>;
    const where: string[] = [`status = 'active'`], args: any[] = [];
    if (q.q) { where.push('(name LIKE ? OR description LIKE ? OR city LIKE ?)'); const l = `%${String(q.q).slice(0, 40)}%`; args.push(l, l, l); }
    if (q.category && Object.hasOwn(SHOP_CATEGORIES, q.category)) { where.push('category = ?'); args.push(q.category); }
    const rows = all(`SELECT * FROM shops WHERE ${where.join(' AND ')} ORDER BY name COLLATE NOCASE LIMIT 100`, ...args);
    let shops = rows.map(shopCard);
    // Nähe: gleiche PLZ zuerst, dann nach Entfernung zum Ort der PLZ
    const at = q.zip ? place(String(q.zip)) : undefined;
    if (at) {
      const dist = (z: string) => { const p = place(z); return p ? Math.hypot(p.lat - at.lat, (p.lng - at.lng) * Math.cos(at.lat * Math.PI / 180)) * 111 : 9999; };
      shops = shops.map(s => ({ ...s, km: Math.round(dist(s.zip) * 10) / 10 })).sort((a, b) => a.km - b.km);
    }
    return { shops };
  });

  app.get('/api/shops/:sid', async req => {
    guard();
    const a = optionalAuth(req);
    const s = one('SELECT * FROM shops WHERE id = ?', (req.params as any).sid);
    if (!s || (s.status !== 'active' && s.owner_id !== a?.userId)) fail(404, 'not_found', 'Diesen Laden gibt es nicht (mehr).');
    return { shop: shopDetail(s!, a?.userId) };
  });

  app.post('/api/shops/:sid/follow', async req => {
    guard(); const a = requireAuth(req); const s = activeShop((req.params as any).sid);
    if (s!.owner_id === a.userId) fail(400, 'own_shop', 'Das ist dein eigener Laden.');
    run('INSERT OR IGNORE INTO shop_follows (shop_id, user_id, created_at) VALUES (?,?,?)', s!.id, a.userId, now());
    return { following: true, followers: followers(s!.id) };
  });
  app.delete('/api/shops/:sid/follow', async req => {
    guard(); const a = requireAuth(req); const s = activeShop((req.params as any).sid);
    run('DELETE FROM shop_follows WHERE shop_id = ? AND user_id = ?', s!.id, a.userId);
    return { following: false, followers: followers(s!.id) };
  });

  app.put('/api/shops/:sid/review', async req => {
    guard(); const a = requireAuth(req); const s = activeShop((req.params as any).sid);
    if (s!.owner_id === a.userId) fail(400, 'own_shop', 'Den eigenen Laden kannst du nicht bewerten.');
    const b = (req.body ?? {}) as Record<string, any>;
    const stars = Number(b.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, 'validation', 'Bitte vergib 1 bis 5 Sterne.');
    const comment = clean(b.comment, 500, 'der Bewertung');
    throttle(`shopreview:${a.userId}`, 20, 24 * 3600_000);
    const mine = one('SELECT id FROM shop_reviews WHERE shop_id = ? AND user_id = ?', s!.id, a.userId);
    if (mine) run('UPDATE shop_reviews SET stars = ?, comment = ?, created_at = ?, reply = NULL, reply_at = NULL WHERE id = ?', stars, comment, now(), mine.id);
    else {
      run('INSERT INTO shop_reviews (id, shop_id, user_id, stars, comment, created_at) VALUES (?,?,?,?,?,?)', id('srv'), s!.id, a.userId, stars, comment, now());
      notify(s!.owner_id, { type: 'shop_review', title: 'Neue Bewertung für deinen Laden', body: `${'★'.repeat(stars)}${comment ? ` – ${comment.slice(0, 80)}` : ''}`, link: { screen: 'shop', params: { id: s!.id } } });
    }
    return { rating: rating(s!.id) };
  });
  app.delete('/api/shops/:sid/review', async req => {
    guard(); const a = requireAuth(req); const s = activeShop((req.params as any).sid);
    run('DELETE FROM shop_reviews WHERE shop_id = ? AND user_id = ?', s!.id, a.userId);
    return { rating: rating(s!.id) };
  });
  /** Laden antwortet einmal öffentlich auf eine Bewertung */
  app.post('/api/me/shop/reviews/:rid/reply', async req => {
    guard(); const a = requireAuth(req); const s = shopOfOwner(a.userId) ?? fail(404, 'not_found', 'Kein Laden.');
    const r = one('SELECT id FROM shop_reviews WHERE id = ? AND shop_id = ?', (req.params as any).rid, s!.id) ?? fail(404, 'not_found', 'Bewertung nicht gefunden.');
    const reply = clean((req.body as any)?.reply, 400, 'der Antwort', true);
    run('UPDATE shop_reviews SET reply = ?, reply_at = ? WHERE id = ?', reply, now(), r!.id);
    return { ok: true };
  });

  app.get('/api/me/follows', async req => {
    guard(); const a = requireAuth(req);
    return { shops: all(`SELECT s.* FROM shop_follows f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ? AND s.status = 'active' ORDER BY f.created_at DESC`, a.userId).map(shopCard) };
  });

  // Eigener Laden
  app.get('/api/me/shop', async req => {
    guard(); const a = requireAuth(req); const s = shopOfOwner(a.userId);
    return { shop: s ? shopDetail(s, a.userId) : null, stats: s ? { followers: followers(s.id), reviews: rating(s.id).count } : null };
  });
  app.put('/api/me/shop', async req => {
    guard(); const a = requireAuth(req);
    throttle(`shopsave:${a.userId}`, 60, 3600_000);
    const sid = saveShop(a.userId, (req.body ?? {}) as Record<string, any>);
    return { shop: shopDetail(one('SELECT * FROM shops WHERE id = ?', sid)!, a.userId) };
  });
  app.post('/api/me/shop/visibility', async req => {
    guard(); const a = requireAuth(req); const s = shopOfOwner(a.userId) ?? fail(404, 'not_found', 'Kein Laden.');
    const visible = (req.body as any)?.visible === true;
    run('UPDATE shops SET status = ?, updated_at = ? WHERE id = ?', visible ? 'active' : 'hidden', now(), s!.id);
    return { status: visible ? 'active' : 'hidden' };
  });
  app.delete('/api/me/shop', async req => {
    guard(); const a = requireAuth(req); const s = shopOfOwner(a.userId) ?? fail(404, 'not_found', 'Kein Laden.');
    deleteShopOf(a.userId); void s;
    return { ok: true };
  });
  app.post('/api/me/shop/products', async req => {
    guard(); const a = requireAuth(req);
    throttle(`shopproduct:${a.userId}`, 120, 3600_000);
    return { id: saveProduct(a.userId, (req.body ?? {}) as Record<string, any>) };
  });
  app.patch('/api/me/shop/products/:pid', async req => {
    guard(); const a = requireAuth(req);
    return { id: saveProduct(a.userId, (req.body ?? {}) as Record<string, any>, (req.params as any).pid) };
  });
  app.delete('/api/me/shop/products/:pid', async req => {
    guard(); const a = requireAuth(req); const s = shopOfOwner(a.userId) ?? fail(404, 'not_found', 'Kein Laden.');
    run('DELETE FROM shop_products WHERE id = ? AND shop_id = ?', (req.params as any).pid, s!.id);
    return { ok: true };
  });
}

/** Kontolöschung und Datenauskunft */
export function deleteShopOf(uid: string) {
  const s = shopOfOwner(uid);
  if (s) {
    run('DELETE FROM shop_products WHERE shop_id = ?', s.id);
    run('DELETE FROM shop_follows WHERE shop_id = ?', s.id);
    run('DELETE FROM shop_reviews WHERE shop_id = ?', s.id);
    run('DELETE FROM shops WHERE id = ?', s.id);
  }
}
export function forgetShopActivity(uid: string) {
  deleteShopOf(uid);
  run('DELETE FROM shop_follows WHERE user_id = ?', uid);
  run('DELETE FROM shop_reviews WHERE user_id = ?', uid);
}
export function shopExport(uid: string) {
  const s = shopOfOwner(uid);
  return {
    laden: s ? { name: s.name, kategorie: SHOP_CATEGORIES[s.category], adresse: `${s.street}, ${s.zip} ${s.city}`, beschreibung: s.description, webseite: s.website, erstellt: s.created_at,
      artikel: all('SELECT title, description, price_cents FROM shop_products WHERE shop_id = ?', s.id).map(p => ({ titel: p.title, beschreibung: p.description, preis: p.price_cents == null ? null : p.price_cents / 100 })) } : null,
    gefolgteLaeden: all('SELECT s.name, f.created_at FROM shop_follows f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ?', uid).map(r => ({ laden: r.name, seit: r.created_at })),
    ladenBewertungen: all('SELECT s.name, r.stars, r.comment, r.created_at FROM shop_reviews r JOIN shops s ON s.id = r.shop_id WHERE r.user_id = ?', uid).map(r => ({ laden: r.name, sterne: r.stars, text: r.comment, am: r.created_at })),
  };
}
