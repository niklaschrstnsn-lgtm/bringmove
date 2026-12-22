/* Kundenzahlung – austauschbarer Zahlungsanbieter.
 *
 * Ablauf (Entscheidung Eigentümer 22.12.2026: beim Buchen einziehen, nach dem Übergabe-PIN freigeben – keine reine Vormerkung,
 * weil z. B. Visa/Amex-Vormerkungen nach 7 Tagen verfallen und bis zu 14 Tage im Voraus gebucht wird):
 *   1. Angebot angenommen  → Kunde BEZAHLT den Gesamtpreis, der Zahlungsdienst hält ihn zurück (Status `authorized`)
 *   2. Übergabe bestätigt  → Betrag wird FREIGEGEBEN und aufgeteilt (Status `captured`); erst dann zählt der Kurierverdienst als verfügbar
 *   3. Storno vor Abholung → voller Betrag geht ZURÜCK an den Kunden (Status `released`)
 *   4. Klärung im Support  → freigegebene Zahlung kann ERSTATTET werden (Konsole, ab Administration; Status `refunded`)
 * Die Statusnamen in der Datenbank sind älter als diese Entscheidung und bleiben (Auszahlungsschutz hängt daran); angezeigt wird LABEL.
 *
 * Anbieter:
 *   - 'test' (Standard): Testmodus. Es fließt KEIN Geld. Kunde und Konsole sehen überall „Testzahlung“.
 *   - 'stripe': abgelehnt (Stripe hat das Konto nicht freigegeben), bleibt gesperrt.
 *   - 'mollie' (Mollie Connect for Marketplaces, geplant): noch nicht angeschlossen → 503. Vorgesehen („Delayed Routing“):
 *     authorize = Zahlung über den Gesamtbetrag anlegen, ungeteilt lassen · capture = nach dem PIN aufteilen: Lieferpreis − Provision
 *     an das verbundene Konto des Kuriers, Provision + Servicegebühr bleiben bei BringMove (paymentSplit) · release = volle Erstattung.
 *     Trinkgeld geht vollständig an den Kurier. Keine Barzahlung. Plan: docs/texte/RECHTSTEXTE_ENTWURF.md (Teil D).
 * Gespeichert wird immer der Kundenbetrag (Lieferpreis + Servicegebühr) in Cent. */
import { config } from './config.ts';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail } from './domain.ts';
import { paymentIsTest } from './mollie.ts';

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
/* Mollie: Grundlage steht (mollie.ts), die Bezahlseite beim Buchen kommt in Schritt 4 – bis dahin 503 wie bisher.
 * `test` richtet sich nach dem Schlüssel (test_… = Testzahlung), damit „Testzahlung“ mit einem Mollie-Testschlüssel sichtbar bleibt. */
const mollieProvider: Provider = {
  ...stripeProvider, name: 'mollie', get test() { return paymentIsTest('mollie'); },
  // Bezahlt wird über die Bezahlseite (checkout.ts), nie im Hintergrund
  authorize: () => fail(503, 'payment_unavailable', 'Bitte buche über die Bezahlseite.'),
  // Nach dem PIN: das Geld bleibt bis zur Weiterleitung (Schritt 6) im Marktplatz-Guthaben bei Mollie – hier nichts zu tun
  capture: () => {},
  // Storno vor der Abholung: die volle Erstattung bei Mollie stößt checkout.ts an (processMollieRefunds, mit Wiederholung)
  release: () => {},
};
// Unbekannte Anbieter lassen den Server gar nicht erst starten (paymentConfigProblem in mollie.ts, Prüfung in server.ts)
export const provider = (): Provider => (config.paymentProvider === 'stripe' ? stripeProvider : config.paymentProvider === 'mollie' ? mollieProvider : testProvider);

/** Aufteilung eines Auftrags (vorbereitet für Mollie Connect, Split nach der Übergabe-PIN):
 *  Kunde zahlt Lieferpreis + Pauschale; Kurier erhält Lieferpreis − Provision (+ Trinkgeld 100 %);
 *  BringMove behält Provision + Pauschale. Beträge in Cent, Provision mit dem festgeschriebenen Satz des Auftrags. */
export function paymentSplit(o: { price_cents: number | null; service_cents?: number | null; fee_percent?: number | null }, tipCents = 0) {
  const price = o.price_cents ?? 0, service = o.service_cents ?? 0;
  const fee = Math.round(price * (o.fee_percent ?? config.platformFeePercent) / 100);
  return { customerCents: price + service, courierCents: price - fee + tipCents, platformCents: fee + service, tipCents };
}

