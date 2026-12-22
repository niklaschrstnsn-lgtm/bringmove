/* Mollie, Schritt 5–6: Weiterleitung nach dem Übergabe-PIN und Erstattungen nach der Lieferung (Eigentümer 22.12.2026).
 *
 * Weiterleitung (Delayed Routing):
 *  - Nach dem PIN entsteht je Zahlung genau eine Weiterleitung an das Mollie-Konto des Vertragspartners (Kurier oder Firmenkonto,
 *    nie ein Teamfahrer): Lieferpreis − Provision (orders.driver_earning_cents), abzüglich bestätigter Rückforderungen dieser Fahrt.
 *  - Sie wartet, solange zur Fahrt ein Support-Fall oder eine Rückforderung offen ist oder eine Erstattung noch läuft – so wird nie
 *    zu viel weitergeleitet. Das zählt nicht als Fehlversuch.
 *  - Fehler: 404 (Mollie kennt die Zahlung/das Konto für Weiterleitungen noch nicht), 429, 5xx und Netzfehler → erneut mit
 *    wachsendem Abstand (BACKOFF_MIN). Andere Fehler → „Fehlgeschlagen“, das Team versucht in der Konsole erneut.
 *  - Mollie erlaubt Weiterleitungen bis 90 Tage nach der Zahlung; ab Tag 60 warnt die Konsole (Warteschlange, Cockpit).
 *  - Idempotency-Key enthält den Betrag: gleicher Versuch → Mollie bucht nicht doppelt, geänderter Betrag → neuer Schlüssel.
 *
 * Erstattungen nach der Lieferung (refunds.ts bucht, hier wird bei Mollie ausgeführt):
 *  - Grundsatz: BringMove trägt die Erstattung (vom eigenen Mollie-Guthaben, ohne Rückholung beim Kurier).
 *  - Ausnahme: Verantwortung „Kurier“ und sein Anteil ist schon weitergeleitet → die Erstattung wartet auf die endgültige
 *    Entscheidung im Streitfall. Bestätigt → Erstattung mit Rückholung (reverseRouting bei voller Erstattung, sonst routingReversals).
 *    Erlassen oder anders eingeordnet → Erstattung ohne Rückholung. Das Team kann jederzeit „jetzt erstatten“: dann trägt BringMove
 *    den Betrag, eine spätere Rückforderung läuft nur noch über Überweisung.
 *  - Ist der Anteil noch nicht weitergeleitet, wird sofort erstattet; eine bestätigte Rückforderung verringert dann die Weiterleitung.
 * Storno vor der Abholung: volle Erstattung vom BringMove-Guthaben (checkout.ts, processMollieRefunds) – es gibt dann noch keine Weiterleitung. */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, type Row } from './db.ts';
import { config } from './config.ts';
import { fail, money } from './domain.ts';
import { notify } from './messaging.ts';
import { molliePayments, MollieError } from './mollie.ts';
import { earningForBalance } from './refunds.ts';
import { requireStaff, audit, type Staff } from './staff.ts';
import { processMollieRefunds } from './checkout.ts';
import { openTipRoutes, retryTipRoute } from './tips.ts';

const DAY = 86_400_000;
export const ROUTE_DEADLINE_DAYS = 90;
export const ROUTE_WARN_DAYS = 60;
/** Abstände zwischen den Versuchen in Minuten; danach alle 12 Stunden */
const BACKOFF_MIN = [1, 5, 30, 120, 360];
export const backoff = (attempts: number) => (BACKOFF_MIN[attempts - 1] ?? 720) * 60_000;
const mollieActive = () => config.paymentProvider === 'mollie';
export const errText = (e: unknown) => String(e instanceof MollieError ? `${e.status ? e.status + ' ' : ''}${e.message}` : (e as Error).message).slice(0, 300);
/** 404 heißt bei Weiterleitungen meist „noch nicht so weit“ (Zahlung oder Konto bei Mollie noch nicht bereit) – also erneut versuchen */
export const retryable = (e: unknown, route = false) => e instanceof MollieError ? e.retryable || (route && e.status === 404) : true;

