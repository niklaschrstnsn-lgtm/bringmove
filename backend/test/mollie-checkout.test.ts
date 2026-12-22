/* Bezahlseite beim Buchen (Schritt 4, Eigentümer 22.12.2026) – nur gegen die Mollie-Attrappe.
 * Bestätigt wird erst nach „paid“ (vom Webhook oder vom Abgleich), Adresse und Telefon erst danach. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
process.env.PAYMENT_PROVIDER = 'mollie';
process.env.MOLLIE_API_KEY = 'test_' + 'A'.repeat(30);
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, all, run, now } = await import('../src/db.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const M = await import('../src/mollie.ts');
const { createMollieFake } = await import('../src/mollie-fake.ts');
const { processCheckouts, processMollieRefunds } = await import('../src/checkout.ts');
const fake = createMollieFake();
M.useMollieTransport(fake.transport);
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); let body: any = r.body; try { body = r.json(); } catch { /* leer */ } return { status: r.statusCode, body }; };
const webhook = (id: string) => app.inject({ method: 'POST', url: '/api/mollie/webhook', payload: `id=${encodeURIComponent(id)}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const k = await login(TEST_ACCOUNTS[0].email), f = await login(TEST_ACCOUNTS[1].email), firm = await login(TEST_ACCOUNTS[2].email);
const uid = (email: string) => one('SELECT id FROM users WHERE email = ?', email)!.id as string;
const kId = uid(TEST_ACCOUNTS[0].email), fId = uid(TEST_ACCOUNTS[1].email), firmId = uid(TEST_ACCOUNTS[2].email);
// Beide Anbieter mit fertigem Mollie-Konto (Schritt 3), online
for (const [u, org] of [[fId, 'org_k1'], [firmId, 'org_f1']]) run(`INSERT INTO mollie_accounts (user_id, organization_id, onboarding_status, can_receive, test, created_at, updated_at) VALUES (?, ?, 'completed', 1, 1, ?, ?)`, u, org, now(), now());
run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id IN (?, ?)`, fId, firmId);
await call('POST', '/driver/online', f, { online: true }); await call('POST', '/driver/online', firm, { online: true });
const meta = (await call('GET', '/meta')).body;
let slot = 0;
const order = () => ({ category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: addDays(berlinDate(), 1 + Math.floor(slot / 6)), slot: meta.slots[slot++ % 6] });
async function withOffers(title: string, prices: [string, number][]) {
  const o = (await call('POST', '/orders', k, { ...order(), title })).body;
  for (const [t, price] of prices) assert.equal((await call('POST', `/orders/${o.id}/offer`, t, { price })).status, 200);
  const offers = (await call('GET', `/orders/${o.id}/offers`, k)).body as any[];
  return { o, offers };
}
const accept = (oid: string, fid: string) => call('POST', `/orders/${oid}/offers/${fid}/accept`, k, { withdrawalConsent: true });
const checkoutOf = (oid: string) => one('SELECT * FROM checkouts WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', oid)!;

test('„Zahlungspflichtig buchen“ führt zur Bezahlseite – der Auftrag bleibt offen, nichts wird freigegeben', async () => {
  const { o, offers } = await withOffers('Kommode', [[f, 30], [firm, 40]]);
  const r = await accept(o.id, offers[0].id);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.checkoutUrl, /^https:\/\/www\.mollie\.com\/checkout\//);
  assert.equal(r.body.status, 'open');
  const c = checkoutOf(o.id);
  assert.equal(c.amount_cents, 3200); // 30 € + Servicegebühr (in den Tests 2,00 €) assert.equal(c.status, 'open'); assert.equal(c.test, 1);
  const p = fake.payments.get(c.provider_ref)!;
  assert.equal(p.amountCents, 3200); assert.match(p.redirectUrl, /\/app\/customer\/pay\//); assert.match(p.webhookUrl, /\/api\/mollie\/webhook$/);
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', o.id)!.n, 0);
  // Gleiches Angebot noch einmal → dieselbe Bezahlseite; anderes Angebot → gesperrt, solange die Zahlung läuft
  assert.equal((await accept(o.id, offers[0].id)).body.checkoutUrl, r.body.checkoutUrl);
  assert.equal((await accept(o.id, offers[1].id)).body.error, 'checkout_open');
  // Webhook mit noch offener Zahlung ändert nichts; unbekannte/ungültige IDs werden still quittiert
  assert.equal((await webhook(c.provider_ref)).statusCode, 200);
  assert.equal((await webhook('tr_unbekannt1')).statusCode, 200);
  assert.equal((await webhook('<script>')).statusCode, 200);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'open');
});

test('Erst „paid“ bestätigt: Zahlungsdatensatz entsteht, Kurier sieht Adresse und Telefon, doppelter Webhook ändert nichts', async () => {
  const { o, offers } = await withOffers('Sessel', [[f, 25]]);
  await accept(o.id, offers[0].id);
  const c = checkoutOf(o.id);
  // Vorher: Kurier sieht weder Straße noch Verkäufer-Telefon
  assert.equal((await call('GET', `/orders/${o.id}`, f)).body.pickup?.street, undefined);
  fake.setStatus(c.provider_ref, 'paid');
  assert.equal((await webhook(c.provider_ref)).statusCode, 200);
  assert.equal((await webhook(c.provider_ref)).statusCode, 200); // doppelt
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'confirmed');
  const pays = all('SELECT * FROM payments WHERE order_id = ?', o.id);
  assert.equal(pays.length, 1);
  assert.deepEqual({ status: pays[0].status, provider: pays[0].provider, ref: pays[0].provider_ref, test: pays[0].test, amount: pays[0].amount_cents }, { status: 'authorized', provider: 'mollie', ref: c.provider_ref, test: 1, amount: 2700 });
  const view = (await call('GET', `/orders/${o.id}`, f)).body;
  assert.equal(view.pickup.street, 'Heidelberger Straße 12'); assert.equal(view.pickup.sellerPhone, '+4915123456789');
  const results = all('SELECT result FROM mollie_webhooks WHERE resource_id = ? ORDER BY received_at', c.provider_ref).map(r => r.result);
  assert.ok(results.includes('bestaetigt') && results.includes('schon_verarbeitet'), results.join(','));
  assert.ok(one(`SELECT 1 FROM notifications WHERE type = 'booking_paid' AND user_id = ?`, kId));
  // Kunde sieht in der Rückkehrseite „bezahlt“
  const st = (await call('POST', `/orders/${o.id}/checkout/sync`, k)).body;
  assert.equal(st.checkout.status, 'paid'); assert.equal(st.orderStatus, 'confirmed');
});

