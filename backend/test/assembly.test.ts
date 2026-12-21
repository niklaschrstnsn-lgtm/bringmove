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
  assert.equal(r.status, 200, JSON.stringify(r.body)); return { token: r.body.token as string, id: r.body.user.id as string };
}
async function verifiedDriver(email: string, first: string) {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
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
const listingBase = { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke, sorgfältig verpackt.', price: 29, maxSize: 'M', helpers: 1, zips: 'all' };
const photos = async (t: string) => ({ driverPhotoId: await upload(t), vehiclePhotoId: await upload(t) });

test('Montage-Service: nur Möbel, Preisempfehlung und Mindestpreis steigen, Fahrer sieht es, nicht bei Festpreis', async () => {
  const d = await verifiedDriver('montage@fahrer.de', 'Monti');
  const c = await verifiedCustomer('montage@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  assert.equal((await call('POST', '/orders', c.token, { ...order, category: 'Elektrogeräte', assembly: 'both' })).body.error, 'assembly_category');
  assert.equal((await call('POST', '/orders', c.token, { ...order, assembly: 'kaputt' })).status, 400);
  const plain = (await call('POST', '/orders', c.token, { ...order, title: 'Ohne Montage' })).body;
  const r = await call('POST', '/orders', c.token, { ...order, title: 'Kleiderschrank', assembly: 'both' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.assembly, { kind: 'both', label: 'Abbau und Aufbau' });
  assert.equal(plain.assembly, null);
  const job = (await call('GET', `/orders/${r.body.id}`, d.token)).body;
  const jobPlain = (await call('GET', `/orders/${plain.id}`, d.token)).body;
  assert.equal(job.assembly.label, 'Abbau und Aufbau');
  assert.equal(job.priceHint.min, jobPlain.priceHint.min + 30); assert.equal(job.priceHint.floor, jobPlain.priceHint.floor + 16);
  assert.equal((await call('POST', `/orders/${r.body.id}/offer`, d.token, { price: jobPlain.priceHint.floor })).body.error, 'price_too_low');
  const notes = (await call('GET', '/notifications', d.token)).body.map((n: any) => n.body).join('|');
  assert.match(notes, /Kleiderschrank · mit Montage/);
  // Festpreis-Angebote enthalten keine Montage
  const lid = (await call('POST', '/driver/listings', d.token, { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke.', price: 29, maxSize: 'M', helpers: 1, zips: 'all', driverPhotoId: await upload(d.token), vehiclePhotoId: await upload(d.token) })).body.id;
  assert.equal((await call('POST', '/orders', c.token, { ...order, withdrawalConsent: true, listingId: lid, assembly: 'assemble', slot: '12:00–14:00' })).body.error, 'listing_assembly');
  assert.equal((await call('GET', '/me/export', c.token)).body.auftraegeAlsKunde.find((o: any) => o.gegenstand === 'Kleiderschrank').montage, 'both');
});

test('E-Mail bestätigen ohne Mailversand (Entwicklung): Link-Token kommt direkt zurück', async () => {
  const c = await register('customer', 'mailtest@kunde.de', 'Mia');
  assert.equal((await call('GET', '/me', c.token)).body.emailVerified, false);
  const r = await call('POST', '/me/email/send-verification', c.token, {});
  assert.ok(r.body.devToken, JSON.stringify(r.body));
  assert.equal((await call('POST', '/auth/email/verify', undefined, { token: r.body.devToken })).status, 200);
  assert.equal((await call('GET', '/me', c.token)).body.emailVerified, true);
});
