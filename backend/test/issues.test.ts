import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts: ensureOwnerAccounts, TEST_ACCOUNTS: OWNER_ACCOUNTS, TEST_PASSWORD: OWNER_PASSWORD } = await import('./fixtures.ts');
const { one } = await import('../src/db.ts');
const app = await buildApp();
ensureOwnerAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string;
}
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: OWNER_ACCOUNTS[i].email, password: OWNER_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1);
await call('POST', '/driver/online', f, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
async function confirmedOrder(title: string, price = 20) {
  const o = (await call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] })).body;
  await call('POST', `/orders/${o.id}/offer`, f, { price });
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  return (await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true })).body;
}

test('Abholung nicht möglich: Fall entsteht, Kunde wird informiert und kann kostenlos stornieren', async () => {
  const o = await confirmedOrder('Lampe Abholung');
  await call('POST', `/orders/${o.id}/arrive-pickup`, f, { early: true });
  assert.equal((await call('POST', `/orders/${o.id}/issue`, f, { reason: 'quatsch' })).status, 400);
  assert.equal((await call('POST', `/orders/${o.id}/issue`, f, { reason: 'other', note: 'x' })).status, 400, 'Anderer Grund braucht Beschreibung');
  assert.equal((await call('POST', `/orders/${o.id}/issue`, k, { reason: 'seller_absent' })).status, 403, 'nur der Fahrer');
  const r = await call('POST', `/orders/${o.id}/issue`, f, { reason: 'seller_absent', note: 'Niemand öffnet', photoIds: [await upload(f)] });
  assert.equal(r.status, 200); assert.match(r.body.caseId, /^BM-/);
  assert.equal((await call('POST', `/orders/${o.id}/issue`, f, { reason: 'seller_absent' })).body.error, 'issue_open');
  const view = (await call('GET', `/orders/${o.id}`, k)).body;
  assert.equal(view.issue.stage, 'pickup'); assert.equal(view.issue.label, 'Verkäufer nicht angetroffen'); assert.equal(view.issue.resolved, false);
  assert.ok((await call('GET', '/notifications', k)).body.some((n: any) => n.type === 'issue'));
  assert.equal(one('SELECT type FROM cases WHERE id = ?', r.body.caseId)!.type, 'Abholung nicht möglich');
  // Storno am Abholort ist jetzt erlaubt und gibt die Zahlung frei
  const c = (await call('POST', `/orders/${o.id}/cancel`, k)).body;
  assert.equal(c.status, 'cancelled'); assert.equal(c.payment.status, 'released'); assert.equal(c.issue.resolved, true);
});

test('Abholung nicht möglich → neuer Termin: Fahrer bleibt, Status zurück auf bestätigt', async () => {
  const o = await confirmedOrder('Regal Termin');
  await call('POST', `/orders/${o.id}/arrive-pickup`, f, { early: true });
  await call('POST', `/orders/${o.id}/issue`, f, { reason: 'customer_absent' });
  const day2 = new Date(Date.now() + 2 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  assert.equal((await call('POST', `/orders/${o.id}/reschedule`, k, { date: day2, slot: 'quatsch' })).body.error, 'slot');
  assert.equal((await call('POST', `/orders/${o.id}/reschedule`, k, { date: day2, slot: meta.slots[1] })).status, 200);
  const v = (await call('GET', `/orders/${o.id}`, k)).body;
  assert.equal(v.status, 'confirmed'); assert.equal(v.window.date, day2); assert.equal(v.issue.resolved, true); assert.ok(v.driver);
  assert.ok((await call('GET', '/notifications', f)).body.some((n: any) => n.type === 'rescheduled'));
  assert.equal((await call('POST', `/orders/${o.id}/reschedule`, k, { date: day2, slot: meta.slots[1] })).status, 409, 'nur einmal pro Problem');
  // Abholung klappt danach normal
  await call('POST', `/orders/${o.id}/arrive-pickup`, f, { early: true });
  const code = one('SELECT pickup_code FROM orders WHERE id = ?', o.id)!.pickup_code;
  assert.equal((await call('POST', `/orders/${o.id}/confirm-pickup`, f, { code, photoIds: [await upload(f), await upload(f)] })).body.status, 'in_transit');
});

test('Übergabe nicht möglich → neuer Liefertermin, danach normale Übergabe; Storno nach Abholung bleibt gesperrt', async () => {
  const o = await confirmedOrder('Tisch Lieferung');
  await call('POST', `/orders/${o.id}/arrive-pickup`, f, { early: true });
  const codes = one('SELECT pickup_code, delivery_code FROM orders WHERE id = ?', o.id)!;
  await call('POST', `/orders/${o.id}/confirm-pickup`, f, { code: codes.pickup_code, photoIds: [await upload(f), await upload(f)] });
  await call('POST', `/orders/${o.id}/arrive-dropoff`, f);
  assert.equal((await call('POST', `/orders/${o.id}/issue`, f, { reason: 'customer_absent' })).status, 200);
  assert.equal((await call('POST', `/orders/${o.id}/cancel`, k)).status, 409, 'Gegenstand ist schon abgeholt');
  assert.equal(one(`SELECT priority FROM cases WHERE order_id = ? AND type = 'Übergabe nicht möglich'`, o.id)!.priority, 'high');
  const day2 = new Date(Date.now() + 2 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  await call('POST', `/orders/${o.id}/reschedule`, k, { date: day2, slot: meta.slots[4] });
  assert.equal((await call('GET', `/orders/${o.id}`, k)).body.status, 'in_transit');
  await call('POST', `/orders/${o.id}/arrive-dropoff`, f);
  await call('POST', `/orders/${o.id}/reveal-code`, k);
  assert.equal((await call('POST', `/orders/${o.id}/confirm-delivery`, f, { code: codes.delivery_code, photoIds: [await upload(f), await upload(f)] })).body.status, 'delivered');
});
