/* Trinkgeld nach der Lieferung (Eigentümer 21.12.2026): freiwillig, einmal je Auftrag, 1–50 €,
 * geht zu 100 % an den Kurier – keine Provision, keine Servicegebühr.
 *
 * Testanbieter: sofort festgehalten und angezeigt (kein Geld), nicht über die Auszahlung verrechnet.
 * Mollie (Schritt 7, Eigentümer 22.12.2026):
 *  - Eigene kleine Zahlung über die Bezahlseite von Mollie. Gültig ist das Trinkgeld erst, wenn Mollie „paid“ meldet und der
 *    bei Mollie abgefragte Betrag stimmt (Webhook oder Abgleich beim Zurückkehren). Abgebrochen/abgelaufen → nichts gezahlt.
 *  - Danach wird der VOLLE Betrag an das Mollie-Konto des Vertragspartners weitergeleitet (Kurier bzw. Firmenkonto, nie ein
 *    Teamfahrer). Die Transaktionsgebühr von Mollie belastet das Guthaben von BringMove (Zahlung läuft über BringMove) –
 *    so bleibt es bei 100 % für den Kurier. Keine Provision, nie gekürzt, nie mit Rückforderungen verrechnet.
 *  - Weiterleitung mit Wiederholung wie beim Kurier-Anteil (mollieroutes.ts): 404/vorübergehende Fehler → später erneut,
 *    Frist 90 Tage ab Zahlung, Warnung ab Tag 60, „Erneut versuchen“ in der Konsole.
 *  - Test- und Live-Trennung: `test` kommt aus dem Mollie-Schlüssel (test_… = Testzahlung) und steht an jedem Trinkgeld. */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail, num, money } from './domain.ts';
import { config } from './config.ts';
import { requireAuth } from './auth.ts';
import { notify } from './messaging.ts';
import { provider } from './payments.ts';
import { throttle } from './ratelimit.ts';
import { rideDriverId } from './team.ts';
import { refreshProvider } from './psttg.ts';
import { molliePayments, mollieMode, cents, MollieError, type MolliePayment } from './mollie.ts';
import { backoff, retryable, errText, ROUTE_DEADLINE_DAYS, ROUTE_WARN_DAYS } from './mollieroutes.ts';

export const TIP_MAX_EUR = 50;
const DAY = 86_400_000;
const TIP_HOLD_MS = 30 * 60_000; // so lange gilt eine offene Trinkgeld-Zahlung als laufend
const mollieActive = () => config.paymentProvider === 'mollie';
export type TipRouteState = 'routed' | 'waiting' | 'failed' | null;
const routeState = (t: Row): TipRouteState => !t.route_status ? null : t.route_status === 'created' ? 'routed' : t.route_status === 'failed' ? 'failed' : 'waiting';

/** Gezahltes Trinkgeld eines Auftrags (nur `paid` zählt) */
export function tipOf(orderId: string): { amount: number; at: number; test: boolean; route: TipRouteState } | null {
  const t = one(`SELECT * FROM order_tips WHERE order_id = ? AND status = 'paid'`, orderId);
  return t ? { amount: t.amount_cents / 100, at: t.paid_at ?? t.created_at, test: !!t.test, route: routeState(t) } : null;
}
/** Für den Kunden: laufende Trinkgeld-Zahlung bei Mollie (zum Fortsetzen) oder der Stand nach dem Zurückkehren */
export function tipPendingOf(orderId: string) {
  const t = one(`SELECT * FROM order_tips WHERE order_id = ? AND status != 'paid'`, orderId);
  return t ? { amount: t.amount_cents / 100, status: t.status as string, url: t.status === 'open' ? t.checkout_url : null } : null;
}

function validate(userId: string, orderId: string, b: Record<string, any>) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || o.customer_id !== userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o!.status !== 'delivered') fail(409, 'state', 'Trinkgeld geht erst nach der Übergabe.');
  if (one(`SELECT 1 FROM order_tips WHERE order_id = ? AND status = 'paid'`, orderId)) fail(409, 'tip_exists', 'Für diesen Auftrag hast du schon Trinkgeld gegeben.');
  const cents_ = Math.round(num(b, 'amount', 1, TIP_MAX_EUR) * 2) * 50; // auf 0,50 € gerundet
  return { o: o!, cents: cents_ };
}