const molliePayment = (orderId: string) => one(`SELECT * FROM payments WHERE order_id = ? AND provider = 'mollie' ORDER BY created_at DESC, rowid DESC LIMIT 1`, orderId);
const courierRoute = (orderId: string) => one(`SELECT * FROM payment_routes WHERE order_id = ? AND kind = 'courier' ORDER BY created_at DESC LIMIT 1`, orderId);
/** Noch beim Kurier liegender, weitergeleiteter Betrag dieser Fahrt (für Rückholungen) */
export function routedRemaining(orderId: string) {
  const r = courierRoute(orderId);
  return r && r.status !== 'pending' && r.status !== 'failed' ? Math.max(0, r.amount_cents - r.reversed_cents) : 0;
}
const deadlineOf = (pay: Row) => pay.created_at + ROUTE_DEADLINE_DAYS * DAY; // created_at = Zeitpunkt „paid“ (recordMolliePaid)
const warnOf = (pay: Row) => pay.created_at + ROUTE_WARN_DAYS * DAY;

/** Für den Verdienst in der App: Stand der Weiterleitung dieser Fahrt (null = ohne Mollie) */
export function routeStateFor(orderId: string): 'routed' | 'waiting' | 'failed' | 'reversed' | null {
  const r = courierRoute(orderId);
  if (!r) return null;
  return r.status === 'created' ? (r.reversed_cents > 0 ? 'reversed' : 'routed') : r.status === 'reversed' ? 'reversed' : r.status === 'failed' ? 'failed' : 'waiting';
}

/* ---------- Weiterleitung ---------- */

/** Nach dem Übergabe-PIN (orders.ts confirmDelivery): Weiterleitung vormerken. Höchstens eine je Zahlung (UNIQUE idempotency_key). */
export function queueCourierRoute(orderId: string) {
  if (!mollieActive()) return null;
  const pay = molliePayment(orderId);
  if (!pay || pay.status !== 'captured') return null;
  const o = one('SELECT id, driver_id, driver_earning_cents FROM orders WHERE id = ?', orderId);
  if (!o?.driver_id) return null;
  run(`INSERT OR IGNORE INTO payment_routes (id, payment_id, order_id, kind, user_id, amount_cents, status, idempotency_key, attempts, next_try_at, test, created_at, updated_at)
    VALUES (?,?,?, 'courier', ?, ?, 'pending', ?, 0, ?, ?, ?, ?)`, id('rt'), pay.id, orderId, o.driver_id, Math.max(0, o.driver_earning_cents ?? 0), `rt:${pay.id}:courier`, now(), pay.test, now(), now());
  return courierRoute(orderId);
}

/** Betrag, der jetzt weitergeleitet würde: Verdienst nach bestätigten Rückforderungen, höchstens der Zahlbetrag.
 *  Erstattungen, die BringMove trägt, verringern den Anteil des Kuriers bewusst nicht. Lehnt Mollie das ab, steht die
 *  Weiterleitung als „Fehlgeschlagen“ in der Konsole (offene Frage an Mollie, HUMAN_TASKS H-01). */
function routeAmount(o: Row, pay: Row) {
  const { net } = earningForBalance(o);
  return Math.max(0, Math.min(net, pay.amount_cents));
}

/** Warum die Weiterleitung gerade wartet (kein Fehler, zählt nicht als Versuch) – oder null */
function routeHold(rt: Row): string | null {
  if (one('SELECT 1 FROM cases WHERE order_id = ? AND step < 4', rt.order_id)) return 'Wartet: Support-Fall zu dieser Fahrt ist offen';
  if (one(`SELECT 1 FROM driver_claims WHERE order_id = ? AND status IN ('review','disputed')`, rt.order_id)) return 'Wartet: Rückforderung in Prüfung';
  if (one(`SELECT 1 FROM order_refunds WHERE order_id = ? AND mollie_state IN ('waiting_decision','pending','failed')`, rt.order_id)) return 'Wartet: Erstattung zu dieser Fahrt läuft noch';
  const acc = one('SELECT organization_id, onboarding_status, can_receive FROM mollie_accounts WHERE user_id = ?', rt.user_id);
  if (!acc?.organization_id || acc.onboarding_status !== 'completed' || !acc.can_receive) return 'Wartet: Mollie-Konto des Kuriers ist nicht bereit';
  return null;
}

