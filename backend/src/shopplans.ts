/* Laden-Abos: Kostenlos, Plus und Business mit Grenzen, Buchung, Wechsel, Kündigung und Verlängerung.
 *
 * - Preise stehen NICHT im Code, sondern in SHOP_PLAN_PRICES (config.ts). Ohne Preise steht in der App „Preis noch offen“.
 * - Gebucht wird über den Zahlungsanbieter. Im Live-Betrieb gibt es keine Buchung mit Testgeld (bookable): Bis echte Zahlungen
 *   angeschlossen und die Rechtstexte geprüft sind, kann dort nur das Team einen kostenlosen Testzeitraum freischalten.
 * - Solange Kunden direkt bezahlen (config.directPay), bestellt der Laden per Überweisung (planorders.ts). Diese Abos verlängern sich nie von selbst.
 * - Ein Testzeitraum endet immer von selbst mit Kostenlos, außer der Laden bucht vorher ausdrücklich.
 * - Beim Wechsel nach unten wird nichts gelöscht. Artikel über der Grenze werden pausiert, der Laden wählt selbst aus.
 * - Ein Abo verbessert nie den Platz in der normalen Liste. Werbeplätze stehen getrennt und heißen „Anzeige“ (shopextras.ts). */
import { all, one, run, id, now, tx, type Row } from './db.ts';
import { fail } from './domain.ts';
import { config } from './config.ts';
import { provider } from './payments.ts';
import { notify } from './messaging.ts';
import { cancelOrder, createOrder, expireOrders, invoicesOf, openOrder, orderOut, settleOrder, viaTransfer } from './planorders.ts';

export type PlanId = 'free' | 'plus' | 'business';
export type Interval = 'month' | 'year';
type Limits = { articles: number; media: boolean; offers: number; posts: number; staff: number; ads: number; branches: number; import: boolean; stats: 'basic' | 'more' | 'full'; rules: boolean };
export const PLANS: Record<PlanId, { name: string; rank: number; text: string; limits: Limits }> = {
  free: { name: 'Kostenlos', rank: 0, text: 'Für Geschäfte, die BringMove erst einmal kennenlernen möchten.',
    limits: { articles: 10, media: false, offers: 0, posts: 0, staff: 0, ads: 0, branches: 0, import: false, stats: 'basic', rules: false } },
  plus: { name: 'Plus', rank: 1, text: 'Für Geschäfte, die mehr zeigen und Stammkunden erreichen möchten.',
    limits: { articles: 150, media: true, offers: 10, posts: 4, staff: 3, ads: 2, branches: 0, import: true, stats: 'more', rules: false } },
  business: { name: 'Business', rank: 2, text: 'Für Geschäfte mit vielen Artikeln oder mehreren Filialen.',
    limits: { articles: 1000, media: true, offers: 10, posts: 4, staff: 10, ads: 6, branches: 20, import: true, stats: 'full', rules: true } },
};
/** Leistungen, wie sie die App zeigt. Aus den Grenzen abgeleitet, damit nie etwas beworben wird, was es nicht gibt */
function rows(p: PlanId): [icon: string, text: string][] {
  const l = PLANS[p].limits, articles: [string, string] = ['box', `Bis zu ${l.articles.toLocaleString('de-DE')} Artikel`];
  if (p === 'free') return [['user', 'Eigenes Laden-Profil'], ['clock', 'Öffnungszeiten und Standort'], articles, ['pin', 'Route für Kunden'], ['cal', 'Reservierungen zum Abholen'], ['qr', 'QR-Code für dein Geschäft'], ['chart', 'Zahl der Besucher deines Profils']];
  if (p === 'plus') return [['checkCircle', 'Alles aus Kostenlos'], articles, ['image', 'Eigenes Logo und Titelbild'], ['tag', `Bis zu ${l.offers} Aktionen gleichzeitig`], ['news', `${l.posts} Neuigkeiten in 30 Tagen an deine Follower`],
    ['chart', 'Statistik mit Routen, Artikeln und Reservierungen'], ['users', `Bis zu ${l.staff} Mitarbeiterzugänge`], ['megaphone', `${l.ads} Werbeplätze in 30 Tagen, als „Anzeige“ markiert`], ['upload', 'Artikelliste hochladen']];
  return [['checkCircle', 'Alles aus Plus'], articles, ['store', `Bis zu ${l.branches} Filialen mit einem gemeinsamen Sortiment`], ['users', `Bis zu ${l.staff} Mitarbeiterzugänge`], ['chart', 'Statistik je Filiale und über 12 Monate'],
    ['megaphone', `${l.ads} Werbeplätze in 30 Tagen`], ['sliders', 'Eigene Regeln für Abholung und Lieferung'], ['headset', 'Deine Fragen an den Support stehen beim Team weiter vorn']];
}
const isPlan = (v: unknown): v is PlanId => typeof v === 'string' && Object.hasOwn(PLANS, v);

