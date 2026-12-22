/* Bezahlseite beim Buchen (Schritt 4 des Mollie-Plans, Eigentümer 22.12.2026). Nur mit PAYMENT_PROVIDER=mollie –
 * mit dem Testanbieter bleibt alles wie bisher (acceptOffer zieht sofort Testgeld ein).
 *
 * Ablauf:
 *   1. „Zahlungspflichtig buchen“ → startCheckout: Angebot prüfen, Bezahlversuch anlegen (Tabelle `checkouts`),
 *      Zahlung bei Mollie anlegen (Idempotency-Key co:<id>) → App leitet zur Bezahlseite von Mollie weiter.
 *      Das gewählte Angebot ist 30 Minuten für diese Zahlung reserviert (CHECKOUT_HOLD_MS); andere Angebote bleiben offen.
 *   2. Mollie ruft den Webhook mit der Zahlungs-ID auf → wir holen den Stand IMMER selbst bei Mollie ab (applyStatus).
 *      Nur „paid“ bestätigt den Auftrag (confirmPaidOffer) – erst dann entsteht der Zahlungsdatensatz und erst dann
 *      sieht der Kurier Adresse und Telefon (paymentConfirmed in orders.ts).
 *   3. Die Rückkehrseite der App fragt über /checkout/sync nach (falls der Webhook auf sich warten lässt).
 * Fehlerfälle:
 *   - abgebrochen / abgelaufen / gescheitert → Auftrag bleibt offen, Kunde kann ein anderes Angebot wählen.
 *   - doppelter Webhook → der Statuswechsel passiert nur einmal (UPDATE … WHERE status IN (…), changes = 1).
 *   - bezahlt, aber nicht mehr buchbar (Angebot zurückgezogen, Kurier ausgebucht, anderes Angebot inzwischen bezahlt)
 *     → volle Erstattung bei Mollie (refund_pending, Job wiederholt bis refunded), Kunde wird informiert.
 *   - Betrag bei Mollie weicht ab → nichts bestätigen, Fall fürs Team (last_error), nie stilles Anpassen.
 * Storno vor der Abholung (releaseOrder setzt payments.mollie_status = refund_pending): volle Erstattung über processMollieRefunds. */
import type { FastifyInstance } from 'fastify';
import { tipWebhook } from './tips.ts';
import { config } from './config.ts';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail } from './domain.ts';
import { requireAuth, type Auth } from './auth.ts';
import { requireVerifiedContact } from './terms.ts';
import { requireTerms } from './terms.ts';
import { throttle } from './ratelimit.ts';
import { notify } from './messaging.ts';
import { molliePayments, mollieMode, cents, MollieError, type MolliePayment } from './mollie.ts';
import { customerCents } from './pricing.ts';
import { CHECKOUT_HOLD_MS, checkoutOut } from './payments.ts';
import * as O from './orders.ts';

export const checkoutActive = () => config.paymentProvider === 'mollie';
const returnUrl = (orderId: string) => `${config.publicUrl}/app/customer/pay/${orderId}`;
export const webhookUrl = () => `${config.publicUrl}/api/mollie/webhook`;

