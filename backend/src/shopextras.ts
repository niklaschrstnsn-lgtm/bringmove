/* Laden-Funktionen rund um die Abos (shopplans.ts): Reservierungen, Aktionen, Werbeplätze, Filialen, Mitarbeiter, Regeln, Statistik, Artikelliste.
 *
 * - Reservieren ist kein Kauf: Der Laden legt einen Artikel zurück, bezahlt wird vor Ort. Keine Bestellung, keine Zahlung.
 * - Werbeplätze stehen in der Ladenliste getrennt oben und heißen „Anzeige“. Die normale Reihenfolge bleibt für alle gleich.
 * - Statistik sind reine Zähler je Tag. Ein Gerät zählt je Laden höchstens einmal am Tag; gespeichert wird kein Bezug zu Personen.
 * - Mitarbeiter pflegen Artikel, Aktionen, Neuigkeiten, Werbeplätze und Reservierungen. Abo, Profil, Filialen und Zugänge bleiben beim Inhaber. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomInt } from 'node:crypto';
import { all, one, run, id, now, tx, type Row } from './db.ts';
import { fail, str, street, place, km, shortName, berlinDate, addDays, zipCityProblem } from './domain.ts';
import { requireAuth } from './auth.ts';
import { requireVerifiedContact } from './terms.ts';
import { contactFindings } from './contact.ts';
import { notify } from './messaging.ts';
import { throttle, hitsFor, recordHit } from './ratelimit.ts';
import { pickTops } from './market.ts';
import { assertPrivateAccount, isShopAccount } from './shopaccount.ts';
import { cancelOrder, invoiceOut } from './planorders.ts';
import { limitsOf, planOf, plansOut, subscriptionOut, bookPlan, cancelPlan, PLANS, type PlanId } from './shopplans.ts';
import { DAYS, articles, cardOut, clean, image, mineOut, openState, optAuth, ownShop, parseArticle, parseHours, publicShop, shownArticles, visible, type Hours } from './shops.ts';

type Body = Record<string, any>;
const B = (r: FastifyRequest) => (r.body ?? {}) as Body;
const P = (r: FastifyRequest) => r.params as Record<string, string>;
const DAY_MS = 86400_000;
const upgrade = (what: string, need: PlanId): never => fail(403, 'plan_required', `${what} gibt es mit ${PLANS[need].name}.`);

/* ---------- Zugang: Inhaber oder Mitarbeiter ---------- */
/** Mitarbeiter, die der Tarif gerade erlaubt (die ältesten zuerst). Nach einem Wechsel nach unten ruhen die übrigen Zugänge */
const seats = (sid: string) => all('SELECT user_id FROM shop_staff WHERE shop_id = ? ORDER BY created_at, rowid LIMIT ?', sid, limitsOf(sid).staff).map(r => r.user_id as string);
export function shopOf(uid: string): { s: Row; owner: boolean } | null {
  const own = ownShop(uid); if (own) return { s: own, owner: true };
  const m = one('SELECT s.* FROM shop_staff m JOIN shops s ON s.id = m.shop_id WHERE m.user_id = ?', uid);
  return m && seats(m.id).includes(uid) ? { s: m, owner: false } : null;
}
export const isTeam = (s: Row, uid?: string) => !!uid && (s.owner_id === uid || (!!one('SELECT 1 FROM shop_staff WHERE shop_id = ? AND user_id = ?', s.id, uid) && seats(s.id).includes(uid)));
export const needShop = (uid: string) => shopOf(uid)?.s ?? fail(409, 'no_shop', 'Bitte lege zuerst dein Laden-Profil an.')!;
function needOwner(uid: string): Row {
  const x = shopOf(uid) ?? fail(409, 'no_shop', 'Bitte lege zuerst dein Laden-Profil an.');
  if (!x!.owner) fail(403, 'owner_only', 'Das kann nur der Inhaber des Ladens.');
  return x!.s;
}
const tellTeam = (s: Row, title: string, body: string) => { for (const u of [s.owner_id as string, ...seats(s.id)]) notify(u, { type: 'shop', important: true, title, body, link: { screen: 'shops/desk' } }); };

