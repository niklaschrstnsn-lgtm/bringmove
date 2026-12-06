import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, insertDeliveredOrder, TEST_ACCOUNTS, TEST_PASSWORD: DEMO_PASSWORD } = await import('./fixtures.ts');
const { createStaff } = await import('../src/staff.ts');
const { one, run } = await import('../src/db.ts');

const app = await buildApp();
createTestAccounts();
const [KUNDE, FAHRER] = [TEST_ACCOUNTS[0].email, TEST_ACCOUNTS[1].email];
insertDeliveredOrder(testAccountId(0), testAccountId(1), { title: 'Kommode', priceCents: 3500, stars: 5, comment: 'Sehr sorgfältig und pünktlich.', daysAgo: 2 });
insertDeliveredOrder(testAccountId(0), testAccountId(2), { title: 'Regal', priceCents: 2500, stars: 4, daysAgo: 5 });
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
const PW = 'Sicher!Passwort1';
createStaff({ email: 'mod@bringmove.de', password: PW, firstName: 'Mo', lastName: 'Derator', role: 'support' });
createStaff({ email: 'boss@bringmove.de', password: PW, firstName: 'Bo', lastName: 'Ss', role: 'admin' });
const login = async (email: string, pw = PW) => (await call('POST', email.endsWith('@bringmove.de') ? '/staff/login' : '/auth/login', undefined, { email, password: pw })).body.token as string;

test('Moderation: Bewertungstext ausblenden, Stern-Bewertung bleibt', async () => {
  const mod = await login('mod@bringmove.de');
  let r = await call('GET', '/staff/reviews', mod);
  const rv = r.body.find((x: any) => x.comment === 'Sehr sorgfältig und pünktlich.'); assert.ok(rv);
  const jonasId = rv.about.id;
  const niklas = await login(KUNDE, DEMO_PASSWORD);
  const before = (await call('GET', `/drivers/${jonasId}/reviews`, niklas)).body;
  assert.ok(JSON.stringify(before).includes('Sehr sorgfältig'));
  assert.equal((await call('POST', `/staff/reviews/${rv.orderId}/customer/hide`, mod, {})).status, 400, 'Grund ist Pflicht');
  assert.equal((await call('POST', `/staff/reviews/${rv.orderId}/customer/hide`, mod, { reason: 'Enthält persönliche Daten' })).status, 200);
  const after = (await call('GET', `/drivers/${jonasId}/reviews`, niklas)).body;
  assert.ok(!JSON.stringify(after).includes('Sehr sorgfältig'));
  assert.equal(JSON.stringify(after.rating ?? null), JSON.stringify(before.rating ?? null), 'Sterne zählen weiter');
  assert.equal((await call('GET', '/staff/reviews?filter=hidden', mod)).body.length, 1);
  await call('POST', `/staff/reviews/${rv.orderId}/customer/show`, mod, {});
  assert.ok(JSON.stringify((await call('GET', `/drivers/${jonasId}/reviews`, niklas)).body).includes('Sehr sorgfältig'));
});

test('Konto sperren: nur Administration, nicht bei laufender Fahrt, Sitzungen enden, Login gesperrt', async () => {
  const mod = await login('mod@bringmove.de'), boss = await login('boss@bringmove.de');
  const anna = one(`SELECT id FROM users WHERE email = ?`, KUNDE)!.id;
  const annaToken = await login(KUNDE, DEMO_PASSWORD);
  assert.equal((await call('POST', `/staff/users/${anna}/block`, mod, { reason: 'Missbrauch des Chats' })).status, 403);
  // laufende Fahrt verhindert die Sperre
  const active = one(`SELECT id, status FROM orders WHERE customer_id = ? AND status IN ('confirmed','at_pickup','in_transit','at_dropoff')`, anna);
  if (active) {
    assert.equal((await call('POST', `/staff/users/${anna}/block`, boss, { reason: 'Missbrauch des Chats' })).body.error, 'active_ride');
    run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE customer_id = ? AND status IN ('confirmed','at_pickup','in_transit','at_dropoff')`, Date.now(), anna);
  }
  assert.equal((await call('POST', `/staff/users/${anna}/block`, boss, { reason: 'Missbrauch des Chats' })).status, 200);
  assert.equal((await call('GET', '/me', annaToken)).status, 401, 'Sitzung beendet');
  {
    const r = await call('POST', '/auth/login', undefined, { email: KUNDE, password: DEMO_PASSWORD });
    assert.equal(r.status, 403); assert.equal(r.body.error, 'blocked');
  }
  assert.equal((await call('GET', `/staff/users/${anna}`, boss)).body.blocked.reason, 'Missbrauch des Chats');
  await call('POST', `/staff/users/${anna}/block`, boss, { blocked: false });
  assert.equal((await call('POST', '/auth/login', undefined, { email: KUNDE, password: DEMO_PASSWORD })).status, 200);
  const actions = (await call('GET', '/staff/audit', boss)).body.map((a: any) => a.action);
  assert.ok(actions.includes('Konto gesperrt') && actions.includes('Konto entsperrt'));
});

test('Statistik: Summen passen zu den Aufträgen, nur ab Administration', async () => {
  const mod = await login('mod@bringmove.de'), boss = await login('boss@bringmove.de');
  assert.equal((await call('GET', '/staff/stats', mod)).status, 403);
  const r = await call('GET', '/staff/stats?days=30', boss);
  assert.equal(r.status, 200); assert.equal(r.body.series.length, 30);
  const since = Date.now() - 30 * 86400_000;
  const exp = one(`SELECT COUNT(*) n, COALESCE(SUM(price_cents), 0) s FROM orders WHERE status = 'delivered' AND delivered_at >= ?`, since)!;
  assert.equal(r.body.totals.delivered, exp.n);
  assert.equal(Math.round(r.body.totals.revenue * 100), exp.s);
  assert.ok(r.body.totals.delivered > 0, 'Testdaten enthalten Fahrten');
});