/** Kurier (der gefahren ist) und – bei Unternehmen – das Firmenkonto informieren */
function tell(o: Row, cents_: number, test: boolean) {
  const rider = rideDriverId(o) ?? o.driver_id;
  const viaCompany = rider !== o.driver_id;
  const testNote = test ? ' (Testzahlung, kein echtes Geld)' : '';
  notify(rider, { orderId: o.id, type: 'tip', title: `${money(cents_)} Trinkgeld für dich`, link: { screen: 'driver/earnings' },
    body: viaCompany ? `Für „${o.title}“${testNote}. Es geht vollständig an dein Unternehmen, das es an dich weitergibt.` : `Für „${o.title}“ – geht vollständig an dich, ohne Abzug${testNote}.` });
  if (viaCompany) notify(o.driver_id, { orderId: o.id, type: 'tip', title: `${money(cents_)} Trinkgeld für eine Fahrt eures Teams`, link: { screen: 'driver/earnings' },
    body: `Für „${o.title}“${testNote}. Trinkgeld gehört vollständig dem Fahrer, der gefahren ist.` });
}

/** Testanbieter: sofort festhalten (kein Geld) */
function giveTestTip(userId: string, orderId: string, b: Record<string, any>) {
  const { o, cents: c } = validate(userId, orderId, b);
  throttle(`tip:${userId}`, 20, 86400_000);
  const p = provider();
  const { ref } = p.authorize(orderId, c); // scheitert der Anbieter (503), wird nichts gespeichert
  p.capture(ref);
  run(`INSERT INTO order_tips (id, order_id, customer_id, driver_id, amount_cents, provider, provider_ref, test, status, paid_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?, 'paid', ?, ?, ?)`,
    id('tip'), orderId, userId, o.driver_id, c, p.name, ref, p.test ? 1 : 0, now(), now(), now());
  run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, `Trinkgeld ${money(c)} (100 % an den Kurier)`, now());
  tell(o, c, p.test);
  return { tip: tipOf(orderId) };
}

/** Mollie: Bezahlseite für das Trinkgeld. Läuft schon eine, wird sie fortgesetzt (oder bei Mollie nachgefragt). */
export async function startTipCheckout(userId: string, orderId: string, b: Record<string, any>) {
  const { o, cents: c } = validate(userId, orderId, b);
  let t = one('SELECT * FROM order_tips WHERE order_id = ?', orderId);
  if (t && t.status === 'open' && t.provider_ref) {
    const state = await syncTipRow(t); // vielleicht schon bezahlt oder abgebrochen
    if (state === 'paid') return { tip: tipOf(orderId) };
    t = one('SELECT * FROM order_tips WHERE order_id = ?', orderId)!;
    if (t.status === 'open') {
      if (t.amount_cents !== c) fail(409, 'tip_open', `Es läuft schon eine Trinkgeld-Zahlung über ${money(t.amount_cents)}. Schließe sie ab oder brich sie bei Mollie ab.`);
      return { checkoutUrl: t.checkout_url as string };
    }
  }
  throttle(`tip:${userId}`, 20, 86400_000);
  const test = mollieMode() !== 'live';
  const tid = t?.id ?? id('tip');
  if (t) run(`UPDATE order_tips SET amount_cents = ?, status = 'open', provider = 'mollie', provider_ref = NULL, checkout_url = NULL, mollie_status = NULL, test = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?`, c, test ? 1 : 0, now(), tid);
  else run(`INSERT INTO order_tips (id, order_id, customer_id, driver_id, amount_cents, provider, test, status, attempts, created_at, updated_at) VALUES (?,?,?,?,?, 'mollie', ?, 'open', 1, ?, ?)`,
    tid, orderId, userId, o.driver_id, c, test ? 1 : 0, now(), now());
  const row = one('SELECT * FROM order_tips WHERE id = ?', tid)!;
  try {
    const p = await molliePayments.create({ amountCents: c, description: `BringMove: Trinkgeld – ${String(o.title).slice(0, 80)}`, redirectUrl: `${config.publicUrl}/app/customer/order/${orderId}?trinkgeld=1`,
      webhookUrl: `${config.publicUrl}/api/mollie/webhook`, metadata: { orderId, tipId: tid, kind: 'tip' } }, `tip:${tid}:${row.attempts}`);
    if (cents(p.amount) !== c || !p._links?.checkout?.href) throw new MollieError(0, 'unexpected', 'Unerwartete Antwort von Mollie.', false);
    run('UPDATE order_tips SET provider_ref = ?, checkout_url = ?, mollie_status = ?, updated_at = ? WHERE id = ?', p.id, p._links.checkout.href, p.status, now(), tid);
    return { checkoutUrl: p._links.checkout.href };
  } catch (e) {
    run(`UPDATE order_tips SET status = 'failed', updated_at = ? WHERE id = ?`, now(), tid);
    if (e instanceof MollieError) fail(502, 'payment_unavailable', 'Die Bezahlung ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.');
    throw e;
  }
}