/* ---------- Statistik ---------- */
type Kind = 'view' | 'article' | 'route' | 'ad';
const who = (req: FastifyRequest) => optAuth(req)?.userId ?? 'ip:' + req.ip;
/** Zählt höchstens einmal je Gerät und Tag; das eigene Team zählt nie */
export function count(req: FastifyRequest, s: Row, kind: Kind, ref = '') {
  const w = who(req); if (isTeam(s, w)) return;
  const key = `shopstat:${kind}:${s.id}:${ref}:${berlinDate()}:${w}`;
  if (hitsFor(key, DAY_MS)) return;
  recordHit(key);
  run('INSERT INTO shop_stats (shop_id, day, kind, ref, n) VALUES (?,?,?,?,1) ON CONFLICT(shop_id, day, kind, ref) DO UPDATE SET n = n + 1', s.id, berlinDate(), kind, ref);
}
function statsOut(s: Row) {
  const level = limitsOf(s.id).stats, today = berlinDate(), from = addDays(today, -29), before = addDays(today, -59);
  const sum = (kind: Kind, a: string, b: string, ref?: string) => one(`SELECT COALESCE(SUM(n), 0) n FROM shop_stats WHERE shop_id = ? AND kind = ? AND day >= ? AND day <= ? ${ref == null ? '' : 'AND ref = ?'}`, ...[s.id, kind, a, b, ...(ref == null ? [] : [ref])])!.n as number;
  const since = now() - 30 * DAY_MS, prev = now() - 60 * DAY_MS;
  const rows = (table: string, a: number, b: number, extra = '') => one(`SELECT COUNT(*) n FROM ${table} WHERE shop_id = ? AND created_at >= ? AND created_at < ? ${extra}`, s.id, a, b)!.n as number;
  const pair = (kind: Kind) => ({ now: sum(kind, from, today), before: sum(kind, before, addDays(from, -1)) });
  const out: Body = { level, views: pair('view') };
  if (level === 'basic') return out;
  Object.assign(out, { routes: pair('route'), articles: pair('article'), ads: pair('ad'), followers: { now: rows('shop_follows', since, now() + 1), before: rows('shop_follows', prev, since) },
    reservations: { now: rows('shop_reservations', since, now() + 1), before: rows('shop_reservations', prev, since) }, picked: { now: rows('shop_reservations', since, now() + 1, `AND status = 'done'`), before: rows('shop_reservations', prev, since, `AND status = 'done'`) },
    top: all(`SELECT a.title AS name, SUM(t.n) n FROM shop_stats t JOIN shop_products a ON a.id = t.ref WHERE t.shop_id = ? AND t.kind = 'article' AND t.day >= ? GROUP BY a.id ORDER BY n DESC, a.title LIMIT 5`, s.id, from).map(r => ({ name: r.name, n: r.n })) });
  if (level !== 'full') return out;
  const per = (ref: string, name: string) => ({ name, routes: sum('route', from, today, ref), reservations: rows('shop_reservations', since, now() + 1, ref ? `AND branch_id = '${ref}'` : 'AND branch_id IS NULL') });
  out.branches = [per('', s.name), ...branchRows(s.id).map(b => per(b.id, b.name))];
  out.months = Array.from({ length: 12 }, (_, i) => { const d = new Date(today.slice(0, 7) + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - i); const m = d.toISOString().slice(0, 7);
    return { month: m, views: sum('view', m + '-01', m + '-31'), routes: sum('route', m + '-01', m + '-31') }; });
  return out;
}

/* ---------- Filialen ---------- */
const branchRows = (sid: string) => all('SELECT * FROM shop_branches WHERE shop_id = ? ORDER BY created_at, rowid LIMIT ?', sid, limitsOf(sid).branches);
export const branchesOut = (sid: string) => branchRows(sid).map(b => { const hours = JSON.parse(b.hours) as Hours; return { id: b.id as string, name: b.name as string, street: b.street as string, zip: b.zip as string, city: b.city as string, hours, open: openState(hours) }; });
/** Nächster Standort des Ladens, Filialen zählen mit */
export function nearest(s: Row, from: { lat: number; lng: number }, mainZip?: string | null) {
  const d = [mainZip, ...branchRows(s.id).map(b => b.zip as string)].map(z => place(z)).filter(p => !!p).map(p => km(from, p!));
  return d.length ? Math.round(Math.min(...d) * 10) / 10 : null;
}
function parseBranch(b: Body) {
  const zip = str(b, 'zip', { max: 5 }); if (!/^\d{5}$/.test(zip) || !place(zip)) fail(400, 'validation', 'Bitte prüfe die Postleitzahl.');
  const wrong = zipCityProblem(zip, str(b, 'city', { min: 2, max: 60 })); if (wrong) fail(400, 'zip_city', wrong);
  return { name: clean(str(b, 'name', { min: 2, max: 60 }), 'dem Namen'), street: street(b, 'street', 'Adresse'), zip, city: str(b, 'city', { min: 2, max: 60 }), hours: JSON.stringify(parseHours(b.hours)) };
}

