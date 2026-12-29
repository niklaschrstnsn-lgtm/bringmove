/* Grenze für private Kuriere (Eigentümer 23.12.2026): ohne Gewerbe höchstens 250 € im Kalenderjahr.
 *  Die Zahl der Fahrten begrenzt nicht (Eigentümer 23.12.2026: 10 Fahrten zu je 10 € wären erst 100 €); die Konsole zeigt sie nur an.
 *  - Gezählt wird ab der Buchung mit dem vollen Betrag (Lieferpreis + Trinkgeld über die App, abzüglich Erstattungen), nicht der Gewinn.
 *    Eine stornierte Fahrt zählt nicht mehr. Es gibt keinen eigenen Zähler: Die Werte kommen immer frisch aus den Aufträgen.
 *  - An der Grenze: keine neuen Angebote und Buchungen. Gebuchte Fahrten, Chat, Bewertungen und Profil gehen weiter.
 *  - Weiter geht es ab 1. Januar oder mit Gewerbe: Nachweis hochladen → das Team prüft (trade_requests) → gleiches Konto, keine Grenze.
 *  - Gewerbliche Kuriere, Unternehmen und Teamfahrer haben keine Grenze. Der Kunde erfährt davon nichts.
 *  - Konto gelöscht: Der Stand bleibt bis Jahresende unter einem Schlüssel der bestätigten Handynummer (nicht die Nummer selbst) gemerkt,
 *    damit ein neues Konto nicht wieder bei null beginnt.
 * Die Werte sind ein Entwurf des Eigentümers und vor dem Start anwaltlich zu bestätigen (docs/recht/LEGAL_CHECKLIST.md). */
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { config } from './config.ts';
import { berlinDate, fail, money } from './domain.ts';
import { notify } from './messaging.ts';
import { paymentBasis } from './payments.ts';
import { withoutTrade } from './trade.ts';
import { addDocument } from './documents.ts';
import { hashCode } from './auth.ts';

/** minCents: Sind weniger als 5 € frei, gilt die Grenze als erreicht (dafür fährt niemand mehr). manyRides: ab so vielen Fahrten steht
 *  das Konto in der Konsole, auch weit unter 250 € (regelmäßig? ungewöhnlich niedrige Preise?) – nur Anzeige, keine Sperre. */
export const PRIVATE_LIMIT = { cents: 250_00, warnCents: 200_00, minCents: 5_00, manyRides: 10 } as const;
const yearOf = (ts: number) => Number(berlinDate(ts).slice(0, 4));
const phoneKey = (phone: string) => hashCode('privatelimit:' + phone);
/** Mit echter Bezahlung zählen Testbuchungen nicht mit; solange es nur Testzahlungen gibt, zählen sie (sonst wäre die Grenze nicht prüfbar) */
const counts = (orderId: string) => config.paymentProvider === 'test' || paymentBasis(orderId).basis !== 'test';

type Usage = { year: number; rides: number; cents: number };
/** Stand im Kalenderjahr (Berliner Zeit, Datum der Buchung) */
export function privateUsage(uid: string, t = now()): Usage {
  const year = yearOf(t);
  const list = all(`SELECT o.id, o.price_cents, o.confirmed_at,
      (SELECT COALESCE(SUM(amount_cents), 0) FROM order_tips x WHERE x.order_id = o.id) tip,
      (SELECT COALESCE(SUM(price_part_cents), 0) FROM order_refunds r WHERE r.order_id = o.id) refunded
    FROM orders o WHERE o.driver_id = ? AND o.status IN ('confirmed','at_pickup','in_transit','at_dropoff','delivered') AND o.confirmed_at IS NOT NULL`, uid)
    .filter(o => yearOf(o.confirmed_at) === year && counts(o.id));
  // Arbeiten als Helfer (services.ts) zählen in dieselbe Grenze
  const jobs = all(`SELECT price_cents, booked_at FROM service_jobs WHERE provider_id = ? AND status IN ('booked','done')`, uid).filter(j => yearOf(j.booked_at) === year);
  const phone = one('SELECT phone FROM users WHERE id = ? AND phone_verified = 1', uid)?.phone as string | undefined;
  const old = phone ? one('SELECT rides, cents FROM private_limit_carry WHERE phone_key = ? AND year = ?', phoneKey(phone), year) : null;
  return { year, rides: list.length + jobs.length + (old?.rides ?? 0), cents: jobs.reduce((s, j) => s + j.price_cents, 0) + list.reduce((s, o) => s + Math.max(0, o.price_cents - o.refunded) + o.tip, 0) + (old?.cents ?? 0) };
}
const reached = (u: Usage) => PRIVATE_LIMIT.cents - u.cents < PRIVATE_LIMIT.minCents;
const near = (u: Usage) => u.cents >= PRIVATE_LIMIT.warnCents;
/** Passt noch eine Fahrt mit diesem Preis? */
const fits = (u: Usage, cents: number) => !reached(u) && u.cents + cents <= PRIVATE_LIMIT.cents;

