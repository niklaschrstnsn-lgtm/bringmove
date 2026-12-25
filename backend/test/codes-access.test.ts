import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* Abhol- und Übergabe-Code sieht nur der Kunde des Auftrags. Kein Mitarbeiterkonto (Nur lesen, Support,
 * Administration, Inhaber) bekommt einen Code – weder über die App-Schnittstelle noch über die Konsole. */
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'test-admin-key';
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { one } = await import('../src/db.ts');
const { createTestAccounts, TEST_PASSWORD, leaks } = await import('./fixtures.ts');

const app = await buildApp();
type R = { status: number; body: any; text: string };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const headers: Record<string, string> = token === 'KEY' ? { 'x-admin-key': 'test-admin-key' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  let body: any = null; try { body = res.json(); } catch { /* kein JSON */ }
  return { status: res.statusCode, body, text: res.body };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const login = async (email: string) => { const r = await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, r.text); return r.body.token as string; };
const staffLogin = async (email: string) => { const r = await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, r.text); return r.body.token as string; };

createTestAccounts();
const c = await login('kunde@test.de'), d = await login('fahrer@test.de');
assert.equal((await call('POST', '/driver/online', d, { online: true })).status, 200);
const staff: Record<string, string> = {};
for (const role of ['viewer', 'support', 'admin', 'owner'] as const) {
  createStaff({ email: `${role}@bringmove.de`, password: TEST_PASSWORD, firstName: 'Test', lastName: role, role });
  staff[role] = await staffLogin(`${role}@bringmove.de`);
}
const customerId = one(`SELECT id FROM users WHERE email = 'kunde@test.de'`)!.id;
const driverId = one(`SELECT id FROM users WHERE email = 'fahrer@test.de'`)!.id;

let day = 0;
async function booked() {
  const r0 = await call('POST', '/orders', c, { title: 'Grauer Sessel', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1 + day++), slot: '10:00–12:00' });
  assert.equal(r0.status, 200, r0.text); const oid = r0.body.id as string;
  assert.equal((await call('POST', `/orders/${oid}/offer`, d, { price: 30 })).status, 200);
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  const r1 = await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true });
  assert.equal(r1.body.status, 'confirmed');
  // Ein Support-Fall zum Auftrag, damit auch die Ticket-Ansicht geprüft wird
  assert.equal((await call('POST', '/cases', c, { type: 'Frage', orderId: oid, description: 'Frage zur Abholung bitte' })).status, 200);
  return oid;
}

/** Alle Mitarbeiter-Wege, die Auftragsdaten zeigen – keiner darf den Code enthalten */
async function staffViews(token: string, oid: string) {
  const ticket = one('SELECT id FROM cases WHERE order_id = ?', oid);
  const urls = [`/orders/${oid}`, `/staff/orders/${oid}`, '/staff/orders', `/staff/users/${customerId}`, `/staff/users/${driverId}`, '/staff/overview', '/staff/cockpit'];
  if (ticket) urls.push(`/staff/tickets/${ticket.id}`);
  const out: { url: string; r: R }[] = [];
  for (const url of urls) out.push({ url, r: await call('GET', url, token) });
  return out;
}

test('Abholcode: nur der Kunde sieht ihn, kein Mitarbeiter und nicht der Fahrer', async () => {
  const oid = await booked();
  const own = await call('GET', `/orders/${oid}`, c);
  const code = own.body.pickupCode as string;
  assert.match(code, /^\d{6}$/);
  // Fahrer bekommt keinen Code
  const drv = await call('GET', `/orders/${oid}`, d);
  assert.equal(drv.status, 200);
  assert.equal(leaks(drv.body, code), false, 'Fahrer darf den Abholcode nicht sehen');
  for (const [role, token] of Object.entries(staff)) {
    const app = await call('GET', `/orders/${oid}`, token);
    assert.equal(app.status, 200, `${role}: ${app.text}`);
    assert.equal(app.body.pickupCode, null, `${role} darf den Abholcode nicht sehen`);
    assert.equal(app.body.deliveryCode, null);
    for (const { url, r } of await staffViews(token, oid)) assert.equal(leaks(r.body, code), false, `${role} sieht den Code über ${url}`);
  }
});

test('Übergabe-Code: nach der Freigabe nur beim Kunden, auch nach der Zustellung', async () => {
  const oid = await booked();
  const pickupCode = (await call('GET', `/orders/${oid}`, c)).body.pickupCode;
  assert.equal((await call('POST', `/orders/${oid}/arrive-pickup`, d, { early: true })).body.status, 'at_pickup');
  const photos = [await upload(d), await upload(d)];
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: photos })).status, 200);
  assert.equal((await call('POST', `/orders/${oid}/arrive-dropoff`, d)).body.status, 'at_dropoff');
  const rev = await call('POST', `/orders/${oid}/reveal-code`, c);
  const code = rev.body.deliveryCode as string;
  assert.match(code, /^\d{4}$/, 'Übergabe-Code ist 4-stellig');
  const check = async () => {
    assert.equal(leaks((await call('GET', `/orders/${oid}`, d)).body, code), false, 'Fahrer darf den Übergabe-Code nicht sehen');
    for (const [role, token] of Object.entries(staff)) {
      const r = await call('GET', `/orders/${oid}`, token);
      assert.equal(r.body.deliveryCode, null, `${role} darf den Übergabe-Code nicht sehen`);
      for (const { url, r: v } of await staffViews(token, oid)) assert.equal(leaks(v.body, code), false, `${role} sieht den Code über ${url}`);
    }
  };
  await check();
  const photos2 = [await upload(d), await upload(d)];
  assert.equal((await call('POST', `/orders/${oid}/confirm-delivery`, d, { code, photoIds: photos2 })).body.status, 'delivered');
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.deliveryCode, code, 'Kunde sieht seinen Code weiter');
  await check();
});

test('SMS-Postausgang: Nur lesen und Support haben keinen Zugriff', async () => {
  for (const role of ['viewer', 'support']) assert.equal((await call('GET', '/admin/sms', staff[role])).status, 403, role);
});