/* ---------- Aktionen ---------- */
export const offersOut = (sid: string) => all('SELECT * FROM shop_offers WHERE shop_id = ? AND last_day >= ? ORDER BY last_day, created_at LIMIT ?', sid, berlinDate(), limitsOf(sid).offers)
  .map(o => ({ id: o.id as string, title: o.title as string, text: o.text as string | null, lastDay: o.last_day as string }));

/* ---------- Eigene Regeln (Business) ---------- */
type Rules = { holdDays: number; pickupNote: string | null; deliveryFrom: number | null };
export function rulesOf(s: Row): Rules {
  const r = limitsOf(s.id).rules ? JSON.parse(s.rules || '{}') as Partial<Rules> : {};
  return { holdDays: r.holdDays ?? 1, pickupNote: r.pickupNote ?? null, deliveryFrom: r.deliveryFrom ?? null };
}

/* ---------- Werbeplätze ---------- */
const AD_DAYS = 7;
const adsUsed = (sid: string) => one('SELECT COUNT(*) n FROM shop_ads WHERE shop_id = ? AND starts_at > ?', sid, now() - 30 * DAY_MS)!.n as number;
const runningAd = (sid: string) => one('SELECT * FROM shop_ads WHERE shop_id = ? AND ends_at > ? ORDER BY ends_at DESC LIMIT 1', sid, now());
/** Bis zu drei Anzeigen für die Ladenliste, bei mehr wird stündlich gewechselt */
export function adsFor(req: FastifyRequest, cat: string | undefined, viewer?: string, from?: { lat: number; lng: number } | null) {
  const rows = all('SELECT a.id, a.article_id, s.id AS sid FROM shop_ads a JOIN shops s ON s.id = a.shop_id WHERE a.ends_at > ?', now()).map(a => ({ id: a.id as string, article: a.article_id as string | null, s: one('SELECT * FROM shops WHERE id = ?', a.sid)! }))
    .filter(a => visible(a.s) && (!cat || a.s.category === cat));
  return pickTops(rows).map(a => {
    count(req, a.s, 'ad');
    const x = a.article ? shownArticles(a.s.id).find(r => r.id === a.article && r.available) : null;
    return { id: a.id, shop: cardOut(a.s, viewer, from), article: x ? { id: x.id, name: x.title, price: x.price_cents == null ? null : x.price_cents / 100, image: image(x.image_id) } : null };
  });
}

