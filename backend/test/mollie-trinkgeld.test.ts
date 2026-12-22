/* Trinkgeld über Mollie (Schritt 7, Eigentümer 22.12.2026) – nur gegen die Attrappe.
 * Regeln: eigene Zahlung, gültig erst nach „paid“; 100 % an das Mollie-Konto des Vertragspartners (Kurier oder Firmenkonto),
 * Mollie-Gebühr trägt BringMove (volle Weiterleitung), Test/Live sichtbar getrennt, Wiederholung wie beim Kurier-Anteil. */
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
const { one, all, run, now, id } = await import('../src/db.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const M = await import('../src/mollie.ts');
const { createMollieFake } = await import('../src/mollie-fake.ts');
const { processTipRoutes } = await import('../src/tips.ts');
const fake = createMollieFake();
M.useMollieTransport(fake.transport);
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} });
  let body: any = r.body; try { body = r.json(); } catch { /* leer */ } return { status: r.statusCode, body };
};
const webhook = (rid: string) => app.inject({ method: 'POST', url: '/api/mollie/webhook', payload: `id=${encodeURIComponent(rid)}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const k = await login(TEST_ACCOUNTS[0].email), f = await login(TEST_ACCOUNTS[1].email), firm = await login(TEST_ACCOUNTS[2].email);
const uid = (email: string) => one('SELECT id FROM users WHERE email = ?', email)!.id as string;
const fId = uid(TEST_ACCOUNTS[1].email), firmId = uid(TEST_ACCOUNTS[2].email);
for (const [u, org] of [[fId, 'org_k1'], [firmId, 'org_f1']]) { run(`INSERT INTO mollie_accounts (user_id, organization_id, onboarding_status, can_receive, test, created_at, updated_at) VALUES (?, ?, 'completed', 1, 1, ?, ?)`, u, org, now(), now()); fake.addOrganization(org, true); }
run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id IN (?, ?)`, fId, firmId);
await call('POST', '/driver/online', f, { online: true }); await call('POST', '/driver/online', firm, { online: true });
const meta = (await call('GET', '/meta')).body;
let slot = 0;
const order = (title: string) => ({ title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789',
  dropStreet: 'Rheinstraße 5', dropZip: '64283', date: addDays(berlinDate(), 1 + Math.floor(slot / 6)), slot: meta.slots[slot++ % 6] });

/** Anfrage → Angebot (30 €) → bezahlt (Webhook) → bestätigt. Kunde zahlt 32 € (Tests: 2 € Servicegebühr, 10 % Provision → Kurier 27 €). */
async function booked(title: string, price = 30, by = f) {
  const o = (await call('POST', '/orders', k, order(title))).body;
  assert.equal((await call('POST', `/orders/${o.id}/offer`, by, { price })).status, 200);
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  assert.equal((await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true })).status, 200);
  const c = one('SELECT * FROM checkouts WHERE order_id = ? ORDER BY created_at DESC LIMIT 1', o.id)!;
  fake.setStatus(c.provider_ref, 'paid');
  await webhook(c.provider_ref);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'confirmed');
  return o.id as string;
}
/** Übergabe mit PIN (Abholung übersprungen) */
async function deliver(oid: string, by = f, byId = fId) {
  run(`UPDATE orders SET status = 'at_dropoff', delivery_code = '4711' WHERE id = ?`, oid);
  const photos = [id('up'), id('up')];
  for (const p of photos) run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', p, byId, p + '.jpg', 'image/jpeg', now());
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, by, { code: '4711', photoIds: photos });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'delivered');
}
const payOf = (oid: string) => one('SELECT * FROM payments WHERE order_id = ?', oid)!;
const settle = async () => { await new Promise(r => setTimeout(r, 20)); }; // im Hintergrund gestartete Läufe abwarten

const tipRow = (oid: string) => one('SELECT * FROM order_tips WHERE order_id = ?', oid)!;
const tipRoutes = (oid: string) => fake.routes.filter(r => r.paymentId === tipRow(oid).provider_ref);
const giveTip = (oid: string, amount: number) => call('POST', `/orders/${oid}/tip`, k, { amount });
const pay = async (oid: string, status: 'paid' | 'canceled' = 'paid') => { fake.setStatus(tipRow(oid).provider_ref, status); assert.equal((await webhook(tipRow(oid).provider_ref)).statusCode, 200); await settle(); };
const tipDue = () => run(`UPDATE order_tips SET route_next_try_at = ? WHERE route_status = 'pending'`, now() - 1);

