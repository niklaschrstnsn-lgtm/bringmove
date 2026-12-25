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


const DEMO = { ...order, title: undefined, size: undefined };
const ITEMS = [{ name: 'Sofa', quantity: 1, size: 'L' }, { name: 'Stuhl', quantity: 3, size: 'M' }, { name: 'Umzugskarton', quantity: 2, size: 'S' }];

test('Mehrere Gegenstände: Liste prüfen, Titel und Größe automatisch, Richtwert steigt, Fahrer sieht die Liste', async () => {
  const d = await verifiedDriver('items@fahrer.de', 'Ilse');
  const c = await verifiedCustomer('items@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  // Prüfungen
  assert.equal((await call('POST', '/orders', c.token, { ...DEMO, items: 'Sofa' })).status, 400);
  assert.equal((await call('POST', '/orders', c.token, { ...DEMO, items: Array.from({ length: 11 }, () => ({ name: 'Karton', quantity: 1, size: 'S' })) })).body.error, 'items_limit');
  assert.match((await call('POST', '/orders', c.token, { ...DEMO, items: [{ name: 'Sofa', quantity: 0, size: 'L' }, ITEMS[1]] })).body.message, /Position 1: Anzahl/);
  assert.match((await call('POST', '/orders', c.token, { ...DEMO, items: [ITEMS[0], { name: 'Stuhl', quantity: 1, size: 'XXL' }] })).body.message, /Position 2: Bitte wähle eine Größe/);
  assert.equal((await call('POST', '/orders', c.token, { ...DEMO, items: [ITEMS[0], { name: 'Benzinkanister', quantity: 1, size: 'S' }] })).body.error, 'prohibited');
  assert.equal((await call('POST', '/orders', c.token, { ...DEMO, items: [ITEMS[0], { name: 'Ruf an 0151 23456789', quantity: 1, size: 'S' }] })).status, 400, 'keine Kontaktdaten in Bezeichnungen');
  // Gültige Liste
  const r = await call('POST', '/orders', c.token, { ...DEMO, items: ITEMS });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.title, 'Sofa + 5 weitere');
  assert.equal(r.body.size, 'L', 'größte Position bestimmt die Größe');
  assert.equal(r.body.items.pieces, 6);
  assert.deepEqual(r.body.items.list.map((i: any) => [i.name, i.quantity, i.size, i.pickedUp]), [['Sofa', 1, 'L', false], ['Stuhl', 3, 'M', false], ['Umzugskarton', 2, 'S', false]]);
  // Ein einzelnes Stück bleibt ein normaler Auftrag ohne Liste; bisherige Anfragen unverändert
  const single = (await call('POST', '/orders', c.token, { ...DEMO, items: [{ name: 'Sessel', quantity: 1, size: 'M' }] })).body;
  assert.equal(single.title, 'Sessel'); assert.equal(single.items, null);
  const plain = (await call('POST', '/orders', c.token, { ...order, title: 'Sofa allein', size: 'L' })).body;
  assert.equal(plain.items, null);
  assert.equal((await call('POST', '/orders', c.token, { ...DEMO, items: [{ name: 'Stuhl', quantity: 4, size: 'M' }] })).body.title, '4 × Stuhl');
  // Richtwert: 2 × M-Stuhl… je weiteres Teil (+5 € M/L, +2 € XS/S) → 3 × 5 + 2 × 2 = 19 €
  const job = (await call('GET', `/orders/${r.body.id}`, d.token)).body;
  const jobPlain = (await call('GET', `/orders/${plain.id}`, d.token)).body;
  assert.equal(job.priceHint.min, jobPlain.priceHint.min + 19);
  assert.equal(job.items.pieces, 6, 'Fahrer sieht die Liste schon im Auftragsmarkt');
  const est = (await call('POST', '/orders/estimate', undefined, { size: 'L', category: 'Möbel', pickupZip: '64285', dropZip: '64291', items: ITEMS })).body;
  const estPlain = (await call('POST', '/orders/estimate', undefined, { size: 'L', category: 'Möbel', pickupZip: '64285', dropZip: '64291' })).body;
  assert.equal(est.min, estPlain.min + 1900);
  // Konsole und Datenauskunft
  const { createStaff } = await import('../src/staff.ts');
  createStaff({ email: 'team@items.de', password: PW, firstName: 'Tea', lastName: 'M', role: 'owner' });
  const st = (await call('POST', '/staff/login', undefined, { email: 'team@items.de', password: PW })).body.token;
  const so = (await call('GET', `/staff/orders/${r.body.id}`, st)).body;
  assert.equal(so.items.pieces, 6);
  const exp = (await call('GET', '/me/export', c.token)).body.auftraegeAlsKunde.find((o: any) => o.id === r.body.id);
  assert.deepEqual(exp.gegenstaende.map((g: any) => g.anzahl), [1, 3, 2]);
});