let routing = false;
/** Offene Weiterleitungen senden (Job mollie.routes, nach dem PIN und über „Erneut versuchen“). onlyId = nur diese eine. */
export async function processRoutes(onlyId?: string) {
  if (!mollieActive() || routing) return { sent: 0, waiting: 0, errors: 0 };
  routing = true;
  let sent = 0, waiting = 0, errors = 0;
  try {
    const rows = onlyId ? all(`SELECT * FROM payment_routes WHERE id = ? AND status = 'pending'`, onlyId)
      : all(`SELECT * FROM payment_routes WHERE status = 'pending' AND (next_try_at IS NULL OR next_try_at <= ?) ORDER BY created_at LIMIT 50`, now());
    for (const rt of rows) {
      const pay = one('SELECT * FROM payments WHERE id = ?', rt.payment_id)!;
      const o = one('SELECT * FROM orders WHERE id = ?', rt.order_id)!;
      if (now() > deadlineOf(pay)) {
        run(`UPDATE payment_routes SET status = 'failed', last_error = ?, next_try_at = NULL, updated_at = ? WHERE id = ?`, 'Frist von 90 Tagen für die Weiterleitung abgelaufen – bitte mit Mollie und dem Kurier klären', now(), rt.id);
        errors++; continue;
      }
      if (pay.status !== 'captured' && pay.status !== 'refunded') { // Zahlung nicht (mehr) freigegeben
        run(`UPDATE payment_routes SET hold_reason = ?, next_try_at = ?, updated_at = ? WHERE id = ?`, 'Wartet: Zahlung ist nicht freigegeben', now() + 30 * 60_000, now(), rt.id);
        waiting++; continue;
      }
      const hold = routeHold(rt);
      if (hold) { run('UPDATE payment_routes SET hold_reason = ?, next_try_at = ?, updated_at = ? WHERE id = ?', hold, now() + 15 * 60_000, now(), rt.id); waiting++; continue; }
      const amount = routeAmount(o, pay);
      if (amount <= 0) { // nichts weiterzuleiten (z. B. ganz erstattet und vom Kurier getragen)
        run(`UPDATE payment_routes SET status = 'created', amount_cents = 0, hold_reason = NULL, last_error = NULL, next_try_at = NULL, routed_at = ?, updated_at = ? WHERE id = ?`, now(), now(), rt.id);
        continue;
      }
      const acc = one('SELECT organization_id FROM mollie_accounts WHERE user_id = ?', rt.user_id)!;
      try {
        const r = await molliePayments.route(pay.provider_ref, { amountCents: amount, organizationId: acc.organization_id, description: `BringMove: Anteil Kurier – ${String(o.title).slice(0, 80)}` }, `${rt.idempotency_key}:${amount}`);
        const upd = run(`UPDATE payment_routes SET status = 'created', provider_ref = ?, amount_cents = ?, destination_org = ?, attempts = attempts + 1, hold_reason = NULL, last_error = NULL,
          next_try_at = NULL, routed_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'`, r.id, amount, acc.organization_id, now(), now(), rt.id);
        if (upd.changes) {
          run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', o.id, `Anteil des Kuriers (${money(amount)}) an sein Mollie-Konto weitergeleitet`, now());
          notify(rt.user_id, { orderId: o.id, type: 'payout_routed', title: 'Dein Anteil ist bei Mollie', link: { screen: 'driver/earnings' },
            body: `Für „${o.title}“ wurden ${money(amount)} an dein Mollie-Konto weitergeleitet. Wann das Geld auf deinem Bankkonto ist, hängt von deinem Auszahlungsplan bei Mollie ab.` });
          sent++;
        }
      } catch (e) {
        errors++;
        const again = retryable(e, true), attempts = (rt.attempts ?? 0) + 1;
        run(`UPDATE payment_routes SET status = ?, attempts = ?, last_error = ?, hold_reason = NULL, next_try_at = ?, updated_at = ? WHERE id = ?`,
          again ? 'pending' : 'failed', attempts, errText(e), again ? now() + backoff(attempts) : null, now(), rt.id);
      }
    }
  } finally { routing = false; }
  return { sent, waiting, errors };
}