/* ---------- Preise ---------- */
/** Cent: Plus Monat, Plus Jahr, Business Monat, Business Jahr */
function prices(): Record<'plus' | 'business', Record<Interval, number>> | null {
  const p = config.shopPlanPrices.split(',').map(s => Number(s.trim()));
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n <= 0)) return null;
  return { plus: { month: p[0], year: p[1] }, business: { month: p[2], year: p[3] } };
}
/** Testweise buchen geht nur in Demo/Entwicklung und solange der Bereich live nur für die Vorschau-Konten offen ist (config.shops aus) */
export const bookable = () => !!prices() && (viaTransfer() || config.dev || !config.shops || !provider().test);
export function plansOut() {
  const p = prices();
  return { bookable: bookable(), transfer: viaTransfer(), test: !viaTransfer() && provider().test, plans: (Object.keys(PLANS) as PlanId[]).map(k => {
    const q = k === 'free' ? null : p?.[k];
    return { id: k, name: PLANS[k].name, text: PLANS[k].text, features: rows(k).map(r => r[1]), icons: rows(k).map(r => r[0]), month: k === 'free' ? 0 : q ? q.month / 100 : null, year: k === 'free' ? null : q ? q.year / 100 : null,
      saving: q && q.month * 12 > q.year ? (q.month * 12 - q.year) / 100 : null };
  }) };
}

