/* Mollie-Grundlage (Eigentümer 22.12.2026, Schritt 1 + 2): Schlüssel-Trennung, „Testzahlung“ am test_-Schlüssel,
 * Startprüfung, Sperre ohne Auszahlungskonto, Migration und Attrappe. Kein Netz, kein echtes Mollie. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEST_KEY = 'test_' + 'A'.repeat(30);
const LIVE_KEY = 'live_' + 'B'.repeat(30);
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
process.env.PAYMENT_PROVIDER = 'mollie';
process.env.MOLLIE_API_KEY = TEST_KEY;
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, run, now } = await import('../src/db.ts');
const M = await import('../src/mollie.ts');
const { createMollieFake } = await import('../src/mollie-fake.ts');
const { realPayouts } = await import('../src/payouts.ts');
const shared = createMollieFake(); M.useMollieTransport(shared.transport); // nie echtes Mollie in Tests
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1);
const driverId = one('SELECT id FROM users WHERE email = ?', TEST_ACCOUNTS[1].email)!.id as string;
await call('POST', '/driver/online', f, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const newOrder = async (title: string) => (await call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[2] })).body;

test('Modus kommt nur aus dem Schlüssel', () => {
  assert.equal(M.mollieMode(TEST_KEY), 'test');
  assert.equal(M.mollieMode(LIVE_KEY), 'live');
  assert.equal(M.mollieMode(''), 'off');
  assert.equal(M.mollieMode('test_kurz'), 'off');
  assert.equal(M.mollieMode('sk_test_' + 'A'.repeat(30)), 'off');
});

test('Startprüfung: fail-closed bei unbekanntem Anbieter, falschem Format und Live-Schlüssel ohne geöffnete Sperre', () => {
  assert.equal(M.paymentConfigProblem({ provider: 'test', apiKey: '' }, false), null);
  assert.equal(M.paymentConfigProblem({ provider: 'mollie', apiKey: TEST_KEY }, false), null);
  assert.match(M.paymentConfigProblem({ provider: 'paypal', apiKey: '' }, false)!, /unbekannt/);
  assert.match(M.paymentConfigProblem({ provider: 'mollie', apiKey: '' }, false)!, /fehlt/);
  assert.match(M.paymentConfigProblem({ provider: 'mollie', apiKey: 'irgendwas' }, false)!, /Format/);
  assert.match(M.paymentConfigProblem({ provider: 'mollie', apiKey: LIVE_KEY }, false)!, /Echtgeld-Sperre/);
  // Auch ein „liegender“ Live-Schlüssel beim Testanbieter startet nicht
  assert.match(M.paymentConfigProblem({ provider: 'test', apiKey: LIVE_KEY }, false)!, /Echtgeld-Sperre/);
  assert.equal(M.paymentConfigProblem({ provider: 'mollie', apiKey: LIVE_KEY }, true), null);
  assert.equal(realPayouts.open, false, 'Die Echtgeld-Sperre bleibt im Code geschlossen');
});

test('„Testzahlung“ bleibt mit Mollie-Testschlüssel sichtbar, fällt nur mit Live-Schlüssel weg', () => {
  assert.equal(meta.paymentTest, true);
  assert.equal(M.paymentIsTest('mollie', TEST_KEY), true);
  assert.equal(M.paymentIsTest('mollie', LIVE_KEY), false);
  assert.equal(M.paymentIsTest('test', LIVE_KEY), true);
  assert.equal(M.paymentIsTest('stripe', ''), false);
});

test('Beträge: Cent ↔ Mollie exakt, nie gerundet', () => {
  assert.deepEqual(M.eur(5299), { currency: 'EUR', value: '52.99' });
  assert.deepEqual(M.eur(5), { currency: 'EUR', value: '0.05' });
  assert.equal(M.cents({ currency: 'EUR', value: '52.99' }), 5299);
  assert.throws(() => M.eur(1.5)); assert.throws(() => M.eur(-1));
  assert.throws(() => M.cents({ currency: 'EUR', value: '1.5' }));
  assert.throws(() => M.cents({ currency: 'USD', value: '1.00' }));
});

test('Mit Mollie: kein Angebot und keine Festpreis-Angebote ohne fertiges Auszahlungskonto', async () => {
  const o = await newOrder('Regal ohne Konto');
  let r = await call('POST', `/orders/${o.id}/offer`, f, { price: 30 });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'payout_account_required');
  r = await call('POST', '/driver/listings', f, {});
  assert.equal(r.status, 409); assert.equal(r.body.error, 'payout_account_required');
  // Konto angelegt, aber noch in Prüfung → weiter gesperrt, mit eigenem Text
  run(`INSERT INTO mollie_accounts (user_id, organization_id, onboarding_status, can_receive, test, created_at, updated_at) VALUES (?, 'org_test1', 'in-review', 0, 1, ?, ?)`, driverId, now(), now());
  r = await call('POST', `/orders/${o.id}/offer`, f, { price: 30 });
  assert.equal(r.status, 409); assert.match(r.body.message, /noch nicht fertig geprüft/);
  // Fertig geprüft → Angebot geht; Buchen führt zur Bezahlseite (Schritt 4), nie Rückfall auf Testgeld
  run(`UPDATE mollie_accounts SET onboarding_status = 'completed', can_receive = 1 WHERE user_id = ?`, driverId);
  r = await call('POST', `/orders/${o.id}/offer`, f, { price: 30 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  r = await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true });
  assert.equal(r.status, 200); assert.match(r.body.checkoutUrl, /mollie\.com\/checkout/);
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', o.id)!.n, 0);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'open');
});

test('Migration: Tabellen und Spalten für Mollie sind da', () => {
  const cols = (t: string) => (one(`SELECT group_concat(name) c FROM pragma_table_info('${t}')`)!.c as string).split(',');
  for (const c of ['mollie_status', 'checkout_url', 'expires_at', 'webhook_at']) assert.ok(cols('payments').includes(c), c);
  for (const c of ['provider_ref', 'provider_status', 'reverse_routing']) assert.ok(cols('order_refunds').includes(c), c);
  for (const c of ['provider', 'provider_ref', 'mollie_status', 'checkout_url']) assert.ok(cols('order_tips').includes(c), c);
  for (const t of ['mollie_accounts', 'payment_routes', 'mollie_webhooks']) assert.ok(one('SELECT 1 FROM sqlite_master WHERE type = ? AND name = ?', 'table', t), t);
  assert.ok(one(`SELECT 1 FROM schema_migrations WHERE id = '2026-12-22-03-mollie-grundlage'`));
});

test('Kontolöschung entfernt die Mollie-Zugangsdaten, Datenauskunft nennt das Konto', async () => {
  run(`UPDATE mollie_accounts SET access_token_enc = 'x', refresh_token_enc = 'y' WHERE user_id = ?`, driverId);
  const ex = (await call('GET', '/me/export', f)).body;
  assert.equal(JSON.stringify(ex).includes('org_test1'), true);
  const r = await call('DELETE', '/me', f, { password: TEST_PASSWORD });
  assert.ok(r.status === 200 || r.status === 204, JSON.stringify(r.body));
  const a = one('SELECT access_token_enc, refresh_token_enc FROM mollie_accounts WHERE user_id = ?', driverId)!;
  assert.equal(a.access_token_enc, null); assert.equal(a.refresh_token_enc, null);
});

test('Attrappe: Zahlung, Idempotenz, Weiterleitung erst nach „paid“, Erstattung mit Rückholung, Störungen', async () => {
  const fake = createMollieFake();
  M.useMollieTransport(fake.transport);
  try {
    const body = { amountCents: 3299, description: 'BringMove Auftrag', redirectUrl: 'http://localhost/app/zahlung', webhookUrl: 'http://localhost/api/mollie/webhook', metadata: { orderId: 'o1' } };
    const p = await M.molliePayments.create(body, 'pay:1');
    assert.equal(p.status, 'open'); assert.ok(p._links?.checkout?.href);
    assert.equal((await M.molliePayments.create(body, 'pay:1')).id, p.id, 'gleicher Schlüssel → dieselbe Zahlung');
    await assert.rejects(M.molliePayments.create({ ...body, amountCents: 1 }, 'pay:1'), (e: any) => e.status === 422);
    // Weiterleitung vor der Zahlung → 404 wie bei Mollie
    fake.addOrganization('org_k', true); fake.addOrganization('org_offen', false);
    await assert.rejects(M.molliePayments.route(p.id, { amountCents: 2760, organizationId: 'org_k', description: 'Kurier' }, 'rt:1'), (e: any) => e.status === 404 && !e.retryable);
    fake.setStatus(p.id, 'paid');
    assert.equal((await M.molliePayments.get(p.id)).status, 'paid');
    await assert.rejects(M.molliePayments.route(p.id, { amountCents: 100, organizationId: 'org_offen', description: 'x' }, 'rt:2'), (e: any) => e.status === 404);
    const r = await M.molliePayments.route(p.id, { amountCents: 2760, organizationId: 'org_k', description: 'Kurier' }, 'rt:3');
    assert.ok(r.id.startsWith('rt_'));
    await assert.rejects(M.molliePayments.route(p.id, { amountCents: 600, organizationId: 'org_k', description: 'zu viel' }, 'rt:4'), (e: any) => e.status === 422);
    const rf = await M.molliePayments.refund(p.id, { amountCents: 3299, description: 'Storno', reverseRouting: true }, 're:1');
    assert.ok(rf.id.startsWith('re_'));
    assert.equal(fake.routes[0].reversedCents, 2760);
    // Störungen: Netz und 5xx dürfen wiederholt werden, 4xx nicht
    fake.failNext(0, 503, 429);
    await assert.rejects(M.molliePayments.get(p.id), (e: any) => e.status === 0 && e.retryable);
    await assert.rejects(M.molliePayments.get(p.id), (e: any) => e.status === 503 && e.retryable);
    await assert.rejects(M.molliePayments.get(p.id), (e: any) => e.status === 429 && e.retryable);
    assert.equal((await M.molliePayments.get(p.id)).id, p.id);
    // Jede schreibende Anfrage trägt einen Idempotency-Key
    assert.ok(fake.calls.filter(c => c.method === 'POST').every(c => !!c.idempotencyKey));
  } finally { M.useMollieTransport(shared.transport); }
});

test('Server startet mit Live-Schlüssel nicht (Echtgeld-Sperre geschlossen)', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server.ts'], {
    cwd: join(import.meta.dirname, '..'), timeout: 30000, encoding: 'utf8',
    env: { ...process.env, NODE_TEST_CONTEXT: '', DB_PATH: ':memory:', PORT: '0', PAYMENT_PROVIDER: 'mollie', MOLLIE_API_KEY: LIVE_KEY },
  });
  assert.equal(r.status, 1, r.stderr || r.stdout);
  assert.match(r.stderr, /Abbruch: MOLLIE_API_KEY ist ein Live-Schlüssel/);
});
