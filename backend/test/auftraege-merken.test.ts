/* Aufträge merken (savedjobs.ts, Bestandsaufnahme P1-3) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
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
test('Kurier merkt sich einen Auftrag, sieht ihn unter Gemerkt, nach dem Storno verschwindet er', async () => {
  const c = await verifiedCustomer('merk@kunde.de');
  const d = await verifiedDriver('merk@kurier.de', 'Mia');
  const other = await verifiedDriver('merk2@kurier.de', 'Max');
  const o = (await call('POST', '/orders', c.token, order)).body;
  assert.ok(o.id, JSON.stringify(o));
  let r = await call('POST', `/driver/saved/${o.id}`, d.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('POST', `/driver/saved/${o.id}`, d.token);
  assert.equal(r.status, 200, 'zweimal merken schadet nicht');
  assert.deepEqual(ids((await call('GET', '/driver/saved', d.token)).body), [o.id]);
  assert.deepEqual(ids((await call('GET', '/driver/saved', other.token)).body), [], 'nur für den eigenen Kurier');
  assert.equal((await call('POST', `/driver/saved/${o.id}`, c.token)).status, 403, 'Kunden merken nichts');
  r = await call('DELETE', `/driver/saved/${o.id}`, d.token);
  assert.equal(r.body.saved, false);
  assert.deepEqual(ids((await call('GET', '/driver/saved', d.token)).body), []);
  await call('POST', `/driver/saved/${o.id}`, d.token);
  const exp = (await call('GET', '/me/export', d.token)).body;
  assert.equal(exp.gemerkteAuftraege[0].auftrag, o.id, 'steht in der Datenauskunft');
  r = await call('POST', `/orders/${o.id}/cancel`, c.token, { reason: 'no_offer' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(ids((await call('GET', '/driver/saved', d.token)).body), [], 'nicht mehr offen = weg');
  assert.equal((await call('POST', `/driver/saved/${o.id}`, d.token)).status, 409);
});