/* ---------- Erstattungen nach der Lieferung ---------- */

/** Von refunds.ts direkt nach dem Buchen einer Erstattung (gleiche Transaktion): wie wird sie bei Mollie ausgeführt? */
export function planMollieRefund(refundId: string) {
  const r = one('SELECT * FROM order_refunds WHERE id = ?', refundId)!;
  const c = one(`SELECT * FROM driver_claims WHERE refund_id = ? AND status IN ('review','disputed')`, refundId);
  // Rückholung kommt nur infrage, wenn der Anteil schon beim Kurier ist und eine Rückforderung offen ist
  const wait = r.liability === 'driver' && !!c && c.amount_cents - c.withheld_cents > 0 && routedRemaining(r.order_id) > 0;
  run('UPDATE order_refunds SET mollie_state = ?, next_try_at = ?, updated_at = ? WHERE id = ?', wait ? 'waiting_decision' : 'pending', wait ? null : now(), now(), refundId);
  return wait;
}
/** Entscheidung gefallen (oder Team erstattet vorab): wartende Erstattung freigeben, reverse = beim Kurier zurückzuholen */
export function releaseWaitingRefund(refundId: string, reverseCents: number) {
  return run(`UPDATE order_refunds SET mollie_state = 'pending', reverse_cents = ?, next_try_at = ?, updated_at = ? WHERE id = ? AND mollie_state = 'waiting_decision'`,
    Math.max(0, reverseCents), now(), now(), refundId).changes > 0;
}
/** Wurde zu dieser Erstattung schon Geld beim Kurier zurückgeholt? Dann kann das Team die Rückforderung nicht mehr einfach erlassen. */
export const reversalDone = (refundId: string) => !!one(`SELECT 1 FROM order_refunds WHERE id = ? AND reverse_cents > 0 AND mollie_state IN ('pending','sent','failed')`, refundId);
export const refundWaiting = (refundId: string) => !!one(`SELECT 1 FROM order_refunds WHERE id = ? AND mollie_state = 'waiting_decision'`, refundId);

let refunding = false;
export async function processOrderRefunds(onlyId?: string) {
  if (!mollieActive() || refunding) return { sent: 0, errors: 0 };
  refunding = true;
  let sent = 0, errors = 0;
  try {
    const rows = onlyId ? all(`SELECT * FROM order_refunds WHERE id = ? AND mollie_state = 'pending'`, onlyId)
      : all(`SELECT * FROM order_refunds WHERE mollie_state = 'pending' AND (next_try_at IS NULL OR next_try_at <= ?) ORDER BY created_at LIMIT 50`, now());
    for (const r of rows) {
      const pay = one('SELECT * FROM payments WHERE id = ?', r.payment_id)!;
      const o = one('SELECT id, title, customer_id FROM orders WHERE id = ?', r.order_id)!;
      const rt = courierRoute(r.order_id);
      const reverse = Math.min(r.reverse_cents ?? 0, routedRemaining(r.order_id));
      // Volle Erstattung der ganzen Zahlung mit voller Rückholung → reverseRouting, sonst Teil-Rückholung
      const earlier = one(`SELECT COALESCE(SUM(amount_cents), 0) s FROM order_refunds WHERE payment_id = ? AND id != ? AND mollie_state = 'sent'`, pay.id, r.id)!.s as number;
      const fullRefund = earlier === 0 && r.amount_cents === pay.amount_cents;
      const fullReverse = !!rt && reverse > 0 && reverse === rt.amount_cents && rt.reversed_cents === 0;
      try {
        const rf = await molliePayments.refund(pay.provider_ref, {
          amountCents: r.amount_cents, description: `BringMove: Erstattung – ${String(o.title).slice(0, 80)}`,
          reverseRouting: reverse > 0 && fullRefund && fullReverse,
          reversal: reverse > 0 && !(fullRefund && fullReverse) ? { amountCents: reverse, organizationId: rt!.destination_org } : undefined,
        }, `rf:or:${r.id}`);
        const upd = run(`UPDATE order_refunds SET mollie_state = 'sent', provider_ref = ?, provider_status = ?, reverse_routing = ?, reverse_cents = ?, attempts = attempts + 1, last_error = NULL,
          next_try_at = NULL, sent_at = ?, updated_at = ? WHERE id = ? AND mollie_state = 'pending'`, rf.id, rf.status, reverse > 0 ? 1 : 0, reverse, now(), now(), r.id);
        if (upd.changes) {
          if (reverse > 0 && rt) run(`UPDATE payment_routes SET reversed_cents = reversed_cents + ?, status = CASE WHEN reversed_cents + ? >= amount_cents THEN 'reversed' ELSE status END, updated_at = ? WHERE id = ?`, reverse, reverse, now(), rt.id);
          run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', o.id,
            `Erstattung über Mollie ausgeführt: ${money(r.amount_cents)}${reverse > 0 ? ` (davon ${money(reverse)} beim Kurier zurückgeholt)` : ' (trägt BringMove)'}`, now());
          if (r.advanced_at || reverse > 0 || r.liability === 'driver') // nur, wenn der Kunde vorher auf die Entscheidung warten musste
            notify(o.customer_id, { orderId: o.id, type: 'refund', title: 'Erstattung ist unterwegs', important: true, body: `Für „${o.title}“ geht die Erstattung über ${money(r.amount_cents)} jetzt an dich zurück.` });
          sent++;
        }
      } catch (e) {
        errors++;
        const again = retryable(e), attempts = (r.attempts ?? 0) + 1;
        run(`UPDATE order_refunds SET mollie_state = ?, attempts = ?, last_error = ?, next_try_at = ?, updated_at = ? WHERE id = ?`,
          again ? 'pending' : 'failed', attempts, errText(e), again ? now() + backoff(attempts) : null, now(), r.id);
      }
    }
  } finally { refunding = false; }
  return { sent, errors };
}