/** „Zahlungspflichtig buchen“ mit Mollie: liefert die Adresse der Bezahlseite */
export async function startCheckout(auth: Auth, orderId: string, offerId: string, b: Record<string, any> = {}): Promise<{ checkoutUrl: string }> {
  const o = O.getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  O.requireWithdrawalConsent(b);
  const f = one('SELECT * FROM offers WHERE id = ? AND order_id = ?', offerId, orderId);
  const problem = O.bookableProblem(o, f);
  if (problem) {
    if (problem.code === 'driver_busy') run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), offerId);
    fail(409, problem.code, problem.message);
  }
  // Läuft schon eine Zahlung? Gleiches Angebot → dieselbe Bezahlseite; anderes Angebot → erst nach Ablauf der Reservierung
  const running = one(`SELECT * FROM checkouts WHERE order_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1`, orderId);
  if (running && (running.expires_at as number) > now()) {
    if (running.offer_id === offerId && running.checkout_url) return { checkoutUrl: running.checkout_url as string };
    fail(409, 'checkout_open', 'Für diese Anfrage läuft gerade eine Zahlung. Schließe sie ab oder wähle in ein paar Minuten ein anderes Angebot.');
  }
  throttle(`checkout:${auth.userId}`, 20, 60 * 60 * 1000, 'Zu viele Bezahlversuche. Bitte warte ein paar Minuten.');
  const amount = customerCents(f!.price_cents as number);
  if (amount <= 0) fail(409, 'nothing_to_pay', 'Für dieses Angebot ist nichts zu bezahlen.');
  const cid = id('co');
  // Zuerst in der Datenbank, dann bei Mollie: so sieht eine zweite Anfrage den laufenden Versuch schon
  run(`INSERT INTO checkouts (id, order_id, offer_id, customer_id, amount_cents, status, test, expires_at, created_at, updated_at) VALUES (?,?,?,?,?, 'open', ?, ?, ?, ?)`,
    cid, orderId, offerId, auth.userId, amount, mollieMode() === 'live' ? 0 : 1, now() + CHECKOUT_HOLD_MS, now(), now());
  run('UPDATE orders SET withdrawal_consent_at = ? WHERE id = ?', now(), orderId);
  try {
    const p = await molliePayments.create({ amountCents: amount, description: `BringMove: ${String(o.title).slice(0, 80)}`, redirectUrl: returnUrl(orderId), webhookUrl: webhookUrl(), metadata: { orderId, checkoutId: cid } }, `co:${cid}`);
    if (cents(p.amount) !== amount || !p._links?.checkout?.href) throw new MollieError(0, 'unexpected', 'Unerwartete Antwort von Mollie.', false);
    run('UPDATE checkouts SET provider_ref = ?, checkout_url = ?, mollie_status = ?, updated_at = ? WHERE id = ?', p.id, p._links.checkout.href, p.status, now(), cid);
    O.event(orderId, 'Zahlung gestartet – wartet auf die Bestätigung von Mollie');
    return { checkoutUrl: p._links.checkout.href };
  } catch (e) {
    run(`UPDATE checkouts SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?`, String((e as Error).message).slice(0, 300), now(), cid);
    if (e instanceof MollieError) fail(502, 'payment_unavailable', 'Die Bezahlung ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.');
    throw e;
  }
}

/** Stand von Mollie übernehmen. Immer mit dem bei Mollie abgefragten Objekt aufrufen, nie mit Daten aus der Anfrage. */
export function applyStatus(c: Row, p: MolliePayment): string {
  if (p.id !== c.provider_ref) return 'falsche_zahlung';
  run('UPDATE checkouts SET mollie_status = ?, updated_at = ? WHERE id = ?', p.status, now(), c.id);
  if (p.status === 'paid') {
    if (cents(p.amount) !== c.amount_cents) { run('UPDATE checkouts SET last_error = ? WHERE id = ?', `Betrag bei Mollie ${p.amount.value} statt ${(c.amount_cents as number / 100).toFixed(2)}`, c.id); return 'betrag_abweichend'; }
    // Genau einmal: doppelte Webhooks und gleichzeitiger Abgleich ändern nichts mehr
    const changed = Number(run(`UPDATE checkouts SET status = 'paid', paid_at = ?, updated_at = ? WHERE id = ? AND status IN ('open','expired','canceled','failed')`, now(), now(), c.id).changes ?? 0);
    if (!changed) return 'schon_verarbeitet';
    const ok = O.confirmPaidOffer(c.order_id as string, c.offer_id as string, { ref: c.provider_ref as string, test: !!c.test, amountCents: c.amount_cents as number });
    if (ok) {
      notify(c.customer_id as string, { orderId: c.order_id as string, type: 'booking_paid', title: 'Bezahlt – deine Buchung steht', body: 'Der Kurier sieht jetzt Adresse und Kontakt.', link: { screen: 'customer/order', params: { id: c.order_id as string } }, important: true });
      return 'bestaetigt';
    }
    // Bezahlt, aber nicht mehr buchbar → volle Erstattung
    run(`UPDATE checkouts SET status = 'refund_pending', updated_at = ? WHERE id = ?`, now(), c.id);
    O.event(c.order_id as string, 'Zahlung eingegangen, Angebot war nicht mehr verfügbar – volle Erstattung');
    notify(c.customer_id as string, { orderId: c.order_id as string, type: 'booking_refund', title: 'Buchung nicht möglich – Geld kommt zurück', body: 'Das Angebot war beim Bezahlen nicht mehr verfügbar. Du bekommst den vollen Betrag zurück und kannst ein anderes Angebot wählen.', link: { screen: 'customer/order', params: { id: c.order_id as string } }, important: true });
    return 'erstattung';
  }
  if (['canceled', 'expired', 'failed'].includes(p.status)) {
    const changed = Number(run(`UPDATE checkouts SET status = ?, updated_at = ? WHERE id = ? AND status IN ('open','expired')`, p.status, now(), c.id).changes ?? 0);
    if (changed && c.status === 'open') O.event(c.order_id as string, p.status === 'canceled' ? 'Zahlung abgebrochen' : p.status === 'expired' ? 'Zahlung abgelaufen' : 'Zahlung fehlgeschlagen');
    return 'beendet';
  }
  return 'offen';
}