test('Storno vor der Abholung: volle Erstattung bei Mollie (mit Wiederholung bei Störung)', async () => {
  const { o, offers } = await withOffers('Regal', [[f, 20]]);
  await accept(o.id, offers[0].id);
  const c = checkoutOf(o.id);
  fake.setStatus(c.provider_ref, 'paid'); await webhook(c.provider_ref);
  fake.failNext(503);
  const r = await call('POST', `/orders/${o.id}/cancel`, k);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await new Promise(res => setTimeout(res, 20));
  let pay = one('SELECT * FROM payments WHERE order_id = ?', o.id)!;
  assert.equal(pay.status, 'released'); assert.equal(pay.mollie_status, 'refund_pending', 'erster Versuch gestört → bleibt offen');
  await processMollieRefunds();
  pay = one('SELECT * FROM payments WHERE order_id = ?', o.id)!;
  assert.equal(pay.mollie_status, 'refunded');
  assert.equal(fake.refunds.filter(x => x.paymentId === c.provider_ref).length, 1);
  assert.equal(fake.refunds.find(x => x.paymentId === c.provider_ref)!.amountCents, 2200);
});

test('Abgebrochen oder abgelaufen: Auftrag bleibt offen, ein anderes Angebot ist wählbar', async () => {
  const { o, offers } = await withOffers('Tisch', [[f, 30], [firm, 35]]);
  await accept(o.id, offers[0].id);
  let c = checkoutOf(o.id);
  fake.setStatus(c.provider_ref, 'canceled');
  const st = (await call('POST', `/orders/${o.id}/checkout/sync`, k)).body;
  assert.equal(st.checkout.status, 'canceled'); assert.equal(st.orderStatus, 'open');
  // Anderes Angebot geht jetzt
  const r = await accept(o.id, offers[1].id);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  c = checkoutOf(o.id);
  assert.equal(c.offer_id, offers[1].id);
  // Reservierung abgelaufen, Mollie noch offen → abgelaufen; zahlt der Kunde doch noch, wird bestätigt (Angebot noch frei)
  run('UPDATE checkouts SET expires_at = ? WHERE id = ?', now() - 1000, c.id);
  await processCheckouts();
  assert.equal(checkoutOf(o.id).status, 'expired');
  fake.setStatus(c.provider_ref, 'paid'); await webhook(c.provider_ref);
  assert.equal(one('SELECT status, driver_id FROM orders WHERE id = ?', o.id)!.driver_id, firmId);
});