/* ---------- Warteschlange für das Team ---------- */

const ROUTE_LABEL: Record<string, string> = { pending: 'Wartet / wird versucht', failed: 'Fehlgeschlagen', created: 'Weitergeleitet', reversed: 'Zurückgeholt' };
const REFUND_LABEL: Record<string, string> = { waiting_decision: 'Wartet auf Entscheidung (Verantwortung Kurier)', pending: 'Wird gesendet', failed: 'Fehlgeschlagen', sent: 'Ausgeführt' };
const person = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? `${u.first_name} ${u.last_name}`.trim() : uid; };
const company = (uid: string) => one('SELECT name FROM companies WHERE user_id = ?', uid)?.name as string | undefined;

function routeOut(rt: Row) {
  const pay = one('SELECT * FROM payments WHERE id = ?', rt.payment_id)!, o = one('SELECT * FROM orders WHERE id = ?', rt.order_id)!;
  const t = now(), deadline = deadlineOf(pay);
  return { id: rt.id, kind: 'courier', orderId: rt.order_id, title: o.title, courier: company(rt.user_id) ?? person(rt.user_id), userId: rt.user_id,
    amount: (rt.status === 'pending' || rt.status === 'failed' ? routeAmount(o, pay) : rt.amount_cents) / 100,
    status: rt.status, statusLabel: ROUTE_LABEL[rt.status], attempts: rt.attempts, lastError: rt.last_error, holdReason: rt.hold_reason, nextTryAt: rt.next_try_at,
    paidAt: pay.created_at, deadlineAt: deadline, daysLeft: Math.max(0, Math.ceil((deadline - t) / DAY)), warn: t >= warnOf(pay), test: !!rt.test };
}
function orderRefundOut(r: Row) {
  const o = one('SELECT title FROM orders WHERE id = ?', r.order_id)!;
  const c = one('SELECT status FROM driver_claims WHERE refund_id = ?', r.id);
  return { kind: 'nach_lieferung', kindLabel: 'Erstattung nach der Lieferung', id: r.id, orderId: r.order_id, title: o.title, amount: r.amount_cents / 100,
    state: r.mollie_state, stateLabel: REFUND_LABEL[r.mollie_state], reverse: (r.reverse_cents ?? 0) / 100, liability: r.liability, claimStatus: c?.status ?? null,
    attempts: r.attempts, lastError: r.last_error, nextTryAt: r.next_try_at, createdAt: r.created_at, canAdvance: r.mollie_state === 'waiting_decision' };
}
export function mollieQueue() {
  const routes = [...all(`SELECT * FROM payment_routes WHERE status IN ('pending','failed') ORDER BY created_at`).map(routeOut),
    ...openTipRoutes().map(t => ({ ...t, courier: company(t.userId) ?? person(t.userId), statusLabel: ROUTE_LABEL[t.status] }))];
  const refunds = [
    ...all(`SELECT * FROM order_refunds WHERE mollie_state IN ('waiting_decision','pending','failed') ORDER BY created_at`).map(orderRefundOut),
    ...all(`SELECT p.*, o.title FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.provider = 'mollie' AND p.status = 'released' AND p.mollie_status = 'refund_pending' ORDER BY p.updated_at`)
      .map(p => ({ kind: 'storno', kindLabel: 'Storno vor der Abholung (volle Erstattung)', id: p.id, orderId: p.order_id, title: p.title, amount: p.amount_cents / 100, state: p.mollie_error ? 'failed' : 'pending',
        stateLabel: p.mollie_error ? 'Fehlgeschlagen – wird jede Minute erneut versucht' : 'Wird gesendet', reverse: 0, liability: 'platform', claimStatus: null, attempts: null, lastError: p.mollie_error, nextTryAt: null, createdAt: p.updated_at, canAdvance: false })),
    ...all(`SELECT c.*, o.title FROM checkouts c JOIN orders o ON o.id = c.order_id WHERE c.status = 'refund_pending' ORDER BY c.updated_at`)
      .map(c => ({ kind: 'buchung', kindLabel: 'Bezahlt, aber Buchung nicht möglich (volle Erstattung)', id: c.id, orderId: c.order_id, title: c.title, amount: c.amount_cents / 100, state: c.last_error ? 'failed' : 'pending',
        stateLabel: c.last_error ? 'Fehlgeschlagen – wird jede Minute erneut versucht' : 'Wird gesendet', reverse: 0, liability: 'platform', claimStatus: null, attempts: null, lastError: c.last_error, nextTryAt: null, createdAt: c.updated_at, canAdvance: false })),
  ];
  const recent = all(`SELECT * FROM payment_routes WHERE status IN ('created','reversed') ORDER BY COALESCE(routed_at, updated_at) DESC LIMIT 20`).map(routeOut);
  return { active: mollieActive(), routes, refunds, recent, warnDays: ROUTE_WARN_DAYS, deadlineDays: ROUTE_DEADLINE_DAYS,
    counts: { routesFailed: routes.filter(r => r.status === 'failed').length, routesWarn: routes.filter(r => r.warn).length, refundsFailed: refunds.filter(r => r.state === 'failed').length, refundsWaiting: refunds.filter(r => r.state === 'waiting_decision').length } };
}
/** Für das Cockpit („Wartet auf dich“) */
export function mollieTodo() {
  const q = mollieQueue();
  return { routesFailed: q.counts.routesFailed, routesWarn: q.counts.routesWarn, refundsFailed: q.counts.refundsFailed, refundsWaiting: q.counts.refundsWaiting };
}