/** Stand von Mollie übernehmen – immer mit dem bei Mollie abgefragten Objekt, nie mit Daten aus der Anfrage */
export function applyTipStatus(t: Row, p: MolliePayment): string {
  if (p.id !== t.provider_ref) return 'falsche_zahlung';
  run('UPDATE order_tips SET mollie_status = ?, updated_at = ? WHERE id = ?', p.status, now(), t.id);
  if (p.status === 'paid') {
    if (cents(p.amount) !== t.amount_cents) { run('UPDATE order_tips SET route_error = ? WHERE id = ?', `Betrag bei Mollie (${p.amount.value}) passt nicht – nicht verbucht`, t.id); return 'betrag_falsch'; }
    // Nur einmal: der erste Abgleich mit „paid“ verbucht, alle weiteren sehen status = paid
    const upd = run(`UPDATE order_tips SET status = 'paid', paid_at = ?, route_status = 'pending', route_next_try_at = ?, route_error = NULL, updated_at = ? WHERE id = ? AND status IN ('open','canceled','expired','failed')`, now(), now(), now(), t.id);
    if (!upd.changes) return 'schon_bezahlt';
    const o = one('SELECT * FROM orders WHERE id = ?', t.order_id)!;
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', o.id, `Trinkgeld ${money(t.amount_cents)} bezahlt (100 % an den Kurier, Gebühr trägt BringMove)`, now());
    tell(o, t.amount_cents, !!t.test);
    if (o.driver_id) refreshProvider(o.driver_id);
    void processTipRoutes();
    return 'bezahlt';
  }
  if (['canceled', 'expired', 'failed'].includes(p.status)) { run(`UPDATE order_tips SET status = ?, updated_at = ? WHERE id = ? AND status = 'open'`, p.status, now(), t.id); return p.status; }
  return 'offen';
}
async function syncTipRow(t: Row) {
  if (!t.provider_ref) return t.status as string;
  const p = await molliePayments.get(t.provider_ref);
  applyTipStatus(t, p);
  return one('SELECT status FROM order_tips WHERE id = ?', t.id)!.status as string;
}
/** Webhook (checkout.ts): gehört die Mollie-Zahlung zu einem Trinkgeld? */
export async function tipWebhook(rid: string): Promise<{ result: string; status?: string } | null> {
  const t = one('SELECT * FROM order_tips WHERE provider_ref = ?', rid);
  if (!t) return null;
  const p = await molliePayments.get(rid);
  return { result: applyTipStatus(t, p), status: p.status };
}

/* ---------- Weiterleitung an das Mollie-Konto ---------- */
let routing = false;
export async function processTipRoutes(onlyId?: string) {
  if (!mollieActive() || routing) return { sent: 0, errors: 0 };
  routing = true;
  let sent = 0, errors = 0;
  try {
    const rows = onlyId ? all(`SELECT * FROM order_tips WHERE id = ? AND status = 'paid' AND route_status = 'pending'`, onlyId)
      : all(`SELECT * FROM order_tips WHERE status = 'paid' AND route_status = 'pending' AND (route_next_try_at IS NULL OR route_next_try_at <= ?) ORDER BY paid_at LIMIT 50`, now());
    for (const t of rows) {
      if (now() > t.paid_at + ROUTE_DEADLINE_DAYS * DAY) {
        run(`UPDATE order_tips SET route_status = 'failed', route_error = ?, route_next_try_at = NULL WHERE id = ?`, 'Frist von 90 Tagen für die Weiterleitung abgelaufen – bitte mit Mollie und dem Kurier klären', t.id);
        errors++; continue;
      }
      const acc = one('SELECT organization_id, onboarding_status, can_receive FROM mollie_accounts WHERE user_id = ?', t.driver_id);
      if (!acc?.organization_id || acc.onboarding_status !== 'completed' || !acc.can_receive) {
        run('UPDATE order_tips SET route_error = ?, route_next_try_at = ? WHERE id = ?', 'Wartet: Mollie-Konto des Kuriers ist nicht bereit', now() + 15 * 60_000, t.id); continue;
      }
      const o = one('SELECT title FROM orders WHERE id = ?', t.order_id)!;
      try {
        // Voller Betrag: die Mollie-Gebühr geht vom Guthaben von BringMove ab, nicht vom Trinkgeld
        const r = await molliePayments.route(t.provider_ref, { amountCents: t.amount_cents, organizationId: acc.organization_id, description: `BringMove: Trinkgeld – ${String(o.title).slice(0, 80)}` }, `tiprt:${t.id}:${t.amount_cents}`);
        const upd = run(`UPDATE order_tips SET route_status = 'created', route_ref = ?, route_org = ?, route_attempts = route_attempts + 1, route_error = NULL, route_next_try_at = NULL, routed_at = ? WHERE id = ? AND route_status = 'pending'`,
          r.id, acc.organization_id, now(), t.id);
        if (upd.changes) {
          notify(t.driver_id, { orderId: t.order_id, type: 'tip_routed', title: 'Trinkgeld ist bei Mollie', link: { screen: 'driver/earnings' },
            body: `${money(t.amount_cents)} Trinkgeld für „${o.title}“ wurden vollständig an dein Mollie-Konto weitergeleitet. Wann das Geld auf deinem Bankkonto ist, hängt von deinem Auszahlungsplan bei Mollie ab.` });
          sent++;
        }
      } catch (e) {
        errors++;
        const again = retryable(e, true), attempts = (t.route_attempts ?? 0) + 1;
        run(`UPDATE order_tips SET route_status = ?, route_attempts = ?, route_error = ?, route_next_try_at = ? WHERE id = ?`, again ? 'pending' : 'failed', attempts, errText(e), again ? now() + backoff(attempts) : null, t.id);
      }
    }
  } finally { routing = false; }
  return { sent, errors };
}