test('Trinkgeld über die Bezahlseite: erst nach „paid“ gültig, dann 100 % an das Mollie-Konto des Kuriers', async () => {
  const oid = await booked('Kommode'); await deliver(oid); await settle();
  const r = await giveTip(oid, 5);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.match(r.body.checkoutUrl, /^https:\/\/www\.mollie\.com\/checkout\//);
  const p = fake.payments.get(tipRow(oid).provider_ref)!;
  assert.equal(p.amountCents, 500); assert.match(p.redirectUrl, /\/app\/customer\/order\/.+\?trinkgeld=1$/); assert.equal(p.metadata.kind, 'tip');
  // Vor der Zahlung: kein Trinkgeld, nur „läuft“ für den Kunden; der Kurier sieht nichts
  let view = (await call('GET', `/orders/${oid}`, k)).body;
  assert.equal(view.tip, null); assert.equal(view.tipPending.status, 'open'); assert.equal(view.tipPending.url, r.body.checkoutUrl);
  assert.equal((await call('GET', `/orders/${oid}`, f)).body.tipPending, undefined);
  assert.equal((await call('GET', '/driver/earnings', f)).body.tips.items.length, 0);
  // Gleicher Betrag noch einmal → dieselbe Seite; anderer Betrag, solange die Zahlung läuft → gesperrt
  assert.equal((await giveTip(oid, 5)).body.checkoutUrl, r.body.checkoutUrl);
  assert.equal((await giveTip(oid, 7)).body.error, 'tip_open');
  await pay(oid); await webhook(tipRow(oid).provider_ref); await settle(); // zweiter Webhook ändert nichts
  const t = tipRow(oid);
  assert.equal(t.status, 'paid'); assert.equal(t.test, 1); assert.equal(t.route_status, 'created'); assert.equal(t.route_org, 'org_k1');
  const routes = tipRoutes(oid);
  assert.equal(routes.length, 1); assert.equal(routes[0].amountCents, 500, 'voller Betrag – die Gebühr trägt BringMove'); assert.equal(routes[0].organizationId, 'org_k1');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'tip'`, fId));
  assert.match(one(`SELECT body FROM notifications WHERE user_id = ? AND type = 'tip_routed'`, fId)!.body, /vollständig an dein Mollie-Konto/);
  view = (await call('GET', `/orders/${oid}`, k)).body;
  assert.equal(view.tip.amount, 5); assert.equal(view.tip.test, true); assert.equal(view.tipPending, null);
  assert.equal((await giveTip(oid, 3)).body.error, 'tip_exists');
  // Kurier-Verdienst: Trinkgeld getrennt, als Testzahlung gekennzeichnet, Stand bei Mollie
  const e = (await call('GET', '/driver/earnings', f)).body.tips;
  assert.equal(e.total, 5); assert.equal(e.testTotal, 5); assert.deepEqual({ test: e.items[0].test, route: e.items[0].route }, { test: true, route: 'routed' });
  // Belege: Kunde und Anbieter sehen Trinkgeld, Testzahlung und wer die Gebühr trägt
  const rc = (await call('GET', `/orders/${oid}/receipt`, k)).body, rp = (await call('GET', `/orders/${oid}/receipt`, f)).body;
  assert.equal(rc.tip, 5); assert.equal(rc.tipInfo.test, true); assert.match(rc.tipInfo.note, /Gebühr des Zahlungsdienstes trägt BringMove/); assert.equal(rc.tipInfo.route, null);
  assert.equal(rp.tip, 5); assert.equal(rp.tipInfo.route, 'routed'); assert.match(rp.tipInfo.note, /ohne Provision/);
  // Trinkgeld verändert den Verdienst aus der Fahrt nicht
  assert.equal(rp.net, 27);
});

test('Abgebrochen: nichts gezahlt, neuer Versuch mit anderem Betrag möglich; falscher Betrag bei Mollie wird nicht verbucht', async () => {
  const oid = await booked('Regal'); await deliver(oid); await settle();
  await giveTip(oid, 3);
  const first = tipRow(oid).provider_ref;
  await pay(oid, 'canceled');
  assert.equal(tipRow(oid).status, 'canceled');
  assert.equal((await call('GET', `/orders/${oid}`, k)).body.tipPending.status, 'canceled');
  assert.equal((await call('POST', `/orders/${oid}/tip/sync`, k)).body.tip, null);
  const r = await giveTip(oid, 4);
  assert.equal(r.status, 200); assert.notEqual(tipRow(oid).provider_ref, first);
  // Mollie meldet „paid“ mit anderem Betrag → nicht verbucht, keine Weiterleitung
  fake.payments.get(tipRow(oid).provider_ref)!.amountCents = 999;
  await pay(oid);
  assert.equal(tipRow(oid).status, 'open'); assert.equal(tipRoutes(oid).length, 0); assert.match(tipRow(oid).route_error, /passt nicht/);
  fake.payments.get(tipRow(oid).provider_ref)!.amountCents = 400;
  // Rückkehr in die App: Abgleich bei Mollie verbucht
  const s = (await call('POST', `/orders/${oid}/tip/sync`, k)).body;
  assert.equal(s.tip.amount, 4); await settle();
  assert.equal(tipRoutes(oid)[0].amountCents, 400);
});

test('Transportfirma: Trinkgeld geht vollständig an das Firmenkonto', async () => {
  const oid = await booked('Sofa', 40, firm); await deliver(oid, firm, firmId); await settle();
  await giveTip(oid, 10); await pay(oid);
  assert.equal(tipRow(oid).driver_id, firmId); assert.equal(tipRow(oid).route_org, 'org_f1');
  assert.equal(tipRoutes(oid)[0].amountCents, 1000); assert.equal(tipRoutes(oid)[0].organizationId, 'org_f1');
});

test('Weiterleitung scheitert: Wiederholung, Warteschlange der Konsole, „Erneut versuchen“; Konto nicht bereit = warten', async () => {
  const oid = await booked('Spiegel'); await deliver(oid); await settle();
  await giveTip(oid, 2);
  run(`UPDATE mollie_accounts SET can_receive = 0 WHERE user_id = ?`, fId); // Weiterleitung erst einmal aufhalten
  await pay(oid);
  assert.equal(tipRow(oid).route_status, 'pending'); assert.equal(tipRow(oid).route_attempts, 0, 'Warten ist kein Fehlversuch');
  run(`UPDATE mollie_accounts SET can_receive = 1 WHERE user_id = ?`, fId);
  tipDue(); fake.failNext(404); await processTipRoutes();
  let t = tipRow(oid);
  assert.equal(t.status, 'paid'); assert.equal(t.route_status, 'pending'); assert.equal(t.route_attempts, 1); assert.match(t.route_error, /404/);
  tipDue(); fake.failNext(422); await processTipRoutes();
  t = tipRow(oid); assert.equal(t.route_status, 'failed');
  const q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  const row = q.routes.find((x: any) => x.kind === 'tip' && x.orderId === oid);
  assert.equal(row.amount, 2); assert.equal(row.status, 'failed'); assert.match(row.lastError, /422/); assert.equal(row.warn, false);
  assert.ok([401, 403].includes((await call('POST', `/staff/mollie/tips/${t.id}/retry`, f)).status));
  run(`UPDATE mollie_accounts SET can_receive = 0 WHERE user_id = ?`, fId);
  let r = await call('POST', `/staff/mollie/tips/${t.id}/retry`, 'KEY');
  assert.equal(r.body.status, 'pending'); assert.match(r.body.lastError, /Mollie-Konto/);
  run(`UPDATE mollie_accounts SET can_receive = 1 WHERE user_id = ?`, fId);
  r = await call('POST', `/staff/mollie/tips/${t.id}/retry`, 'KEY');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.status, 'created');
  assert.equal(tipRoutes(oid).length, 1); assert.equal(tipRoutes(oid)[0].amountCents, 200);
  // Ab Tag 60 nach der Zahlung: Warnung (wie beim Kurier-Anteil)
  run(`UPDATE order_tips SET route_status = 'pending', paid_at = ? WHERE id = ?`, now() - 61 * 86_400_000, t.id);
  assert.equal((await call('GET', '/staff/mollie/queue', 'KEY')).body.routes.find((x: any) => x.kind === 'tip' && x.orderId === oid).warn, true);
  run(`UPDATE order_tips SET route_status = 'created' WHERE id = ?`, t.id);
});

test('Testanbieter: Trinkgeld sofort und ohne Mollie (wie bisher)', async () => {
  const { config } = await import('../src/config.ts');
  const oid = await booked('Lampe'); await deliver(oid); await settle();
  const before = config.paymentProvider;
  (config as any).paymentProvider = 'test';
  try {
    const r = await giveTip(oid, 3);
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.tip.amount, 3); assert.equal(r.body.tip.test, true);
    assert.equal(tipRow(oid).provider, 'test'); assert.equal(tipRow(oid).route_status, null);
  } finally { (config as any).paymentProvider = before; }
});