function text(b: Record<string, any>, k: string, min: number, msg: string) {
  const v = String(b[k] ?? '').trim();
  if (v.length < min || v.length > 300) fail(400, 'validation', msg);
  return v;
}
export async function retryRoute(staff: Staff | null, routeId: string) {
  const rt = one('SELECT * FROM payment_routes WHERE id = ?', routeId) ?? fail(404, 'not_found', 'Weiterleitung nicht gefunden.');
  if (!['pending', 'failed'].includes(rt!.status)) fail(409, 'state', 'Diese Weiterleitung ist bereits erledigt.');
  const pay = one('SELECT * FROM payments WHERE id = ?', rt!.payment_id)!;
  if (now() > deadlineOf(pay)) fail(409, 'deadline', 'Die Frist von 90 Tagen ist abgelaufen. Bitte mit Mollie und dem Kurier klären.');
  run(`UPDATE payment_routes SET status = 'pending', next_try_at = ?, updated_at = ? WHERE id = ?`, now(), now(), routeId);
  audit(staff, 'Weiterleitung erneut versucht', rt!.order_id, `Weiterleitung ${routeId}`);
  await processRoutes(routeId);
  return routeOut(one('SELECT * FROM payment_routes WHERE id = ?', routeId)!);
}
export async function retryRefund(staff: Staff | null, kind: string, refundId: string) {
  if (kind === 'nach_lieferung') {
    const r = one('SELECT * FROM order_refunds WHERE id = ?', refundId) ?? fail(404, 'not_found', 'Erstattung nicht gefunden.');
    if (!['pending', 'failed'].includes(r!.mollie_state)) fail(409, 'state', r!.mollie_state === 'waiting_decision' ? 'Diese Erstattung wartet auf die Entscheidung im Streitfall. Du kannst sie vorab erstatten.' : 'Diese Erstattung ist bereits ausgeführt.');
    run(`UPDATE order_refunds SET mollie_state = 'pending', next_try_at = ?, updated_at = ? WHERE id = ?`, now(), now(), refundId);
    audit(staff, 'Erstattung erneut versucht', r!.order_id, `Erstattung ${refundId}`);
    await processOrderRefunds(refundId);
    return orderRefundOut(one('SELECT * FROM order_refunds WHERE id = ?', refundId)!);
  }
  if (kind !== 'storno' && kind !== 'buchung') fail(400, 'kind', 'Unbekannte Art der Erstattung.');
  audit(staff, 'Erstattung erneut versucht', refundId, kind);
  await processMollieRefunds();
  return { ok: true };
}
/** Team erstattet sofort, statt auf die Entscheidung zu warten: BringMove trägt den Betrag, keine Rückholung bei Mollie */
export async function advanceRefund(staff: Staff | null, refundId: string, b: Record<string, any>) {
  const note = text(b, 'note', 5, 'Bitte begründe, warum vorab erstattet wird (mind. 5 Zeichen).');
  const r = one('SELECT * FROM order_refunds WHERE id = ?', refundId) ?? fail(404, 'not_found', 'Erstattung nicht gefunden.');
  if (!releaseWaitingRefund(refundId, 0)) fail(409, 'state', 'Diese Erstattung wartet nicht (mehr) auf eine Entscheidung.');
  run('UPDATE order_refunds SET advanced_at = ?, advanced_by = ? WHERE id = ?', now(), staff?.label ?? 'System', refundId);
  run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', r!.order_id, `Erstattung vorab ausgeführt – BringMove trägt den Betrag (${note})`, now());
  audit(staff, 'Erstattung vorab (BringMove trägt)', r!.order_id, `${money(r!.amount_cents)} · ${note}`);
  await processOrderRefunds(refundId);
  return orderRefundOut(one('SELECT * FROM order_refunds WHERE id = ?', refundId)!);
}

