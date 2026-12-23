/* Gründe beim Stornieren: freiwillig beim Kunden (nur Team sieht sie), Kurier ohne Gesundheitsangaben, Statistik, Datenauskunft, Löschen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { customerReason, driverReason } = await import('../src/cancelreasons.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const app = await buildApp();
createTestAccounts();
const PW = 'Sicher!Passwort1';
async function call(method: string, url: string, token?: string, payload?: any) {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.json() };
}
createStaff({ email: 'chef@team.de', password: PW, firstName: 'Che', lastName: 'Fin', role: 'owner' });
const chef = (await call('POST', '/staff/login', undefined, { email: 'chef@team.de', password: PW })).body.token as string;
const idx = (role: string) => TEST_ACCOUNTS.findIndex(a => a.kind === role);
const token = async (role: string) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[idx(role)].email, password: TEST_PASSWORD })).body.token as string;
const c = await token('customer'), d = await token('driver');
assert.equal((await call('POST', '/driver/online', d, { online: true })).status, 200);
const base = { title: 'Regal', category: 'Möbel', size: 'M', value: 60, pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 2), slot: '12:00–14:00' };
const create = async () => { const r = await call('POST', '/orders', c, base); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id as string; };
async function book(oid: string) {
  const offer = await call('POST', `/orders/${oid}/offer`, d, { price: 30 });
  assert.equal(offer.status, 200, JSON.stringify(offer.body));
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  const r = await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true });
  assert.equal(r.body.status, 'confirmed', JSON.stringify(r.body));
}

test('Kunde: Grund ist freiwillig, nur aus der Liste, und bleibt beim Team', async () => {
  const ohne = await create();
  assert.equal((await call('POST', `/orders/${ohne}/cancel`, c)).body.status, 'cancelled', 'ohne Angabe wie bisher');
  assert.equal(one('SELECT COUNT(*) n FROM order_cancellations WHERE order_id = ?', ohne)!.n, 0);

  for (const bad of ['quatsch', 'constructor', 'vehicle', { a: 1 }]) assert.equal(customerReason(bad), null, 'unbekannt = keine Angabe');
  const oid = await create();
  await book(oid);
  const r = await call('POST', `/orders/${oid}/cancel`, c, { reason: 'seller' });
  assert.equal(r.body.status, 'cancelled');
  const seen = JSON.stringify([(await call('GET', `/orders/${oid}`, d)).body, (await call('GET', '/driver/history', d)).body, (await call('GET', '/notifications', d)).body]);
  assert.doesNotMatch(seen, /Verkäufer hat abgesagt|"seller"/, 'Kurier erfährt den Grund nicht');
  const s = (await call('GET', `/staff/orders/${oid}`, chef)).body;
  assert.deepEqual(s.cancelReasons.map((x: any) => [x.by, x.label]), [['customer', 'Verkäufer hat abgesagt']]);
  assert.equal(one('SELECT booked FROM order_cancellations WHERE order_id = ?', oid)!.booked, 1);
});

test('Kurier: Grund steht im Verlauf, Krankheit wird nie gespeichert oder gezeigt', async () => {
  assert.equal(driverReason('Krankheit / Notfall'), 'personal'); assert.equal(driverReason('Fahrzeug defekt'), 'vehicle');
  assert.equal(driverReason('Rücken kaputt'), 'other'); assert.equal(driverReason(''), null); assert.equal(driverReason('toString'), 'other');
  const oid = await create();
  await book(oid);
  assert.equal((await call('POST', `/orders/${oid}/driver-cancel`, d, { reason: 'Krankheit / Notfall' })).body.status, 'open'); // älterer App-Stand
  const o = (await call('GET', `/orders/${oid}`, c)).body;
  assert.ok(o.events.some((e: any) => /hat storniert \(Persönlicher Grund\) – Anfrage wieder offen/.test(e.text)), JSON.stringify(o.events));
  assert.doesNotMatch(JSON.stringify([all('SELECT * FROM order_cancellations'), all('SELECT text FROM order_events')]), /krank/i);
  // Anfrage war wieder offen, der Kunde zieht sie später zurück: beide Gründe bleiben beim Auftrag
  await call('POST', `/orders/${oid}/cancel`, c, { reason: 'solved' });
  assert.deepEqual((await call('GET', `/staff/orders/${oid}`, chef)).body.cancelReasons.map((x: any) => x.label), ['Persönlicher Grund', 'Anders gelöst']);
});

test('Statistik, Datenauskunft und Löschen mit dem Konto', async () => {
  const st = (await call('GET', '/staff/stats?days=7', chef)).body.cancelReasons;
  assert.deepEqual(st.customer.map((x: any) => [x.label, x.count]).sort(), [['Anders gelöst', 1], ['Verkäufer hat abgesagt', 1]]);
  assert.deepEqual(st.driver, [{ label: 'Persönlicher Grund', count: 1 }]); assert.equal(st.customerNone, 1);
  const kunde = (await call('GET', '/me/export', c)).body, kurier = (await call('GET', '/me/export', d)).body;
  assert.deepEqual(kunde.stornogruende.map((x: any) => x.grund), ['Verkäufer hat abgesagt', 'Anders gelöst']);
  assert.deepEqual(kurier.stornogruende.map((x: any) => x.grund), ['Persönlicher Grund']);
  assert.doesNotMatch(JSON.stringify(kurier), /Verkäufer hat abgesagt|Anders gelöst/, 'fremde Gründe stehen nicht in der Auskunft');
  const uid = testAccountId(idx('customer'));
  const del = await call('DELETE', '/me', c, { password: TEST_PASSWORD });
  assert.equal(del.status, 200, JSON.stringify(del.body));
  assert.equal(one('SELECT COUNT(*) n FROM order_cancellations WHERE user_id = ?', uid)!.n, 0);
  assert.equal(one('SELECT COUNT(*) n FROM order_cancellations')!.n, 1, 'Angabe des Kuriers bleibt');
  run('DELETE FROM order_cancellations');
});
