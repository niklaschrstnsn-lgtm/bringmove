/* Testaufträge (testorders.ts): markiert oder von einem Testkonto bestellt – nur Kuriere mit Testkonto sehen sie */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
process.env.TESTER_EMAILS = 'tester-kurier@test.de, tester-kunde@test.de';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { createStaff } = await import('../src/staff.ts');
const { one } = await import('../src/db.ts');
const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const PW = 'Sicher!Passwort1';
async function register(role: string, email: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${1000000 + Math.floor(Math.random() * 8999999)}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function verifiedDriver(email: string, first: string, vehicleType = 'Transporter') {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType, vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  return d;
}
async function verifiedCustomer(email: string) {
  const c = await register('customer', email, 'Kira');
  let r = await call('POST', '/me/phone/send-code', c.token, {});
  r = await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  r = await call('POST', '/me/identity', c.token, { photoIds: [await upload(c.token), await upload(c.token)] });
  assert.equal(r.body.identityStatus, 'verified');
  return c;
}
const order = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00' };
const ids = (list: any[]) => list.map(o => o.id);
createStaff({ email: 'team-test@test.de', password: PW, firstName: 'Te', lastName: 'Am', role: 'support' });
const staff = async () => (await app.inject({ method: 'POST', url: '/api/staff/login', payload: { email: 'team-test@test.de', password: PW } })).json().token as string;
const notes = (uid: string) => one(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND type = 'new_request'`, uid)!.n as number;

test('Testauftrag: vom Team markiert, nur Testkuriere sehen ihn', async () => {
  const c = await verifiedCustomer('echt@kunde.de');
  const normal = await verifiedDriver('normal@kurier.de', 'Nora');
  const tester = await verifiedDriver('tester-kurier@test.de', 'Theo');
  await call('POST', '/driver/online', normal.token, { online: true }); await call('POST', '/driver/online', tester.token, { online: true });
  const o = (await call('POST', '/orders', c.token, { ...order, title: 'TEST – bitte nicht annehmen' })).body;
  assert.ok(o.id, JSON.stringify(o));
  assert.ok(ids((await call('GET', '/driver/market', normal.token)).body).includes(o.id), 'ohne Markierung sehen ihn alle');

  const t = await staff();
  let r = await app.inject({ method: 'POST', url: `/api/staff/orders/${o.id}/test`, payload: { test: true }, headers: { authorization: `Bearer ${t}` } });
  assert.equal(r.statusCode, 200, r.body);
  assert.ok(!ids((await call('GET', '/driver/market', normal.token)).body).includes(o.id), 'normaler Kurier sieht ihn nicht mehr');
  assert.ok(!ids((await call('GET', '/driver/market/others?all=1', normal.token)).body).includes(o.id), 'auch nicht unter „Weitere Aufträge“');
  assert.ok(!ids((await call('GET', '/driver/market?all=1', normal.token)).body).includes(o.id), 'auch nicht bei „Alle Aufträge“');
  assert.equal((await call('GET', `/orders/${o.id}`, normal.token)).status, 404, 'auch nicht über die Adresse');
  assert.ok(ids((await call('GET', '/driver/market', tester.token)).body).includes(o.id), 'Testkurier sieht ihn');
  assert.equal((await call('GET', `/orders/${o.id}`, c.token)).body.test, true, 'Kunde sieht den Hinweis');
  const detail = (await app.inject({ method: 'GET', url: `/api/staff/orders/${o.id}`, headers: { authorization: `Bearer ${t}` } })).json();
  assert.equal(detail.test.by, 'team');

  r = await app.inject({ method: 'POST', url: `/api/staff/orders/${o.id}/test`, payload: { test: false }, headers: { authorization: `Bearer ${t}` } });
  assert.equal(r.json().test, null);
  assert.ok(ids((await call('GET', '/driver/market', normal.token)).body).includes(o.id), 'nach dem Entfernen wieder für alle');
});

test('Testauftrag: Bestellung eines Testkontos meldet sich nur bei Testkurieren', async () => {
  const c = await verifiedCustomer('tester-kunde@test.de');
  const normal = await verifiedDriver('normal2@kurier.de', 'Nils');
  const tester = await verifiedDriver('tester2@kurier.de', 'Tina');
  await call('POST', '/driver/online', normal.token, { online: true });
  const before = notes(normal.id);
  const o = (await call('POST', '/orders', c.token, { ...order, title: 'Probe' })).body;
  assert.equal(notes(normal.id), before, 'keine Meldung an normale Kuriere');
  assert.ok(!ids((await call('GET', '/driver/market', normal.token)).body).includes(o.id));
  assert.ok(!ids((await call('GET', '/driver/market', tester.token)).body).includes(o.id), 'tester2 steht nicht in TESTER_EMAILS');
  assert.equal((await call('GET', `/orders/${o.id}`, c.token)).body.test, true);
  const t = await staff();
  const detail = (await app.inject({ method: 'GET', url: `/api/staff/orders/${o.id}`, headers: { authorization: `Bearer ${t}` } })).json();
  assert.equal(detail.test.by, 'account');
});

test('Testauftrag: Markieren nur mit Recht für Aufträge', async () => {
  const r = await app.inject({ method: 'POST', url: '/api/staff/orders/x/test', payload: { test: true } });
  assert.equal(r.statusCode, 401);
});