export function registerMollieRouteRoutes(app: FastifyInstance) {
  const P = (req: any) => (req.params ?? {}) as Record<string, string>;
  app.get('/api/staff/mollie/queue', async req => { requireStaff(req, 'payouts.manage'); return mollieQueue(); });
  app.post('/api/staff/mollie/routes/:id/retry', async req => retryRoute(requireStaff(req, 'payouts.manage'), P(req).id));
  /** Trinkgeld-Weiterleitung (100 % an den Kurier) erneut versuchen */
  app.post('/api/staff/mollie/tips/:id/retry', async req => {
    const staff = requireStaff(req, 'payouts.manage');
    const t = await retryTipRoute(P(req).id);
    audit(staff, 'Trinkgeld-Weiterleitung erneut versucht', t.order_id, `Trinkgeld ${t.id}`);
    return { id: t.id, status: t.route_status, lastError: t.route_error };
  });
  app.post('/api/staff/mollie/refunds/:kind/:id/retry', async req => retryRefund(requireStaff(req, 'payouts.manage'), P(req).kind, P(req).id));
  app.post('/api/staff/mollie/refunds/:id/advance', async req => advanceRefund(requireStaff(req, 'payouts.manage'), P(req).id, (req.body ?? {}) as Record<string, any>));
}
