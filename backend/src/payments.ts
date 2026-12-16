/* Kundenzahlung – austauschbarer Zahlungsanbieter.
 *
 * Ablauf (für jeden Anbieter gleich):
 *   1. Angebot angenommen  → Zahlung wird VORGEMERKT (autorisiert, noch kein Geld bewegt)
 *   2. Übergabe bestätigt  → Zahlung wird EINGEZOGEN; erst dann zählt der Fahrerverdienst als verfügbar
 *   3. Storno vor Abholung → Vormerkung wird FREIGEGEBEN (Kunde zahlt nichts)
 *   4. Klärung im Support  → bereits eingezogene Zahlung kann ERSTATTET werden (Konsole, ab Administration)
 *
 * Anbieter:
 *   - 'test' (Standard): Testmodus. Es fließt KEIN Geld. Kunde und Konsole sehen überall „Testzahlung“.
 *   - 'stripe': wird angeschlossen, sobald das Konto steht (STRIPE_SECRET_KEY). Bis dahin abgelehnt.
 * Gespeichert wird immer der Kundenbetrag (Fahrerpreis + Servicepauschale) in Cent. */
import { config } from './config.ts';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail } from './domain.ts';

export type PaymentStatus = 'authorized' | 'captured' | 'released' | 'refunded';

type Provider = {
  name: string; test: boolean;
  authorize(orderId: string, amountCents: number): { ref: string };
  capture(ref: string): void;
  release(ref: string): void;
  refund(ref: string, amountCents: number): void;
};

const testProvider: Provider = {
  name: 'test', test: true,
  authorize: () => ({ ref: id('tp') }),
  capture: () => {}, release: () => {}, refund: () => {},
};
const stripeProvider: Provider = {
  name: 'stripe', test: false,
  authorize: () => fail(503, 'payment_unavailable', 'Die Bezahlung ist noch nicht eingerichtet. Bitte versuche es später erneut.'),
  capture: () => fail(503, 'payment_unavailable', 'Zahlungsanbieter nicht eingerichtet.'),
  release: () => fail(503, 'payment_unavailable', 'Zahlungsanbieter nicht eingerichtet.'),
  refund: () => fail(503, 'payment_unavailable', 'Zahlungsanbieter nicht eingerichtet.'),
};
export const provider = (): Provider => (config.paymentProvider === 'stripe' ? stripeProvider : testProvider);

/** Wer auf Freigabe/Erstattung reagieren muss (z. B. Guthaben zurückgeben, referrals.ts) – ohne Importkreis */
export const paymentListeners: ((orderId: string, what: 'released' | 'refunded') => void)[] = [];
const emitPayment = (orderId: string, what: 'released' | 'refunded') => { for (const l of paymentListeners) { try { l(orderId, what); } catch (e) { console.error('paymentListener:', (e as Error).message); } } };
const latest = (orderId: string) => one(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, orderId);

/** Bei Bestätigung eines Auftrags: Kundenbetrag vormerken (vor dem Bestätigen aufrufen – scheitert es, bleibt der Auftrag offen) */
export function authorizeOrder(orderId: string, customerId: string, amount: number) {
  const o = { customer_id: customerId };
  const p = provider();
  const { ref } = p.authorize(orderId, amount);
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, created_at, updated_at)
       VALUES (?,?,?,?, 'authorized', ?, ?, ?, ?, ?)`, id('pay'), orderId, o.customer_id, amount, p.name, ref, p.test ? 1 : 0, now(), now());
}
/** Nach der Übergabe: einziehen */
export function captureOrder(orderId: string) {
  const pay = latest(orderId);
  if (!pay || pay.status !== 'authorized') return;
  provider().capture(pay.provider_ref);
  run(`UPDATE payments SET status = 'captured', captured_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
}
/** Storno vor der Abholung (Kunde oder Fahrer): Vormerkung freigeben */
export function releaseOrder(orderId: string) {
  const pay = latest(orderId);
  if (!pay || pay.status !== 'authorized') return;
  provider().release(pay.provider_ref);
  run(`UPDATE payments SET status = 'released', updated_at = ? WHERE id = ?`, now(), pay.id);
  emitPayment(orderId, 'released');
}
/** Support: eingezogene Zahlung erstatten (ganz) */
export function refundOrder(orderId: string) {
  const pay = latest(orderId) ?? fail(404, 'not_found', 'Zu diesem Auftrag gibt es keine Zahlung.');
  if (pay!.status !== 'captured') fail(409, 'state', 'Erstattet werden kann nur eine eingezogene Zahlung.');
  provider().refund(pay!.provider_ref, pay!.amount_cents);
  run(`UPDATE payments SET status = 'refunded', refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay!.id);
  emitPayment(orderId, 'refunded');
  return pay!.amount_cents;
}

const LABEL: Record<PaymentStatus, string> = { authorized: 'Vorgemerkt', captured: 'Bezahlt', released: 'Freigegeben – nichts berechnet', refunded: 'Erstattet' };
/** Für Kunde, Beleg und Konsole */
export function paymentOut(orderId: string) {
  const p = latest(orderId);
  if (!p) return null;
  return { status: p.status as PaymentStatus, label: LABEL[p.status as PaymentStatus], amount: p.amount_cents / 100, test: !!p.test, provider: p.provider, at: p.updated_at };
}
/** Ist der Verdienst aus diesem Auftrag schon „echt“? Alte Aufträge ohne Zahlung zählen wie bisher. */
/** Letzte Zahlung eines Auftrags (für die Prüfung „echt bezahlt?“ im Empfehlungsprogramm) */
export const latestPayment = (orderId: string) => latest(orderId);
export const earningReleased = (orderId: string) => { const p = latest(orderId); return !p || p.status === 'captured'; };

export function listPayments(status?: string) {
  return all(`SELECT p.*, o.title, u.first_name, u.last_name FROM payments p JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.customer_id
    ${status ? 'WHERE p.status = ?' : ''} ORDER BY p.created_at DESC LIMIT 300`, ...(status ? [status] : []))
    .map((p: Row) => ({ orderId: p.order_id, title: p.title, customer: `${p.first_name} ${p.last_name}`, amount: p.amount_cents / 100, status: p.status, label: LABEL[p.status as PaymentStatus], test: !!p.test, provider: p.provider, at: p.created_at }));
}