/** Für die Warteschlange der Konsole (mollieroutes.ts) */
export function openTipRoutes() {
  const t0 = now();
  return all(`SELECT t.*, o.title FROM order_tips t JOIN orders o ON o.id = t.order_id WHERE t.status = 'paid' AND t.route_status IN ('pending','failed') ORDER BY t.paid_at`).map(t => {
    const deadline = t.paid_at + ROUTE_DEADLINE_DAYS * DAY;
    return { id: t.id, kind: 'tip', orderId: t.order_id, title: t.title, userId: t.driver_id, amount: t.amount_cents / 100, status: t.route_status as string,
      attempts: t.route_attempts, lastError: t.route_error?.startsWith('Wartet') ? null : t.route_error, holdReason: t.route_error?.startsWith('Wartet') ? t.route_error : null,
      nextTryAt: t.route_next_try_at, paidAt: t.paid_at, deadlineAt: deadline, daysLeft: Math.max(0, Math.ceil((deadline - t0) / DAY)), warn: t0 >= t.paid_at + ROUTE_WARN_DAYS * DAY, test: !!t.test };
  });
}
export async function retryTipRoute(tipId: string) {
  const t = one(`SELECT * FROM order_tips WHERE id = ? AND status = 'paid'`, tipId) ?? fail(404, 'not_found', 'Trinkgeld nicht gefunden.');
  if (!['pending', 'failed'].includes(t!.route_status)) fail(409, 'state', 'Dieses Trinkgeld ist bereits weitergeleitet.');
  if (now() > t!.paid_at + ROUTE_DEADLINE_DAYS * DAY) fail(409, 'deadline', 'Die Frist von 90 Tagen ist abgelaufen. Bitte mit Mollie und dem Kurier klären.');
  run(`UPDATE order_tips SET route_status = 'pending', route_next_try_at = ? WHERE id = ?`, now(), tipId);
  await processTipRoutes(tipId);
  return one('SELECT * FROM order_tips WHERE id = ?', tipId)!;
}

export function registerTipRoutes(app: FastifyInstance) {
  app.post('/api/orders/:oid/tip', async req => {
    const a = requireAuth(req, 'customer'); const oid = (req.params as any).oid, b = (req.body ?? {}) as Record<string, any>;
    if (mollieActive()) return startTipCheckout(a.userId, oid, b);
    const r = giveTestTip(a.userId, oid, b);
    const o = one('SELECT driver_id FROM orders WHERE id = ?', oid); if (o?.driver_id) refreshProvider(o.driver_id);
    return r;
  });
  /** Rückkehr von der Bezahlseite: Stand bei Mollie abfragen */
  app.post('/api/orders/:oid/tip/sync', async req => {
    const a = requireAuth(req, 'customer'); const oid = (req.params as any).oid;
    const t = one('SELECT * FROM order_tips WHERE order_id = ? AND customer_id = ?', oid, a.userId) ?? fail(404, 'not_found', 'Kein Trinkgeld zu diesem Auftrag.');
    if (mollieActive() && t!.status === 'open') { try { await syncTipRow(t!); } catch { /* Mollie nicht erreichbar → Stand bleibt, App fragt wieder */ } }
    return { tip: tipOf(oid), pending: tipPendingOf(oid) };
  });
}