test('Mehrere Gegenstände: Rad und Fuß nur bis zur Stückzahl-Grenze', async () => {
  const near = { category: 'Sonstiges', pickupZip: '64283', dropZip: '64283' };
  const modes = async (items?: any[]) => (await call('POST', '/orders/estimate', undefined, { ...near, size: 'XS', weight: 'light', ...(items ? { items } : {}) })).body.modes;
  assert.deepEqual(await modes(), ['car', 'cargobike', 'bike', 'foot']);
  assert.deepEqual(await modes([{ name: 'Buch', quantity: 2, size: 'XS' }]), ['car', 'cargobike', 'bike', 'foot']);
  assert.deepEqual(await modes([{ name: 'Buch', quantity: 3, size: 'XS' }]), ['car', 'cargobike', 'bike'], 'zu Fuß höchstens 2 Teile');
  assert.deepEqual(await modes([{ name: 'Buch', quantity: 4, size: 'XS' }]), ['car', 'cargobike'], 'Fahrrad höchstens 3 Teile');
  assert.deepEqual(await modes([{ name: 'Buch', quantity: 7, size: 'XS' }]), ['car'], 'Lastenrad höchstens 6 Teile');
});

test('Mehrere Gegenstände: Abholung und Übergabe erst, wenn alles abgehakt ist', async () => {
  const d = await verifiedDriver('haken@fahrer.de', 'Hanna');
  const c = await verifiedCustomer('haken@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  const oid = (await call('POST', '/orders', c.token, { ...DEMO, items: ITEMS, slot: '14:00–16:00' })).body.id;
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 60 })).status, 200);
  const offers = (await call('GET', `/orders/${oid}/offers`, c.token)).body;
  const acc = (await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true })).body;
  assert.equal(acc.status, 'confirmed', JSON.stringify(acc));
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token, { early: true });
  const ids = (await call('GET', `/orders/${oid}`, d.token)).body.items.list.map((i: any) => i.id);
  const photos2 = async () => [await upload(d.token), await upload(d.token)];
  // ohne Haken bzw. mit fehlender Position: abgelehnt, kein Code-Versuch verbraucht
  let r = await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: acc.pickupCode, photoIds: await photos2() });
  assert.equal(r.body.error, 'items_unchecked'); assert.match(r.body.message, /alle 6 Teile/);
  r = await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: acc.pickupCode, photoIds: await photos2(), checkedItems: ids.slice(0, 2) });
  assert.equal(r.body.error, 'items_unchecked');
  assert.equal((await call('GET', `/orders/${oid}`, d.token)).body.pickupAttemptsLeft, 3);
  r = await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: acc.pickupCode, photoIds: await photos2(), checkedItems: ids });
  assert.equal(r.body.status, 'in_transit', JSON.stringify(r.body));
  const after = (await call('GET', `/orders/${oid}`, c.token)).body;
  assert.ok(after.items.list.every((i: any) => i.pickedUp && !i.delivered));
  assert.ok(after.events.some((e: any) => e.text === 'Abholung bestätigt – alle 6 Teile abgehakt'));
  await call('POST', `/orders/${oid}/arrive-dropoff`, d.token);
  const pin = (await call('POST', `/orders/${oid}/reveal-code`, c.token)).body.deliveryCode;
  assert.equal((await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code: pin, photoIds: await photos2() })).body.error, 'items_unchecked');
  r = await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code: pin, photoIds: await photos2(), checkedItems: ids });
  assert.equal(r.body.status, 'delivered', JSON.stringify(r.body));
  assert.ok((await call('GET', `/orders/${oid}`, c.token)).body.items.list.every((i: any) => i.delivered));
});
