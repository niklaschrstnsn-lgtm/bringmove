/* Kundenzahlung – austauschbarer Zahlungsanbieter.
 *
 * Neue Buchungen (orders.settlement = 'direct', Eigentümer 21.12.2026): Über BringMove läuft NUR die Servicegebühr (config.serviceFeeCents, 2,99 €).
 *   1. Buchung bestätigt        → Servicegebühr wird sofort eingezogen (chargeService), der Kontakt ist freigeschaltet
 *   2. Storno vor der Abholung  → Servicegebühr wird erstattet (releaseOrder)
 *   3. Klärung im Support       → Servicegebühr kann erstattet werden (refunds.ts)
 *   Den Lieferpreis rechnen Auftraggeber und Kurier direkt ab; BringMove hält, verteilt und speichert dazu keine Zahlung.
 *
 * Frühere Aufträge (settlement NULL): Gesamtbetrag vormerken → nach der Übergabe einziehen → Verdienst (payouts.ts).
 *
 * Anbieter:
 *   - 'test' (Standard): Testmodus. Es fließt KEIN Geld. Kunde und Konsole sehen überall „Testzahlung“.
 *   - 'stripe': abgelehnt (Stripe hat das Konto nicht freigegeben), bleibt gesperrt.
 *   - 'mollie': vorgesehen für die Servicegebühr (normale Zahlung an BringMove, kein Mollie Connect, keine Aufteilung).
 *     Noch nicht angeschlossen → 503, kein Rückfall auf Testgeld. */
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
const mollieProvider: Provider = { ...stripeProvider, name: 'mollie' }; // vorbereitet, noch nicht angeschlossen
// Unbekannte oder nicht angeschlossene Anbieter fallen NIE stillschweigend auf Testgeld zurück
export const provider = (): Provider => (config.paymentProvider === 'stripe' ? stripeProvider : config.paymentProvider === 'mollie' ? mollieProvider : testProvider);

const latest = (orderId: string) => one(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, orderId);

/** Bei Bestätigung eines Auftrags: Kundenbetrag vormerken (vor dem Bestätigen aufrufen – scheitert es, bleibt der Auftrag offen) */
export function authorizeOrder(orderId: string, customerId: string, amount: number) {
  if (amount <= 0) return; // nichts zu zahlen
  const o = { customer_id: customerId };
  const p = provider();
  const { ref } = p.authorize(orderId, amount);
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, created_at, updated_at)
       VALUES (?,?,?,?, 'authorized', ?, ?, ?, ?, ?)`, id('pay'), orderId, o.customer_id, amount, p.name, ref, p.test ? 1 : 0, now(), now());
}
/** Direktzahlungs-Modell: Servicegebühr bei der Buchung sofort einziehen (scheitert der Anbieter, bleibt der Auftrag offen) */
export function chargeService(orderId: string, customerId: string, amount: number) {
  authorizeOrder(orderId, customerId, amount); captureOrder(orderId);
}
/** Nach der Übergabe: einziehen */
export function captureOrder(orderId: string) {
  const pay = latest(orderId);
  if (!pay || pay.status !== 'authorized') return;
  provider().capture(pay.provider_ref);
  run(`UPDATE payments SET status = 'captured', captured_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
}
/** Storno vor der Abholung (Kunde, Kurier oder Team): Vormerkung freigeben bzw. bereits gezahlte Servicegebühr erstatten */
export function releaseOrder(orderId: string) {
  const pay = latest(orderId);
  if (pay?.status === 'captured') {
    const rest = pay.amount_cents - (pay.refunded_cents ?? 0);
    if (rest > 0) provider().refund(pay.provider_ref, rest);
    run(`UPDATE payments SET status = 'refunded', refunded_cents = amount_cents, refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
    return;
  }
  if (!pay || pay.status !== 'authorized') return;
  provider().release(pay.provider_ref);
  run(`UPDATE payments SET status = 'released', updated_at = ? WHERE id = ?`, now(), pay.id);
}
/** Support: eingezogene Zahlung erstatten (ganz) */
export function refundOrder(orderId: string) {
  const pay = latest(orderId) ?? fail(404, 'not_found', 'Zu diesem Auftrag gibt es keine Zahlung.');
  if (pay!.status !== 'captured') fail(409, 'state', 'Erstattet werden kann nur eine eingezogene Zahlung.');
  provider().refund(pay!.provider_ref, pay!.amount_cents);
  run(`UPDATE payments SET status = 'refunded', refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay!.id);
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
export const earningReleased = (orderId: string) => { const p = latest(orderId); return !p || p.status === 'captured'; };

/* ---------- Zahlungsgrundlage einer Fahrt (Auszahlungsschutz, Plan 2.1) ----------
 * Über ALLE Zahlungsdatensätze des Auftrags, feste Prüfreihenfolge – die erste zutreffende Stufe entscheidet. */
export type PaymentBasis = 'echt' | 'test' | 'offen' | 'ohne' | 'unklar';
export const BASIS_LABEL: Record<PaymentBasis, string> = {
  echt: 'echte Kundenzahlung', test: 'Testzahlung', offen: 'nicht eingezogen', ohne: 'ohne Zahlungsdatensatz', unklar: 'unklar – manuell prüfen',
};
export function paymentBasis(orderId: string): { basis: PaymentBasis; reason: string } {
  const ps = all(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC`, orderId); // gleiche Reihenfolge wie latest()
  if (!ps.length) return { basis: 'ohne', reason: BASIS_LABEL.ohne };                                                  // Stufe 1
  if (ps.slice(1).some(p => p.status !== 'released')) return { basis: 'unklar', reason: 'unklar – mehrere Zahlungsdatensätze' }; // Stufe 2
  const p = ps[0];
  if (p.test === 1 || p.provider === 'test') return { basis: 'test', reason: BASIS_LABEL.test };                     // Stufe 3
  if (p.status === 'authorized' || p.status === 'released' || !p.captured_at) return { basis: 'offen', reason: BASIS_LABEL.offen }; // Stufe 4
  if (p.test === 0 && p.provider !== 'test' && (p.status === 'captured' || p.status === 'refunded') && p.captured_at) return { basis: 'echt', reason: BASIS_LABEL.echt }; // Stufe 5
  return { basis: 'unklar', reason: 'unbekannter Zahlungsstatus' };                                                  // Stufe 6
}

export function listPayments(status?: string) {
  return all(`SELECT p.*, o.title, u.first_name, u.last_name FROM payments p JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.customer_id
    ${status ? 'WHERE p.status = ?' : ''} ORDER BY p.created_at DESC LIMIT 300`, ...(status ? [status] : []))
    .map((p: Row) => ({ orderId: p.order_id, title: p.title, customer: `${p.first_name} ${p.last_name}`, amount: p.amount_cents / 100, status: p.status, label: LABEL[p.status as PaymentStatus], test: !!p.test, provider: p.provider, at: p.created_at }));
}