test('Bezahlt, aber Angebot inzwischen weg → keine Buchung, volle Erstattung, Kunde wird informiert', async () => {
  const { o, offers } = await withOffers('Lampe', [[f, 15]]);
  await accept(o.id, offers[0].id);
  const c = checkoutOf(o.id);
  run(`UPDATE offers SET status = 'withdrawn' WHERE id = ?`, offers[0].id); // Kurier zieht während der Zahlung zurück
  fake.setStatus(c.provider_ref, 'paid'); await webhook(c.provider_ref);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'open');
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', o.id)!.n, 0);
  await processMollieRefunds();
  assert.equal(checkoutOf(o.id).status, 'refunded');
  assert.ok(one(`SELECT 1 FROM notifications WHERE type = 'booking_refund' AND user_id = ?`, kId));
});

test('Betrag bei Mollie weicht ab → nichts bestätigen; Mollie nicht erreichbar → 500, Mollie wiederholt', async () => {
  const { o, offers } = await withOffers('Stuhl', [[f, 18]]);
  await accept(o.id, offers[0].id);
  const c = checkoutOf(o.id);
  fake.payments.get(c.provider_ref)!.amountCents = 100;
  fake.setStatus(c.provider_ref, 'paid');
  await webhook(c.provider_ref);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'open');
  assert.match(String(checkoutOf(o.id).last_error), /Betrag bei Mollie/);
  fake.failNext(503);
  assert.equal((await webhook(c.provider_ref)).statusCode, 500);
});

test('Direktbuchung: Kurier bestätigt, Kunde bezahlt danach – erst dann ist die Buchung fest', async () => {
  const up = async () => (await app.inject({ method: 'POST', url: '/api/uploads', payload: Buffer.concat([Buffer.from('--b\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from('\r\n--b--\r\n')]), headers: { authorization: `Bearer ${f}`, 'content-type': 'multipart/form-data; boundary=b' } })).json().id;
  const l = await call('POST', '/driver/listings', f, { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke, sorgfältig verpackt.', price: 29, maxSize: 'M', helpers: 1, zips: 'all', driverPhotoId: await up(), vehiclePhotoId: await up() });
  assert.equal(l.status, 200, JSON.stringify(l.body));
  const o = (await call('POST', '/orders', k, { ...order(), title: 'Spiegel', withdrawalConsent: true, listingId: l.body.id })).body;
  assert.equal((await call('POST', `/orders/${o.id}/pay`, k, { withdrawalConsent: true })).body.error, 'state', 'vor der Bestätigung durch den Kurier nichts zu zahlen');
  const d = await call('POST', `/orders/${o.id}/direct/accept`, f);
  assert.equal(d.status, 200, JSON.stringify(d.body));
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'open');
  const view = (await call('GET', `/orders/${o.id}`, k)).body;
  assert.equal(view.payPending.price, 31);
  const pay = await call('POST', `/orders/${o.id}/pay`, k, { withdrawalConsent: true });
  assert.equal(pay.status, 200, JSON.stringify(pay.body));
  const c = checkoutOf(o.id);
  fake.setStatus(c.provider_ref, 'paid'); await webhook(c.provider_ref);
  assert.equal(one('SELECT status, driver_id FROM orders WHERE id = ?', o.id)!.driver_id, fId);
  assert.ok(one(`SELECT 1 FROM notifications WHERE type = 'offer_accepted' AND user_id = ? AND body LIKE ?`, fId, 'Spiegel%'));
});