export const limitReached = (uid: string) => withoutTrade(uid) && reached(privateUsage(uid));
/** Darf der Kurier diese Fahrt noch übernehmen? (ohne Fehlermeldung – für die Kundenseite) */
export const limitAllows = (uid: string, cents: number) => !withoutTrade(uid) || fits(privateUsage(uid), cents);

const REACHED = 'Du hast deine Grenze für dieses Jahr erreicht. Ab 1. Januar kannst du wieder als Privatperson fahren oder jetzt mit Gewerbe weitermachen.';
/** Vor Angebot und Direktbuchung (nur private Kuriere) */
export function assertPrivateLimit(uid: string, cents: number) {
  if (!withoutTrade(uid)) return;
  const u = privateUsage(uid);
  if (reached(u)) fail(409, 'private_limit', REACHED);
  if (!fits(u, cents)) fail(409, 'private_limit_amount', `Ohne Gewerbe sind dieses Jahr noch ${money(PRIVATE_LIMIT.cents - u.cents)} frei. Biete höchstens diesen Betrag an oder füge im Profil ein Gewerbe hinzu.`);
}

/** Nach einer Buchung: offene Angebote zurückziehen, die nicht mehr in die Grenze passen, und einmal je Jahr warnen bzw. die Grenze melden */
export function afterPrivateBooking(uid: string): { orderId: string }[] {
  if (!withoutTrade(uid)) return [];
  const u = privateUsage(uid), gone: { orderId: string }[] = [];
  for (const f of all(`SELECT f.id, f.order_id, f.price_cents FROM offers f JOIN orders o ON o.id = f.order_id WHERE f.driver_id = ? AND f.status = 'pending' AND o.status = 'open'`, uid)) {
    if (fits(u, f.price_cents)) continue;
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f.id);
    gone.push({ orderId: f.order_id });
  }
  const stage = reached(u) ? 'reached' : near(u) ? 'near' : null;
  if (stage && !one('SELECT 1 FROM private_limit_notices WHERE user_id = ? AND year = ? AND stage = ?', uid, u.year, stage)) {
    run('INSERT INTO private_limit_notices (user_id, year, stage, created_at) VALUES (?,?,?,?)', uid, u.year, stage, now());
    notify(uid, stage === 'reached'
      ? { type: 'private_limit', title: 'Grenze für dieses Jahr erreicht', body: 'Deine gebuchten Fahrten machst du ganz normal zu Ende. Neue gehen ab 1. Januar oder mit Gewerbe.', link: { screen: 'driver/private' }, important: true }
      : { type: 'private_limit', title: `Du hast noch ${money(PRIVATE_LIMIT.cents - u.cents)} frei`, body: 'So viel kannst du dieses Jahr noch ohne Gewerbe verdienen. So meldest du ein Kleingewerbe an.', link: { screen: 'driver/private' } });
  }
  return gone;
}