/** Zahlung bestätigt? Erst dann werden genaue Adressen und Kontaktdaten freigegeben (orderView). Aufträge ohne
 *  Zahlungsdatensatz (vor Einführung der Zahlung) zählen als bestätigt; angelegt wird eine Zahlung immer vor der Bestätigung. */
export function paymentConfirmed(orderId: string) { const p = latest(orderId); return !p || ['authorized', 'captured', 'refunded'].includes(p.status); }

const latest = (orderId: string) => one(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, orderId);

/** Bei Bestätigung eines Auftrags: Kunde bezahlt den Gesamtpreis (vor dem Bestätigen aufrufen – scheitert es, bleibt der Auftrag offen) */
export function authorizeOrder(orderId: string, customerId: string, amount: number) {
  if (amount <= 0) return; // nichts zu zahlen
  const o = { customer_id: customerId };
  const p = provider();
  const { ref } = p.authorize(orderId, amount);
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, created_at, updated_at)
       VALUES (?,?,?,?, 'authorized', ?, ?, ?, ?, ?)`, id('pay'), orderId, o.customer_id, amount, p.name, ref, p.test ? 1 : 0, now(), now());
}
/** Mollie (checkout.ts): Zahlung ist laut Mollie „paid“ → Zahlungsdatensatz wie nach dem Einziehen anlegen (Status `authorized` = bezahlt,
 *  Freigabe nach dem PIN). Nur aus der Webhook-/Abgleich-Verarbeitung aufrufen, nie aus einer App-Anfrage. */
export function recordMolliePaid(orderId: string, customerId: string, amountCents: number, ref: string, test: boolean) {
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, mollie_status, created_at, updated_at)
       VALUES (?,?,?,?, 'authorized', 'mollie', ?, ?, 'paid', ?, ?)`, id('pay'), orderId, customerId, amountCents, ref, test ? 1 : 0, now(), now());
}
/** Nach dem Übergabe-PIN: freigeben und aufteilen */
export function captureOrder(orderId: string) {
  const pay = latest(orderId);
  if (!pay || pay.status !== 'authorized') return;
  provider().capture(pay.provider_ref);
  run(`UPDATE payments SET status = 'captured', captured_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
}
/** Storno vor der Abholung (Kunde oder Fahrer): voller Betrag zurück */
export function releaseOrder(orderId: string) {
  const pay = latest(orderId);
  if (!pay || pay.status !== 'authorized') return;
  provider().release(pay.provider_ref);
  run(`UPDATE payments SET status = 'released', updated_at = ?${pay.provider === 'mollie' ? ", mollie_status = 'refund_pending'" : ''} WHERE id = ?`, now(), pay.id);
}
/** Support: freigegebene Zahlung erstatten (ganz) */
export function refundOrder(orderId: string) {
  const pay = latest(orderId) ?? fail(404, 'not_found', 'Zu diesem Auftrag gibt es keine Zahlung.');
  if (pay!.status !== 'captured') fail(409, 'state', 'Erstattet werden kann nur eine freigegebene Zahlung.');
  provider().refund(pay!.provider_ref, pay!.amount_cents);
  run(`UPDATE payments SET status = 'refunded', refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay!.id);
  return pay!.amount_cents;
}

const LABEL: Record<PaymentStatus, string> = { authorized: 'Bezahlt, Freigabe nach der Übergabe', captured: 'Bezahlt und freigegeben', released: 'Storniert, voller Betrag zurück', refunded: 'Erstattet' };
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
  echt: 'echte Kundenzahlung', test: 'Testzahlung', offen: 'nicht freigegeben', ohne: 'ohne Zahlungsdatensatz', unklar: 'unklar – manuell prüfen',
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

/* ---------- Bezahlseite (Mollie, checkout.ts) – Stand für die App ---------- */
export const CHECKOUT_HOLD_MS = 30 * 60_000; // so lange bleibt das gewählte Angebot für die laufende Zahlung reserviert
/** Letzter Bezahlversuch eines Auftrags (für Kunde: Rückkehrseite, „Zahlung fortsetzen“). Ohne Mollie immer null. */
export function checkoutOut(orderId: string) {
  const c = one('SELECT * FROM checkouts WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', orderId);
  if (!c) return null;
  const open = c.status === 'open' && (c.expires_at as number) > now();
  return { id: c.id as string, offerId: c.offer_id as string, status: (c.status === 'open' && !open ? 'expired' : c.status) as string, amount: (c.amount_cents as number) / 100, test: !!c.test, url: open ? (c.checkout_url as string | null) : null, expiresAt: c.expires_at as number };
}
