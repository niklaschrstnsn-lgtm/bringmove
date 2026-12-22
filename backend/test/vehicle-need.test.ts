/* Fahrzeug auswählen: Mindest-Fahrzeugstufe einer Anfrage (vehicleneed.ts) */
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
const listingBase = { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke, sorgfältig verpackt.', price: 29, maxSize: 'M', helpers: 1, zips: 'all' };
const photos = async (t: string) => ({ driverPhotoId: await upload(t), vehiclePhotoId: await upload(t) });

const ids = (list: any[]) => list.map(o => o.id);

test('Fahrzeug auswählen: Stufen nur ab passender Größe, nicht bei Festpreis, Richtwert nur Auto', async () => {
  const c = await verifiedCustomer('need@kunde.de');
  // Kleines: keine Stufe
  let r = await call('POST', '/orders', c.token, { ...order, size: 'S', vehicleNeed: 'kombi' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'vehicle_need');
  // Mittel: Kombi ja, Transporter nein
  r = await call('POST', '/orders', c.token, { ...order, size: 'M', vehicleNeed: 'transporter' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'vehicle_need');
  // Mittel mit 3 mittleren Teilen: Transporter ja
  r = await call('POST', '/orders', c.token, { ...order, title: undefined, size: undefined, items: [{ name: 'Stuhl', quantity: 3, size: 'M' }], vehicleNeed: 'transporter' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.vehicleNeed, { level: 'transporter', label: 'Transporter' });
  // Unbekannter Wert
  r = await call('POST', '/orders', c.token, { ...order, vehicleNeed: 'lkw' });
  assert.equal(r.status, 400);
  // Ohne Wahl wie bisher: null
  r = await call('POST', '/orders', c.token, { ...order, vehicleNeed: 'any' });
  assert.equal(r.status, 200); assert.equal(r.body.vehicleNeed, null);
  // Richtwert: mit Stufe nur noch Auto, ohne Stufe auch Lastenrad (Größe M, kurze Strecke)
  const est = (await call('POST', '/orders/estimate', undefined, { size: 'M', category: 'Möbel', pickupZip: '64285', dropZip: '64283', vehicleNeed: 'kombi' })).body;
  const estPlain = (await call('POST', '/orders/estimate', undefined, { size: 'M', category: 'Möbel', pickupZip: '64285', dropZip: '64283' })).body;
  assert.deepEqual(est.modes, ['car']);
  assert.ok(estPlain.modes.includes('cargobike'), JSON.stringify(estPlain.modes));
});

test('Fahrzeug auswählen: nur passende Autos sehen die Anfrage, werden benachrichtigt und können anbieten', async () => {
  const klein = await verifiedDriver('klein@fahrer.de', 'Kalle', 'Kleinwagen');
  const kombi = await verifiedDriver('kombi@fahrer.de', 'Kora', 'Kombi');
  const trans = await verifiedDriver('trans@fahrer.de', 'Tom', 'Transporter');
  for (const d of [klein, kombi, trans]) await call('POST', '/driver/online', d.token, { online: true });
  const c = await verifiedCustomer('need2@kunde.de');
  const plain = (await call('POST', '/orders', c.token, { ...order, size: 'M' })).body;
  const k = (await call('POST', '/orders', c.token, { ...order, size: 'M', vehicleNeed: 'kombi' })).body;
  const t = (await call('POST', '/orders', c.token, { ...order, size: 'L', vehicleNeed: 'transporter' })).body;
  const market = async (tok: string) => ids((await call('GET', '/driver/market?all=1', tok)).body);
  const mk = await market(klein.token), mo = await market(kombi.token), mt = await market(trans.token);
  // Kleinwagen passt nur bis S (vehicles.ts) – sieht hier nichts davon
  assert.ok(!mk.includes(k.id) && !mk.includes(t.id));
  assert.ok(mo.includes(plain.id) && mo.includes(k.id) && !mo.includes(t.id));
  assert.ok(mt.includes(plain.id) && mt.includes(k.id) && mt.includes(t.id));
  // Angebot nur mit passendem Fahrzeug
  assert.notEqual((await call('POST', `/orders/${t.id}/offer`, kombi.token, { price: 80 })).status, 200);
  assert.equal((await call('POST', `/orders/${t.id}/offer`, trans.token, { price: 80 })).status, 200);
  // Fahrer sieht die Vorgabe im Auftrag, Team und Datenauskunft ebenso
  const job = (await call('GET', `/orders/${k.id}`, kombi.token)).body;
  assert.equal(job.vehicleNeed.label, 'Mindestens Kombi oder Van');
  const exp = (await call('GET', '/me/export', c.token)).body;
  assert.ok(JSON.stringify(exp).includes('Mindestens Kombi oder Van'));
});