/* ---------- Aktueller Tarif ---------- */
const DAY = 86400_000;
const lastPay = (sid: string) => one('SELECT * FROM shop_plan_payments WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', sid);
/** Per Überweisung bezahlt (oder ab jetzt nur noch so möglich): endet von selbst, der Laden verlängert ausdrücklich */
const byTransfer = (sid: string) => viaTransfer() || lastPay(sid)?.provider === 'transfer';
/** Schon bezahlter Zeitraum, der nach dem laufenden beginnt */
const prepaid = (sid: string, t: number) => one(`SELECT * FROM shop_plan_payments WHERE shop_id = ? AND provider = 'transfer' AND period_start >= ? ORDER BY period_start LIMIT 1`, sid, t);
const EXTEND_DAYS = 30;
const sub = (sid: string) => one('SELECT * FROM shop_subscriptions WHERE shop_id = ?', sid);
export const planOf = (sid: string): PlanId => (sub(sid)?.plan as PlanId | undefined) ?? 'free';
export const limitsOf = (sid: string) => PLANS[planOf(sid)].limits;
export function subscriptionOut(sid: string) {
  const s = sub(sid), plan = planOf(sid);
  return { plan, name: PLANS[plan].name, interval: (s?.interval ?? null) as Interval | 'grant' | null, endsAt: s?.ends_at ?? null, cancelled: !!s?.cancelled_at,
    // per Überweisung: endet von selbst; extend = lässt sich jetzt verlängern; order = offene Bestellung; invoices = bezahlte Rechnungen
    transfer: !!s && s.interval !== 'grant' && byTransfer(sid), extend: !!s && s.interval !== 'grant' && viaTransfer() && !s.next_plan && s.ends_at - now() <= EXTEND_DAYS * DAY,
    order: (o => (o ? orderOut(o) : null))(openOrder(sid)), invoices: invoicesOf(sid),
    next: s?.next_plan ? { plan: s.next_plan as PlanId, name: PLANS[s.next_plan as PlanId].name, interval: s.next_interval as Interval } : null,
    payments: all('SELECT * FROM shop_plan_payments WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 24', sid).map(p => ({ id: p.id, label: `${PLANS[p.plan as PlanId].name}, ${p.interval === 'year' ? 'ein Jahr' : 'ein Monat'}`,
      amount: p.amount_cents / 100, credit: p.credit_cents / 100, test: !!p.test, from: p.period_start, to: p.period_end, at: p.created_at })) };
}
/** Ein Monat bzw. Jahr weiter, am selben Tag; gibt es den Tag nicht (31.), dann der letzte des Monats */
export function addPeriod(from: number, interval: Interval, anchor = from) {
  const d = new Date(from), months = interval === 'year' ? 12 : 1, day = new Date(anchor).getUTCDate();
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, Math.min(day, last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

/* ---------- Buchen und wechseln ---------- */
/** Was passiert bei dieser Wahl? Dieselbe Rechnung für die Anzeige und für die Buchung */
function quote(sid: string, plan: PlanId, interval: Interval) {
  const p = prices(); if (!p || !bookable()) fail(503, 'plans_closed', 'Abos können noch nicht gebucht werden.');
  if (plan === 'free') fail(400, 'validation', 'Zu Kostenlos wechselst du, indem du dein Abo kündigst.');
  const s = sub(sid), t = now(), price = p![plan as 'plus' | 'business'][interval], base = { plan, interval, price: price / 100 };
  if (s?.next_plan && prepaid(sid, s.ends_at)) fail(409, 'prepaid', 'Dein nächster Zeitraum ist schon bezahlt. Für eine Änderung schreib uns bitte im Support-Chat.');
  if (!s) return { ...base, kind: 'now' as const, credit: 0, amount: price / 100, startsAt: t, endsAt: addPeriod(t, interval) };
  if (s.interval === 'grant') return { ...base, kind: 'later' as const, credit: 0, amount: price / 100, startsAt: s.ends_at as number, endsAt: addPeriod(s.ends_at, interval) };
  if (viaTransfer() && s.plan === plan) { // verlängern statt automatisch weiterlaufen
    if (s.ends_at - t > EXTEND_DAYS * DAY) fail(409, 'same_plan', `Dein Abo ist bis zum ${day(s.ends_at)} bezahlt. Verlängern kannst du ab dem ${day(s.ends_at - EXTEND_DAYS * DAY)}.`);
    return { ...base, kind: 'later' as const, credit: 0, amount: price / 100, startsAt: s.ends_at as number, endsAt: addPeriod(s.ends_at, interval) };
  }
  if (s.plan === plan && s.interval === interval && !s.next_plan && !s.cancelled_at) fail(409, 'same_plan', 'Dieses Abo hast du schon.');
  if (s.plan === plan && s.interval === interval) return { ...base, kind: 'keep' as const, credit: 0, amount: 0, startsAt: s.started_at as number, endsAt: s.ends_at as number };
  if (PLANS[plan].rank > PLANS[s.plan as PlanId].rank) {
    if (s.interval === 'year' && interval === 'month') fail(409, 'interval', `Dein ${PLANS[s.plan as PlanId].name} läuft als Jahres-Abo. Bitte wähle auch ${PLANS[plan].name} für ein Jahr, dann rechnen wir den Rest an.`);
    // Restliche volle Tage des laufenden Zeitraums anrechnen
    const paid = one('SELECT amount_cents + credit_cents AS c, period_start, period_end FROM shop_plan_payments WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', sid);
    const total = paid ? Math.max(1, Math.round((paid.period_end - paid.period_start) / DAY)) : 1, left = paid ? Math.max(0, Math.min(total, Math.floor((paid.period_end - t) / DAY))) : 0;
    const credit = paid ? Math.min(price, Math.floor(paid.c * left / total)) : 0;
    return { ...base, kind: 'now' as const, credit: credit / 100, amount: (price - credit) / 100, startsAt: t, endsAt: addPeriod(t, interval) };
  }
  return { ...base, kind: 'later' as const, credit: 0, amount: price / 100, startsAt: s.ends_at as number, endsAt: addPeriod(s.ends_at, interval) };
}
function charge(sid: string, uid: string, plan: PlanId, interval: Interval, amount: number, credit: number, from: number, to: number) {
  const p = provider(), ref = amount > 0 ? p.authorize(sid, amount).ref : 'anrechnung';
  if (amount > 0) p.capture(ref);
  run(`INSERT INTO shop_plan_payments (id, shop_id, user_id, plan, interval, amount_cents, credit_cents, provider, provider_ref, test, period_start, period_end, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id('spp'), sid, uid, plan, interval, amount, credit, p.name, ref, p.test ? 1 : 0, from, to, now());
}
function setPlan(sid: string, plan: PlanId, interval: Interval | 'grant', from: number, to: number) {
  run(`INSERT INTO shop_subscriptions (shop_id, plan, interval, started_at, ends_at, updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(shop_id) DO UPDATE SET plan = excluded.plan, interval = excluded.interval, started_at = excluded.started_at, ends_at = excluded.ends_at, cancelled_at = NULL, next_plan = NULL, next_interval = NULL, reminded_at = NULL, updated_at = excluded.updated_at`,
  sid, plan, interval, from, to, now());
  pauseExtra(sid);
}
/** Artikel über der Grenze pausieren: die ältesten bleiben sichtbar, der Laden kann danach tauschen */
function pauseExtra(sid: string) {
  const rows = all('SELECT id FROM shop_products WHERE shop_id = ? AND paused = 0 ORDER BY created_at, rowid', sid);
  for (const r of rows.slice(limitsOf(sid).articles)) run('UPDATE shop_products SET paused = 1 WHERE id = ?', r.id);
}
type Body = Record<string, any>;
export function bookPlan(s: Row, b: Body) {
  if (!isPlan(b.plan) || (b.interval !== 'month' && b.interval !== 'year')) fail(400, 'validation', 'Bitte wähle einen Tarif.');
  const q = quote(s.id, b.plan as PlanId, b.interval as Interval);
  if (b.quote === true) return q;
  if (b.confirm !== true) fail(400, 'confirm', 'Bitte bestätige die Buchung.');
  // Gebucht wird nur der Betrag, der angezeigt wurde
  if (Number(b.amount) !== q.amount) fail(409, 'price_changed', 'Der Betrag hat sich geändert. Bitte prüfe ihn noch einmal.');
  if (viaTransfer() && q.kind !== 'keep') {
    if (q.amount > 0) { const o = tx(() => createOrder(s, q)); return { ...q, order: orderOut(o) }; }
    tx(() => { // ganz durch die Anrechnung gedeckt: nichts zu überweisen
      paid(s, q.plan, q.interval, 0, Math.round(q.credit * 100), 'anrechnung', q.startsAt, q.endsAt); setPlan(s.id, q.plan, q.interval, q.startsAt, q.endsAt);
    });
    return q;
  }
  tx(() => {
    if (q.kind === 'now') { charge(s.id, s.owner_id, q.plan, q.interval, Math.round(q.amount * 100), Math.round(q.credit * 100), q.startsAt, q.endsAt); setPlan(s.id, q.plan, q.interval, q.startsAt, q.endsAt); }
    else if (q.kind === 'keep') run('UPDATE shop_subscriptions SET cancelled_at = NULL, next_plan = NULL, next_interval = NULL, updated_at = ? WHERE shop_id = ?', now(), s.id);
    else run('UPDATE shop_subscriptions SET cancelled_at = NULL, next_plan = ?, next_interval = ?, updated_at = ? WHERE shop_id = ?', q.plan, q.interval, now(), s.id);
  });
  return q;
}
const paid = (s: Row, plan: PlanId, interval: Interval, amount: number, credit: number, ref: string, from: number, to: number) =>
  run(`INSERT INTO shop_plan_payments (id, shop_id, user_id, plan, interval, amount_cents, credit_cents, provider, provider_ref, test, period_start, period_end, created_at) VALUES (?,?,?,?,?,?,?,'transfer',?,0,?,?,?)`,
    id('spp'), s.id, s.owner_id, plan, interval, amount, credit, ref, from, to, now());
/** Team hat den Geldeingang gesehen: Der bestellte Zeitraum beginnt jetzt oder nach dem laufenden, dazu entsteht die Rechnung */
export function payPlanOrder(oid: string, staffId: string) {
  const o = one('SELECT * FROM shop_plan_orders WHERE id = ?', oid) ?? fail(404, 'not_found', 'Bestellung nicht gefunden.');
  const s = one('SELECT id, owner_id, name FROM shops WHERE id = ?', o!.shop_id) ?? fail(409, 'shop_gone', 'Diesen Laden gibt es nicht mehr. Bitte überweise den Betrag zurück und storniere die Bestellung.');
  const plan = o!.plan as PlanId, interval = o!.interval as Interval, t = now();
  const no = tx(() => {
    const x = sub(o!.shop_id), later = !!x && x.ends_at > t && o!.kind === 'later', from = later ? x!.ends_at as number : t, to = addPeriod(from, interval);
    if (later && x!.next_plan && prepaid(o!.shop_id, x!.ends_at)) fail(409, 'prepaid', 'Der nächste Zeitraum ist schon bezahlt.');
    const n = settleOrder(o!, staffId, from, to);
    paid(s!, plan, interval, o!.amount_cents, o!.credit_cents, n, from, to);
    if (later) run('UPDATE shop_subscriptions SET cancelled_at = NULL, next_plan = ?, next_interval = ?, updated_at = ? WHERE shop_id = ?', plan, interval, t, o!.shop_id);
    else setPlan(o!.shop_id, plan, interval, from, to);
    tell(s!.owner_id, later ? `${PLANS[plan].name} ist bezahlt` : `${PLANS[plan].name} ist aktiv`, `Danke, deine Zahlung ist da. ${later ? `Ab dem ${day(from)} läuft dein Laden` : 'Dein Laden läuft jetzt'} mit ${PLANS[plan].name} bis zum ${day(to)}. Die Rechnung ${n} findest du beim Abo.`);
    return n;
  });
  return { invoice: no, shop: s!.name as string };
}
/** Team schließt eine Bestellung ohne Zahlung */
export function dropPlanOrder(oid: string, staffId: string) {
  const o = one(`SELECT * FROM shop_plan_orders WHERE id = ? AND status = 'open'`, oid) ?? fail(404, 'not_found', 'Diese Bestellung ist nicht mehr offen.');
  cancelOrder(o!.shop_id, staffId);
  return o!;
}
/** Kündigen: läuft bis zum Ende des bezahlten Zeitraums, danach Kostenlos */
export function cancelPlan(s: Row) {
  const x = sub(s.id); if (!x) fail(409, 'no_plan', 'Du hast kein Abo.');
  if (x!.next_plan && prepaid(s.id, x!.ends_at)) fail(409, 'prepaid', 'Dein nächster Zeitraum ist schon bezahlt. Schreib uns bitte im Support-Chat.');
  run('UPDATE shop_subscriptions SET cancelled_at = ?, next_plan = NULL, next_interval = NULL, updated_at = ? WHERE shop_id = ?', x!.interval === 'grant' ? null : now(), now(), s.id);
}

/* ---------- Team: kostenloser Testzeitraum ---------- */
export function grantPlan(s: Row, plan: unknown, days: unknown) {
  const cur = sub(s.id);
  if (cur && cur.interval !== 'grant') fail(409, 'paid_plan', 'Dieser Laden hat ein gebuchtes Abo. Ein Testzeitraum geht nur ohne Abo.');
  if (plan === 'free') { if (cur) endPlan(s.id, s.owner_id, 'Dein Testzeitraum wurde vom Team beendet.'); return; }
  if (cur?.next_plan && prepaid(s.id, cur.ends_at)) fail(409, 'prepaid', 'Der Laden hat für die Zeit nach dem Test schon bezahlt.');
  const n = Number(days);
  if (!isPlan(plan) || !Number.isInteger(n) || n < 1 || n > 365) fail(400, 'validation', 'Bitte Tarif und 1 bis 365 Tage angeben.');
  setPlan(s.id, plan as PlanId, 'grant', now(), now() + n * DAY);
  tell(s.owner_id, `Du kannst ${PLANS[plan as PlanId].name} kostenlos testen`, `Bis zum ${day(now() + n * DAY)}. Danach geht es automatisch mit Kostenlos weiter, es entstehen keine Kosten.`);
}
const day = (t: number) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(t);
const tell = (uid: string, title: string, body: string) => notify(uid, { type: 'shop', important: true, title, body, link: { screen: 'shops/plan' } });
function endPlan(sid: string, uid: string, why: string) {
  const before = one('SELECT COUNT(*) n FROM shop_products WHERE shop_id = ? AND paused = 1', sid)!.n as number;
  run('DELETE FROM shop_subscriptions WHERE shop_id = ?', sid); pauseExtra(sid);
  const paused = (one('SELECT COUNT(*) n FROM shop_products WHERE shop_id = ? AND paused = 1', sid)!.n as number) - before;
  tell(uid, 'Dein Laden läuft jetzt mit Kostenlos', `${why} Gelöscht wurde nichts.${paused ? ` ${paused === 1 ? '1 Artikel ist' : `${paused} Artikel sind`} pausiert, du kannst selbst wählen, welche sichtbar sind.` : ''}`);
}
/** Regelmäßig: Zeitraum vorbei → verlängern, wechseln oder zu Kostenlos; vorher erinnern */
export function shopPlansTick() {
  const t = now();
  expireOrders(t);
  for (const x of all('SELECT x.*, s.owner_id AS user_id FROM shop_subscriptions x JOIN shops s ON s.id = x.shop_id WHERE x.ends_at <= ?', t)) {
    const ahead = prepaid(x.shop_id, x.ends_at);
    if (ahead && ahead.period_end > t) { // schon überwiesen: ohne neue Zahlung weiter
      tx(() => setPlan(x.shop_id, ahead.plan as PlanId, ahead.interval as Interval, ahead.period_start, ahead.period_end));
      tell(x.user_id, `Dein Laden läuft jetzt mit ${PLANS[ahead.plan as PlanId].name}`, `Der Zeitraum geht bis zum ${day(ahead.period_end)}.`); continue;
    }
    if (x.interval !== 'grant' && byTransfer(x.shop_id)) { endPlan(x.shop_id, x.user_id, 'Der bezahlte Zeitraum ist zu Ende.'); continue; }
    const plan = (x.next_plan ?? x.plan) as PlanId, grant = x.interval === 'grant';
    if (x.cancelled_at || (grant && !x.next_plan)) { endPlan(x.shop_id, x.user_id, grant ? 'Dein Testzeitraum ist zu Ende.' : 'Dein Abo ist zu Ende.'); continue; }
    const interval = (x.next_interval ?? x.interval) as Interval, price = prices()?.[plan as 'plus' | 'business'][interval];
    // Stand der Server länger still, beginnt der neue Zeitraum jetzt: Ausgefallene Zeit wird nicht berechnet
    const from = t - x.ends_at > DAY ? t : x.ends_at as number, anchor = x.next_plan || from === t ? from : x.started_at as number, to = addPeriod(from, interval, anchor);
    try {
      if (!price || !bookable()) throw new Error('nicht buchbar');
      tx(() => { charge(x.shop_id, x.user_id, plan, interval, price, 0, from, to); setPlan(x.shop_id, plan, interval, anchor, to); });
    } catch { endPlan(x.shop_id, x.user_id, 'Die Verlängerung hat nicht geklappt.'); continue; }
    if (x.next_plan) tell(x.user_id, `Dein Laden läuft jetzt mit ${PLANS[plan].name}`, `Der Zeitraum geht bis zum ${day(to)}.`);
  }
  // Per Überweisung verlängert sich nichts von selbst: 7 Tage (Monat) bzw. 30 Tage (Jahr) vorher erinnern
  for (const x of all(`SELECT x.*, s.owner_id AS user_id FROM shop_subscriptions x JOIN shops s ON s.id = x.shop_id WHERE x.reminded_at IS NULL AND x.next_plan IS NULL AND x.interval != 'grant' AND x.ends_at <= ?`, t + 30 * DAY)) {
    if (!byTransfer(x.shop_id) || (x.interval === 'month' && x.ends_at > t + 7 * DAY)) continue;
    run('UPDATE shop_subscriptions SET reminded_at = ? WHERE shop_id = ?', t, x.shop_id);
    tell(x.user_id, `Dein ${PLANS[x.plan as PlanId].name} läuft am ${day(x.ends_at)} aus`, viaTransfer() ? 'Es verlängert sich nicht von selbst. Wenn du weitermachen möchtest, bestelle in der App die nächste Zeit. Sonst geht es mit Kostenlos weiter.' : 'Es verlängert sich nicht von selbst. Danach geht es mit Kostenlos weiter.');
  }
  for (const x of all(`SELECT x.*, s.owner_id AS user_id FROM shop_subscriptions x JOIN shops s ON s.id = x.shop_id WHERE x.reminded_at IS NULL AND x.cancelled_at IS NULL AND x.next_plan IS NULL
      AND ((x.interval = 'grant' AND x.ends_at <= ?) OR (x.interval = 'year' AND x.ends_at <= ?))`, t + 7 * DAY, t + 30 * DAY)) {
    run('UPDATE shop_subscriptions SET reminded_at = ? WHERE shop_id = ?', t, x.shop_id);
    if (x.interval === 'grant') tell(x.user_id, `Dein Testzeitraum endet am ${day(x.ends_at)}`, 'Danach geht es mit Kostenlos weiter. Es entstehen keine Kosten.');
    else tell(x.user_id, `Dein Jahres-Abo verlängert sich am ${day(x.ends_at)}`, 'Wenn du das nicht möchtest, kannst du bis dahin kündigen.');
  }
}
