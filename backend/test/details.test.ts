/* Anfrage verfeinern: Zusatzangaben und wer sie wann sieht (details.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { one } = await import('../src/db.ts');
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
const listingBase = { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke, sorgfältig verpackt.', price: 29, maxSize: 'M', helpers: 1, zips: 'all' };
const photos = async (t: string) => ({ driverPhotoId: await upload(t), vehiclePhotoId: await upload(t) });


const details = { furnitureType: 'Kommode', fragile: true, packed: true, pickupPlace: 'flat', dropPlace: 'other', dropPlaceNote: 'Garage im Hof',
  pickupAccess: 'Hinterhaus, Klingel unten links', dropAccess: 'Tor-Code am Telefon erfragen', dropContactName: 'Moritz Nachbar', dropContactPhone: '0151 22223333' };

test('Anfrage verfeinern: Prüfungen, Sichtbarkeit vor und nach der Buchung, Datenauskunft', async () => {
  const c = await verifiedCustomer('fein@kunde.de');
  let r = await call('POST', '/orders', c.token, { ...order, category: 'Sonstiges', details: { furnitureType: 'Sofa' } });
  assert.equal(r.status, 400, 'Möbel-Art nur bei Möbeln');
  r = await call('POST', '/orders', c.token, { ...order, details: { dropPlace: 'other' } });
  assert.equal(r.body.error, 'drop_place_note');
  r = await call('POST', '/orders', c.token, { ...order, details: { pickupPlace: 'dach' } });
  assert.equal(r.status, 400);
  r = await call('POST', '/orders', c.token, { ...order, details: { dropContactName: 'Moritz', dropContactPhone: '12' } });
  assert.equal(r.body.error, 'drop_contact_phone');
  // Leere Angaben = keine Zeile
  r = await call('POST', '/orders', c.token, { ...order, details: { fragile: false } });
  assert.equal(r.status, 200); assert.equal(r.body.details, null);
  r = await call('POST', '/orders', c.token, { ...order, details });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const oid = r.body.id;
  assert.equal(r.body.details.dropPlace.note, 'Garage im Hof');
  assert.equal(r.body.details.dropContact.name, 'Moritz Nachbar');
  assert.deepEqual(r.body.detailTags, ['Kommode', 'zerbrechlich', 'gut verpackt']);

  // Kurier vor der Buchung: Art, Haken, Übergabeort – keine Zugangshinweise, kein Ansprechpartner
  const d = await verifiedDriver('fein@fahrer.de', 'Finn');
  await call('POST', '/driver/online', d.token, { online: true });
  const before = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.equal(before.details.furnitureType, 'Kommode'); assert.equal(before.details.dropPlace.label, 'Anderer Übergabeort');
  assert.equal(before.details.pickupAccess, null); assert.equal(before.details.dropAccess, null); assert.equal(before.details.dropContact, null); assert.equal(before.details.dropPlace.note, null);
  assert.ok(!JSON.stringify(before).includes('Hinterhaus') && !JSON.stringify(before).includes('22223333'));
  // Nach der Buchung: Zugang Abholung ja, Lieferseite noch nicht
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 30 })).status, 200);
  const offers = (await call('GET', `/orders/${oid}/offers`, c.token)).body;
  assert.equal((await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  const after = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.equal(after.details.pickupAccess, 'Hinterhaus, Klingel unten links');
  assert.equal(after.details.dropAccess, null); assert.equal(after.details.dropContact, null);
  // Datenauskunft des Kunden
  const exp = (await call('GET', '/me/export', c.token)).body;
  assert.ok(JSON.stringify(exp).includes('Tor-Code am Telefon erfragen'));
  // Konto löschen entfernt die Zusatzangaben (Ansprechpartner = Daten Dritter)
  const x = await verifiedCustomer('fein2@kunde.de');
  const o2 = (await call('POST', '/orders', x.token, { ...order, details })).body.id;
  assert.equal((await call('POST', `/orders/${o2}/cancel`, x.token, { reason: 'Test' })).status, 200);
  const del = await call('DELETE', '/me', x.token);
  assert.equal(del.status, 200, JSON.stringify(del.body));
  assert.equal(one('SELECT 1 FROM order_details WHERE order_id = ?', o2), undefined);
});