/* ---------- Reservierungen ---------- */
const RES_LABEL: Record<string, string> = { open: 'Wartet auf den Laden', ready: 'Liegt bereit', declined: 'Nicht möglich', done: 'Abgeholt', cancelled: 'Storniert', expired: 'Abgelaufen' };
/** Uhrzeit eines deutschen Kalendertags als Zeitpunkt */
function berlinAt(date: string, time: string) {
  const utc = Date.parse(`${date}T${time}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(utc).map(x => [x.type, x.value]));
  return utc - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - utc);
}
/** Zurückgelegt bis Ladenschluss am ersten offenen Tag, frühestens nach `days` Tagen; ohne Öffnungszeiten 20 Uhr */
export function holdUntil(h: Hours, days: number, ts = now()) {
  const start = addDays(berlinDate(ts), days);
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), slots = h[DAYS[(new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7]];
    if (slots?.length) return berlinAt(d, slots[slots.length - 1][1]);
  }
  return berlinAt(start, '20:00');
}
const when = (t: number) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(t) + ' Uhr';
function resOut(r: Row, forShop: boolean) {
  const s = one('SELECT * FROM shops WHERE id = ?', r.shop_id)!, u = forShop ? one('SELECT first_name, last_name FROM users WHERE id = ?', r.user_id) : null;
  const b = r.branch_id ? one('SELECT name, street, zip, city FROM shop_branches WHERE id = ?', r.branch_id) : null, main = one('SELECT street, zip, city FROM business_sellers WHERE user_id = ?', s.owner_id);
  return { id: r.id, code: r.code, status: r.status, label: forShop && r.status === 'open' ? 'Neu' : RES_LABEL[r.status], article: r.article_name, price: r.price_cents == null ? null : r.price_cents / 100, qty: r.qty, note: r.note, answer: r.answer, holdUntil: r.hold_until, at: r.created_at,
    shopId: s.id, shop: s.name, place: b?.name ?? s.name, address: b ? `${b.street}, ${b.zip} ${b.city}` : main ? `${main.street}, ${main.zip} ${main.city}` : null, pickupNote: rulesOf(s).pickupNote, customer: u ? shortName(u.first_name, u.last_name) : null };
}
const setRes = (r: Row, f: Body) => { const k = Object.keys(f); run(`UPDATE shop_reservations SET ${k.map(x => `${x} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...k.map(x => f[x]), now(), r.id); };
const tellCustomer = (r: Row, title: string, body: string) => notify(r.user_id, { type: 'shop', important: true, title, body, link: { screen: 'shops/reservations' } });
const OPEN_DAYS = 3;
/** Regelmäßig: unbeantwortete und nicht abgeholte Reservierungen schließen */
export function shopReservationsTick() {
  const t = now();
  for (const r of all(`SELECT * FROM shop_reservations WHERE (status = 'ready' AND hold_until <= ?) OR (status = 'open' AND created_at <= ?)`, t, t - OPEN_DAYS * DAY_MS)) {
    setRes(r, { status: 'expired' });
    tellCustomer(r, 'Reservierung abgelaufen', r.status === 'ready' ? `„${r.article_name}“ wurde nicht abgeholt und ist wieder frei.` : `Der Laden hat auf „${r.article_name}“ nicht geantwortet. Frag am besten direkt dort nach.`);
  }
  // Datenschutz: abgeschlossene Reservierungen nach 90 Tagen, Zähler nach gut einem Jahr löschen
  run(`DELETE FROM shop_reservations WHERE status NOT IN ('open','ready') AND updated_at < ?`, t - 90 * DAY_MS);
  run('DELETE FROM shop_stats WHERE day < ?', addDays(berlinDate(t), -400));
}

/* ---------- Artikelliste hochladen ---------- */
/** „1.299,00 €“, „12,5“ und „12.50“ → Text, den parseArticle versteht */
const priceOf = (v: string) => { const s = v.replace(/€|EUR|\s/gi, ''); return s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s; };
/** Eine Zeile einer Tabelle zerlegen, Anführungszeichen erlaubt */
function cells(line: string, sep: string) {
  const out = ['']; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else q = !q; }
    else if (c === sep && !q) out.push(''); else out[out.length - 1] += c;
  }
  return out.map(x => x.trim());
}
const MAX_LINES = 1000;
/** Spalten: Name, Preis, Abteilung, Beschreibung. Ein Artikel mit gleichem Namen wird aktualisiert, Fotos bleiben */
export function importArticles(s: Row, uid: string, text: string, apply: boolean) {
  if (!limitsOf(s.id).import) upgrade('Das Hochladen einer Artikelliste', 'plus');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter(x => x.l.trim());
  if (!lines.length) fail(400, 'empty', 'Die Liste ist leer.');
  const sep = lines[0].l.includes('\t') ? '\t' : ';';
  if (/^"?(name|artikel|bezeichnung)"?\s*(;|\t|$)/i.test(lines[0].l)) lines.shift();
  if (lines.length > MAX_LINES) fail(400, 'too_long', `Bitte höchstens ${MAX_LINES} Zeilen auf einmal.`);
  const have = new Map(articles(s.id).map(a => [a.title.toLowerCase(), a])), seen = new Set<string>();
  const rows = lines.map(({ l, n }) => {
    const [name = '', price = '', group = '', description = ''] = cells(l, sep), key = name.toLowerCase();
    try {
      const f = parseArticle({ name, price: priceOf(price), group, description }, uid);
      if (seen.has(key)) throw new Error('Diesen Namen gibt es in der Liste schon.');
      seen.add(key);
      return { line: n, name, f, old: have.get(key) ?? null, error: null as string | null };
    } catch (e) { return { line: n, name, f: null, old: null, error: (e as Error).message }; }
  });
  const good = rows.filter(r => r.f), fresh = good.filter(r => !r.old).length, free = limitsOf(s.id).articles - shownArticles(s.id).length;
  if (fresh > free) fail(409, 'article_limit', `Die Liste enthält ${fresh} neue Artikel, Platz ist noch für ${Math.max(0, free)}.`);
  if (apply) tx(() => { for (const r of good) {
    const f = r.f!;
    if (r.old) run('UPDATE shop_products SET price_cents = ?, grp = ?, description = ?, updated_at = ? WHERE id = ?', f.price_cents, f.grp ?? r.old.grp, f.description || r.old.description, now(), r.old.id);
    else run('INSERT INTO shop_products (id, shop_id, title, description, price_cents, grp, available, created_at, updated_at) VALUES (?,?,?,?,?,?,1,?,?)', id('sa'), s.id, f.title, f.description, f.price_cents, f.grp, now(), now());
  } });
  return { applied: apply, added: fresh, updated: good.length - fresh, errors: rows.filter(r => r.error).map(r => ({ line: r.line, name: r.name, error: r.error })) };
}

/* ---------- Für „Mein Laden“ ---------- */
export function extrasOut(s: Row, owner: boolean) {
  const l = limitsOf(s.id), ad = runningAd(s.id);
  return {
    plan: subscriptionOut(s.id), offers: offersOut(s.id), rules: rulesOf(s), branches: branchesOut(s.id), openReservations: one(`SELECT COUNT(*) n FROM shop_reservations WHERE shop_id = ? AND status = 'open'`, s.id)!.n as number,
    ads: { left: Math.max(0, l.ads - adsUsed(s.id)), days: AD_DAYS, until: ad?.ends_at ?? null },
    staff: owner ? all('SELECT m.user_id, u.first_name, u.last_name FROM shop_staff m JOIN users u ON u.id = m.user_id WHERE m.shop_id = ? ORDER BY m.created_at, m.rowid', s.id).map((m, i) => ({ id: m.user_id, name: `${m.first_name} ${m.last_name}`, active: i < l.staff })) : [],
    invites: owner ? all('SELECT code, name FROM shop_invites WHERE shop_id = ? ORDER BY created_at', s.id).map(i => ({ code: i.code, name: i.name })) : [],
  };
}

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = (n: number) => Array.from({ length: n }, () => CODE[randomInt(0, CODE.length)]).join('');

export function registerShopExtraRoutes(app: FastifyInstance) {
  const me = (req: FastifyRequest) => requireAuth(req).userId;

  /* Abo */
  app.get('/api/shop/plans', async () => plansOut());
  app.post('/api/shop/plan', async req => { const u = me(req), q = bookPlan(needOwner(u), B(req)); return B(req).quote === true ? q : { ...q, mine: mineOut(u) }; });
  app.post('/api/shop/plan/cancel', async req => { const u = me(req); cancelPlan(needOwner(u)); return mineOut(u); });

  app.post('/api/shop/plan/order/cancel', async req => { const u = me(req); cancelOrder(needOwner(u).id, u); return mineOut(u); });
  app.get('/api/shop/invoices/:oid', async req => invoiceOut(P(req).oid, me(req)));

  /* Zählen: Route und Artikel; der Besuch zählt beim Öffnen des Profils (shops.ts) */
  app.post('/api/shops/:sid/seen', async req => {
    const s = publicShop(P(req).sid, optAuth(req)?.userId), b = B(req);
    if (b.kind === 'route') count(req, s, 'route', branchRows(s.id).some(x => x.id === b.ref) ? b.ref : '');
    else if (b.kind === 'article' && shownArticles(s.id).some(a => a.id === b.ref)) count(req, s, 'article', b.ref);
    return { ok: true };
  });
  app.get('/api/shop/stats', async req => statsOut(needShop(me(req))));

  /* Reservieren (Kunde) */
  app.post('/api/shops/:sid/reserve', async req => {
    const u = me(req), s = publicShop(P(req).sid, u), b = B(req);
    if (isTeam(s, u)) fail(400, 'own_shop', 'Das ist dein eigener Laden.');
    if (!visible(s)) fail(404, 'not_found', 'Diesen Laden gibt es nicht (mehr).');
    assertPrivateAccount(u); requireVerifiedContact(u, 'zu reservieren');
    const a = shownArticles(s.id).find(x => x.id === b.articleId) ?? fail(404, 'not_found', 'Diesen Artikel gibt es nicht (mehr).');
    if (!a!.available) fail(409, 'not_available', 'Dieser Artikel ist gerade nicht da.');
    const qty = Number(b.qty ?? 1); if (!Number.isInteger(qty) || qty < 1 || qty > 20) fail(400, 'validation', 'Bitte wähle 1 bis 20 Stück.');
    const branch = b.branchId ? branchRows(s.id).find(x => x.id === b.branchId) ?? fail(400, 'validation', 'Diese Filiale gibt es nicht (mehr).') : null;
    const note = str(b, 'note', { optional: true, max: 200 }) || null;
    if (note && contactFindings(note).length) fail(400, 'contact_blocked', 'Bitte schreib keine Kontaktdaten in die Nachricht.');
    if (one(`SELECT 1 FROM shop_reservations WHERE user_id = ? AND article_id = ? AND status IN ('open','ready')`, u, a!.id)) fail(409, 'already', 'Diesen Artikel hast du schon reserviert.');
    if (one(`SELECT COUNT(*) n FROM shop_reservations WHERE user_id = ? AND shop_id = ? AND status IN ('open','ready')`, u, s.id)!.n >= 5) fail(409, 'too_many', 'Du hast in diesem Laden schon 5 offene Reservierungen.');
    throttle('shopreserve:' + u, 15, DAY_MS, 'Du hast heute schon viel reserviert. Bitte versuche es morgen erneut.');
    const rid = id('rs');
    run(`INSERT INTO shop_reservations (id, code, shop_id, branch_id, user_id, article_id, article_name, price_cents, qty, note, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'open',?,?)`,
      rid, code(4), s.id, branch?.id ?? null, u, a!.id, a!.title, a!.price_cents, qty, note, now(), now());
    tellTeam(s, 'Neue Reservierung', `${qty} × ${a!.title}${branch ? `, ${branch.name}` : ''}`);
    return resOut(one('SELECT * FROM shop_reservations WHERE id = ?', rid)!, false);
  });
  const mineRes = (u: string) => all('SELECT * FROM shop_reservations WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', u).map(r => resOut(r, false));
  app.get('/api/shops/reservations', async req => mineRes(me(req)));
  app.post('/api/shops/reservations/:rid/cancel', async req => {
    const u = me(req), r = one('SELECT * FROM shop_reservations WHERE id = ? AND user_id = ?', P(req).rid, u) ?? fail(404, 'not_found', 'Reservierung nicht gefunden.');
    if (!['open', 'ready'].includes(r!.status)) fail(409, 'state', 'Diese Reservierung ist schon abgeschlossen.');
    setRes(r!, { status: 'cancelled' });
    tellTeam(one('SELECT * FROM shops WHERE id = ?', r!.shop_id)!, 'Reservierung storniert', `${r!.qty} × ${r!.article_name} (${r!.code})`);
    return mineRes(u);
  });
  /* Reservierungen (Laden) */
  const deskRes = (sid: string) => all(`SELECT * FROM shop_reservations WHERE shop_id = ? ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'ready' THEN 1 ELSE 2 END, created_at DESC LIMIT 200`, sid).map(r => resOut(r, true));
  app.get('/api/shop/reservations', async req => deskRes(needShop(me(req)).id));
  app.post('/api/shop/reservations/:rid', async req => {
    const s = needShop(me(req)), b = B(req), r = one('SELECT * FROM shop_reservations WHERE id = ? AND shop_id = ?', P(req).rid, s.id) ?? fail(404, 'not_found', 'Reservierung nicht gefunden.');
    const from = ({ ready: 'open', declined: 'open', done: 'ready' } as Record<string, string>)[String(b.status)];
    if (!from) fail(400, 'validation', 'Das geht hier nicht.');
    if (r!.status !== from) fail(409, 'state', 'Diese Reservierung hat sich inzwischen geändert.');
    const answer = clean(str(b, 'answer', { optional: true, max: 200 }), 'der Antwort') || null;
    if (b.status === 'ready') {
      const br = r!.branch_id ? one('SELECT hours FROM shop_branches WHERE id = ?', r!.branch_id) : null, until = holdUntil(JSON.parse(br?.hours ?? s.hours), rulesOf(s).holdDays);
      setRes(r!, { status: 'ready', hold_until: until, answer });
      tellCustomer(r!, `${s.name} legt dir etwas zurück`, `${r!.qty} × ${r!.article_name}, abholen bis ${when(until)}. Dein Code: ${r!.code}`);
    } else if (b.status === 'declined') { setRes(r!, { status: 'declined', answer }); tellCustomer(r!, 'Reservierung nicht möglich', `${s.name}: „${r!.article_name}“${answer ? `. ${answer}` : ' ist gerade nicht da.'}`); }
    else setRes(r!, { status: 'done' });
    return deskRes(s.id);
  });

  /* Artikel pausieren und Liste hochladen */
  app.post('/api/shop/articles/:rid/pause', async req => {
    const u = me(req), s = needShop(u), a = one('SELECT * FROM shop_products WHERE id = ? AND shop_id = ?', P(req).rid, s.id) ?? fail(404, 'not_found', 'Eintrag nicht gefunden.'), pause = B(req).paused !== false;
    if (!pause && a!.paused && shownArticles(s.id).length >= limitsOf(s.id).articles) fail(409, 'article_limit', `Mit ${PLANS[planOf(s.id)].name} sind ${limitsOf(s.id).articles} Artikel sichtbar. Pausiere zuerst einen anderen.`);
    run('UPDATE shop_products SET paused = ? WHERE id = ?', pause ? 1 : 0, a!.id);
    return mineOut(u);
  });
  app.post('/api/shop/import', async req => { const u = me(req), s = needShop(u); return importArticles(s, u, str(B(req), 'text', { min: 1, max: 400_000 }), B(req).apply === true); });

  /* Aktionen */
  app.post('/api/shop/offers', async req => {
    const u = me(req), s = needShop(u), b = B(req), max = limitsOf(s.id).offers;
    if (!max) upgrade('Aktionen', 'plus');
    run('DELETE FROM shop_offers WHERE shop_id = ? AND last_day < ?', s.id, berlinDate());
    if (one('SELECT COUNT(*) n FROM shop_offers WHERE shop_id = ?', s.id)!.n >= max) fail(409, 'offer_limit', `Du kannst bis zu ${max} Aktionen gleichzeitig zeigen.`);
    const last = str(b, 'lastDay', { max: 10 }), today = berlinDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(last) || Number.isNaN(Date.parse(last)) || last < today || last > addDays(today, 90)) fail(400, 'date', 'Bitte wähle ein Ende in den nächsten 90 Tagen.');
    run('INSERT INTO shop_offers (id, shop_id, title, text, last_day, created_at) VALUES (?,?,?,?,?,?)', id('so'), s.id, clean(str(b, 'title', { min: 3, max: 80 }), 'dem Titel'), clean(str(b, 'text', { optional: true, max: 300 }), 'dem Text') || null, last, now());
    return mineOut(u);
  });
  app.delete('/api/shop/offers/:rid', async req => { const u = me(req); run('DELETE FROM shop_offers WHERE id = ? AND shop_id = ?', P(req).rid, needShop(u).id); return mineOut(u); });

  /* Werbeplatz einsetzen */
  app.post('/api/shop/ads', async req => {
    const u = me(req), s = needShop(u), max = limitsOf(s.id).ads, aid = B(req).articleId ? String(B(req).articleId) : null;
    if (!max) upgrade('Werbeplätze', 'plus');
    if (!visible(s)) fail(409, 'not_visible', 'Das geht, sobald dein Laden sichtbar ist.');
    if (runningAd(s.id)) fail(409, 'running', 'Deine Anzeige läuft gerade schon.');
    if (adsUsed(s.id) >= max) fail(409, 'ad_limit', `Du hast deine ${max} Werbeplätze in 30 Tagen schon genutzt.`);
    if (aid && !shownArticles(s.id).some(a => a.id === aid)) fail(404, 'not_found', 'Artikel nicht gefunden.');
    run('INSERT INTO shop_ads (id, shop_id, article_id, starts_at, ends_at) VALUES (?,?,?,?,?)', id('ad'), s.id, aid, now(), now() + AD_DAYS * DAY_MS);
    return mineOut(u);
  });

  /* Filialen und Regeln (Inhaber, Business) */
  const branch = (req: FastifyRequest) => { const u = me(req), s = needOwner(u); if (!limitsOf(s.id).branches) upgrade('Filialen', 'business'); return { u, s }; };
  app.post('/api/shop/branches', async req => {
    const { u, s } = branch(req), f = parseBranch(B(req)), max = limitsOf(s.id).branches;
    if (one('SELECT COUNT(*) n FROM shop_branches WHERE shop_id = ?', s.id)!.n >= max) fail(409, 'branch_limit', `Du kannst bis zu ${max} Filialen anlegen.`);
    run('INSERT INTO shop_branches (id, shop_id, name, street, zip, city, hours, created_at) VALUES (?,?,?,?,?,?,?,?)', id('sb'), s.id, f.name, f.street, f.zip, f.city, f.hours, now());
    return mineOut(u);
  });
  app.put('/api/shop/branches/:rid', async req => {
    const { u, s } = branch(req), f = parseBranch(B(req));
    if (!one('SELECT 1 FROM shop_branches WHERE id = ? AND shop_id = ?', P(req).rid, s.id)) fail(404, 'not_found', 'Filiale nicht gefunden.');
    run('UPDATE shop_branches SET name = ?, street = ?, zip = ?, city = ?, hours = ? WHERE id = ?', f.name, f.street, f.zip, f.city, f.hours, P(req).rid);
    return mineOut(u);
  });
  app.delete('/api/shop/branches/:rid', async req => {
    const u = me(req), s = needOwner(u);
    if (one(`SELECT 1 FROM shop_reservations WHERE shop_id = ? AND branch_id = ? AND status IN ('open','ready')`, s.id, P(req).rid)) fail(409, 'open_reservations', 'Für diese Filiale gibt es noch offene Reservierungen.');
    run('DELETE FROM shop_branches WHERE id = ? AND shop_id = ?', P(req).rid, s.id); return mineOut(u);
  });
  app.put('/api/shop/rules', async req => {
    const u = me(req), s = needOwner(u), b = B(req); if (!limitsOf(s.id).rules) upgrade('Eigene Regeln', 'business');
    const holdDays = Number(b.holdDays); if (!Number.isInteger(holdDays) || holdDays < 1 || holdDays > 7) fail(400, 'validation', 'Bitte wähle 1 bis 7 Tage.');
    const from = b.deliveryFrom == null || b.deliveryFrom === '' ? null : Number(String(b.deliveryFrom).replace(',', '.')); if (from != null && !(from >= 0 && from <= 10000)) fail(400, 'price', 'Bitte prüfe den Betrag.');
    run('UPDATE shops SET rules = ?, updated_at = ? WHERE id = ?', JSON.stringify({ holdDays, deliveryFrom: from, pickupNote: clean(str(b, 'pickupNote', { optional: true, max: 200 }), 'dem Hinweis') || null }), now(), s.id);
    return mineOut(u);
  });

  /* Mitarbeiter: Einladungscode, beitreten, entfernen, selbst gehen */
  app.post('/api/shop/invites', async req => {
    const u = me(req), s = needOwner(u), max = limitsOf(s.id).staff; if (!max) upgrade('Mitarbeiterzugänge', 'plus');
    const used = (one('SELECT COUNT(*) n FROM shop_staff WHERE shop_id = ?', s.id)!.n as number) + (one('SELECT COUNT(*) n FROM shop_invites WHERE shop_id = ?', s.id)!.n as number);
    if (used >= max) fail(409, 'staff_limit', `Mit ${PLANS[planOf(s.id)].name} sind bis zu ${max} Zugänge möglich, offene Einladungen zählen mit.`);
    run('INSERT INTO shop_invites (code, shop_id, name, created_at) VALUES (?,?,?,?)', code(8), s.id, str(B(req), 'name', { min: 2, max: 60 }), now());
    return mineOut(u);
  });
  app.delete('/api/shop/invites/:code', async req => { const u = me(req); run('DELETE FROM shop_invites WHERE code = ? AND shop_id = ?', P(req).code, needOwner(u).id); return mineOut(u); });
  app.post('/api/shop/join', async req => {
    const u = me(req); throttle('shopjoin:' + u, 10, 3600_000);
    const c = str(B(req), 'code', { min: 6, max: 12 }).toUpperCase().replace(/[^A-Z0-9]/g, ''), inv = one('SELECT * FROM shop_invites WHERE code = ? AND created_at > ?', c, now() - 14 * DAY_MS) ?? fail(404, 'invite_invalid', 'Dieser Code ist ungültig oder abgelaufen.');
    if (ownShop(u)) fail(409, 'has_shop', 'Du hast selbst einen Laden. Bitte nutze dafür ein anderes Konto.');
    if (isShopAccount(u)) fail(409, 'shop_account', 'Dieses Konto ist für einen eigenen Laden. Zum Mitarbeiten nimm bitte dein normales Konto.');
    if (one('SELECT 1 FROM shop_staff WHERE user_id = ?', u)) fail(409, 'already_member', 'Du arbeitest schon in einem Laden mit. Verlasse ihn zuerst.');
    if (one('SELECT COUNT(*) n FROM shop_staff WHERE shop_id = ?', inv!.shop_id)!.n >= limitsOf(inv!.shop_id).staff) fail(409, 'staff_limit', 'Der Laden hat gerade keinen freien Zugang.');
    tx(() => { run('INSERT INTO shop_staff (user_id, shop_id, created_at) VALUES (?,?,?)', u, inv!.shop_id, now()); run('DELETE FROM shop_invites WHERE code = ?', c); });
    const s = one('SELECT * FROM shops WHERE id = ?', inv!.shop_id)!;
    notify(s.owner_id, { type: 'shop', title: 'Neuer Zugang zu deinem Laden', body: `${inv!.name} hat die Einladung angenommen.`, link: { screen: 'shops/mine' } });
    return mineOut(u);
  });
  app.delete('/api/shop/staff/:uid', async req => {
    const u = me(req), target = P(req).uid;
    if (target === u) { run('DELETE FROM shop_staff WHERE user_id = ?', u); return mineOut(u); }
    const s = needOwner(u);
    if (run('DELETE FROM shop_staff WHERE user_id = ? AND shop_id = ?', target, s.id).changes) notify(target, { type: 'shop', title: `Kein Zugang mehr zu ${s.name}`, body: 'Der Inhaber hat deinen Zugang entfernt.' });
    return mineOut(u);
  });
}