/* ---------- Gewerbe hinzufügen ---------- */
const openRequest = (uid: string) => one(`SELECT * FROM trade_requests WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, uid);
/** Privater Kurier lädt den Gewerbenachweis hoch. Privat bleibt er, bis das Team geprüft hat. */
export function requestTrade(uid: string, photoId: unknown) {
  if (openRequest(uid)?.status === 'pending') fail(409, 'state', 'Dein Gewerbenachweis wird schon geprüft.');
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(photoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
  tx(() => {
    addDocument(uid, photoId as string, 'trade_license');
    run(`INSERT INTO trade_requests (id, user_id, status, created_at) VALUES (?,?,'pending',?)`, id('tr'), uid, now());
  });
  if (config.autoApproveDrivers) decideTrade(uid, true);
}
/** Entscheidung des Teams (Konsole) */
export function decideTrade(uid: string, approve: boolean, reason?: string) {
  const r = openRequest(uid);
  if (r?.status !== 'pending') fail(409, 'state', 'Für dieses Konto liegt kein Gewerbenachweis zur Prüfung vor.');
  tx(() => {
    run('UPDATE trade_requests SET status = ?, reason = ?, decided_at = ? WHERE id = ?', approve ? 'approved' : 'rejected', reason ?? null, now(), r!.id);
    if (approve) run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id = ?`, uid);
  });
  notify(uid, approve
    ? { type: 'trade_ok', title: 'Dein Gewerbe ist bestätigt', body: 'Du fährst jetzt ohne Grenze. Deine Bewertungen und Aufträge bleiben erhalten.', link: { screen: 'driver/profile' }, important: true }
    : { type: 'trade_rejected', title: 'Gewerbenachweis nicht bestätigt', body: `${reason} Du kannst einen neuen Nachweis hochladen.`, link: { screen: 'driver/private' }, important: true });
}

/** Für die App: null = keine Grenze (Gewerbe, Unternehmen, Team) */
export function privateLimitOut(uid: string) {
  if (!withoutTrade(uid)) return null;
  const u = privateUsage(uid), r = openRequest(uid);
  return { year: u.year, rides: u.rides, amount: u.cents / 100, maxAmount: PRIVATE_LIMIT.cents / 100, reached: reached(u), near: near(u),
    request: r && r.status !== 'approved' ? { status: r.status as 'pending' | 'rejected', reason: r.reason as string | null, at: r.created_at as number } : null };
}
/** Für die Konsole: Nachweise zur Prüfung, dann private Kuriere an oder nahe der Grenze oder mit vielen Fahrten */
export function privateLimitList() {
  const who = (r: Row) => ({ id: r.user_id as string, name: `${r.first_name} ${r.last_name}` });
  const requests = all(`SELECT t.user_id, t.created_at, u.first_name, u.last_name FROM trade_requests t JOIN users u ON u.id = t.user_id WHERE t.status = 'pending' AND u.deleted_at IS NULL ORDER BY t.created_at`)
    .map(r => ({ ...who(r), at: r.created_at as number }));
  const limits = all(`SELECT d.user_id, u.first_name, u.last_name FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.account_type = 'individual' AND d.trade_status = 'none' AND u.deleted_at IS NULL`)
    .map(r => { const u = privateUsage(r.user_id); return { ...who(r), rides: u.rides, amount: u.cents / 100, reached: reached(u), near: near(u) }; })
    .filter(x => x.near || x.reached || x.rides >= PRIVATE_LIMIT.manyRides).sort((a, b) => Number(b.reached) - Number(a.reached) || b.amount - a.amount);
  return { requests, limits };
}

/** Vor der Kontolöschung (in deren Transaktion): Stand bis Jahresende merken */
export function rememberPrivateUsage(uid: string) {
  const phone = one('SELECT phone FROM users WHERE id = ? AND phone_verified = 1', uid)?.phone as string | undefined;
  if (!phone || !withoutTrade(uid)) return;
  const u = privateUsage(uid); // enthält einen früher gemerkten Stand schon
  if (u.rides || u.cents) run('INSERT OR REPLACE INTO private_limit_carry (phone_key, year, rides, cents, created_at) VALUES (?,?,?,?,?)', phoneKey(phone), u.year, u.rides, u.cents, now());
}
export function cleanupPrivateLimit(t = now()) {
  const y = yearOf(t);
  return { deleted: Number(run('DELETE FROM private_limit_carry WHERE year < ?', y).changes) + Number(run('DELETE FROM private_limit_notices WHERE year < ?', y).changes) };
}