/** Stand eines Bezahlversuchs bei Mollie abfragen und übernehmen */
export async function syncCheckout(c: Row) {
  if (!c.provider_ref) return 'ohne_zahlung';
  return applyStatus(c, await molliePayments.get(c.provider_ref as string));
}

/** Job: abgelaufene Reservierungen abgleichen, offene Erstattungen ausführen (mit Wiederholung) */
export async function processCheckouts() {
  if (!checkoutActive()) return { synced: 0, refunded: 0, errors: 0 };
  let synced = 0, errors = 0;
  for (const c of all(`SELECT * FROM checkouts WHERE status = 'open' AND expires_at < ? ORDER BY expires_at LIMIT 50`, now())) {
    try {
      const r = await syncCheckout(c);
      if (r === 'offen' || r === 'ohne_zahlung') run(`UPDATE checkouts SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'open'`, now(), c.id); // Reservierung vorbei; zahlt der Kunde doch noch, prüft applyStatus erneut
      synced++;
    } catch (e) { errors++; run('UPDATE checkouts SET last_error = ? WHERE id = ?', String((e as Error).message).slice(0, 300), c.id); }
  }
  const r = await processMollieRefunds();
  return { synced, refunded: r.refunded, errors: errors + r.errors };
}

/** Volle Erstattungen bei Mollie: bezahlte, nicht buchbare Versuche und Storno vor der Abholung. Idempotency-Key je Datensatz. */
export async function processMollieRefunds() {
  if (!checkoutActive()) return { refunded: 0, errors: 0 };
  let refunded = 0, errors = 0;
  for (const c of all(`SELECT * FROM checkouts WHERE status = 'refund_pending' LIMIT 50`)) {
    try {
      const rf = await molliePayments.refund(c.provider_ref as string, { amountCents: c.amount_cents as number, description: 'BringMove: Buchung nicht möglich, volle Erstattung', reverseRouting: false }, `rf:co:${c.id}`);
      run(`UPDATE checkouts SET status = 'refunded', refund_ref = ?, refunded_at = ?, last_error = NULL, updated_at = ? WHERE id = ?`, rf.id, now(), now(), c.id);
      refunded++;
    } catch (e) { errors++; run('UPDATE checkouts SET last_error = ?, updated_at = ? WHERE id = ?', String((e as Error).message).slice(0, 300), now(), c.id); }
  }
  for (const p of all(`SELECT * FROM payments WHERE provider = 'mollie' AND status = 'released' AND mollie_status = 'refund_pending' LIMIT 50`)) {
    try {
      await molliePayments.refund(p.provider_ref as string, { amountCents: p.amount_cents as number, description: 'BringMove: Storno vor der Abholung, volle Erstattung', reverseRouting: false }, `rf:pay:${p.id}`);
      run(`UPDATE payments SET mollie_status = 'refunded', mollie_error = NULL, refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), p.id);
      refunded++;
    } catch (e) { errors++; run('UPDATE payments SET mollie_error = ? WHERE id = ?', String((e as Error).message).slice(0, 300), p.id); }
  }
  return { refunded, errors };
}

export function registerCheckoutRoutes(app: FastifyInstance) {
  // Mollie schickt den Webhook als Formular (id=tr_…)
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
    try { done(null, Object.fromEntries(new URLSearchParams(String(body)))); } catch (e) { done(e as Error, undefined); }
  });

  /** Webhook: nur die ID ist vertrauenswürdig als Hinweis, der Stand kommt immer von Mollie selbst */
  app.post('/api/mollie/webhook', async (req, reply) => {
    const rid = String(((req.body ?? {}) as Record<string, unknown>).id ?? '').trim();
    const wid = id('wh');
    run('INSERT INTO mollie_webhooks (id, resource_id, received_at) VALUES (?,?,?)', wid, rid.slice(0, 64), now());
    const done = (result: string, status?: string, error?: string) => run('UPDATE mollie_webhooks SET processed_at = ?, result = ?, status_seen = ?, error = ? WHERE id = ?', now(), result, status ?? null, error ?? null, wid);
    if (!/^tr_[A-Za-z0-9]{4,40}$/.test(rid)) { done('ungueltig'); return reply.code(200).send(''); }
    const c = one('SELECT * FROM checkouts WHERE provider_ref = ?', rid);
    try {
      if (!c) { // Trinkgeld (tips.ts) – sonst unbekannt und still quittiert
        const tr = await tipWebhook(rid);
        done(tr ? `trinkgeld:${tr.result}` : 'unbekannt', tr?.status);
        return reply.code(200).send('');
      }
      const p = await molliePayments.get(rid);
      done(applyStatus(c, p), p.status);
      if (one(`SELECT 1 FROM checkouts WHERE id = ? AND status = 'refund_pending'`, c.id)) void processMollieRefunds();
      return reply.code(200).send('');
    } catch (e) {
      done('fehler', undefined, String((e as Error).message).slice(0, 300));
      return reply.code(500).send(''); // Mollie wiederholt den Aufruf später
    }
  });

  /** Kunde: Stand des letzten Bezahlversuchs */
  app.get('/api/orders/:oid/checkout', async req => {
    const a = requireAuth(req, 'customer'); const o = O.getOrder((req.params as any).oid);
    if (o.customer_id !== a.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    return { checkout: checkoutOut(o.id), orderStatus: O.getOrder(o.id).status };
  });
  /** Rückkehrseite: Stand jetzt bei Mollie nachfragen (falls der Webhook noch nicht da ist) */
  app.post('/api/orders/:oid/checkout/sync', async req => {
    const a = requireAuth(req, 'customer'); const o = O.getOrder((req.params as any).oid);
    if (o.customer_id !== a.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    throttle(`checkout-sync:${a.userId}`, 120, 60 * 60 * 1000);
    const c = one('SELECT * FROM checkouts WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', o.id);
    if (c && ['open', 'expired'].includes(c.status as string) && checkoutActive()) {
      try { await syncCheckout(c); } catch (e) { if (!(e instanceof MollieError)) throw e; }
      if (one(`SELECT 1 FROM checkouts WHERE id = ? AND status = 'refund_pending'`, c.id)) void processMollieRefunds();
    }
    return { checkout: checkoutOut(o.id), orderStatus: O.getOrder(o.id).status };
  });
  /** Direktbuchung: der Kurier hat bestätigt, der Kunde bezahlt jetzt */
  app.post('/api/orders/:oid/pay', async req => {
    const a = requireAuth(req, 'customer'); requireTerms(a.userId); requireVerifiedContact(a.userId, 'zu buchen');
    if (!checkoutActive()) fail(409, 'state', 'Diese Buchung ist schon bezahlt.');
    const o = O.getOrder((req.params as any).oid);
    if (o.customer_id !== a.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    const f = O.directPayOffer(o);
    if (!f) fail(409, 'state', 'Hier ist nichts zu bezahlen.');
    return startCheckout(a, o.id, f!.id as string, (req.body ?? {}) as Record<string, any>);
  });
}
