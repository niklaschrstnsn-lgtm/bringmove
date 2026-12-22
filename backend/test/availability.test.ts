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

test('Verfügbarkeit: Anfragen und Markt nur zu den Zeiten des Fahrers, Abwesenheit sperrt Direktbuchung', async () => {
  const d = await verifiedDriver('zeiten@fahrer.de', 'Zeit');
  const c = await verifiedCustomer('zeiten@kunde.de');
  const tomorrow = addDays(berlinDate(), 1);
  const wd = (() => { const w = new Date(tomorrow + 'T12:00:00Z').getUTCDay(); return String(w === 0 ? 7 : w); })();

  let r = await call('GET', '/driver/availability', d.token);
  assert.equal(r.body.limited, false); assert.equal(r.body.summary, 'Immer verfügbar');
  assert.equal((await call('PATCH', '/driver/availability', d.token, { limited: true, days: {} })).body.error, 'no_times');
  assert.equal((await call('PATCH', '/driver/availability', d.token, { limited: true, days: { [wd]: ['07:00–09:00'] } })).status, 400);
  assert.equal((await call('PATCH', '/driver/availability', d.token, { limited: false, awayUntil: '2020-01-01' })).body.error, 'away_past');
  assert.equal((await call('PATCH', '/driver/availability', c.token, { limited: false })).status, 403, 'nur Fahrer');

  r = await call('PATCH', '/driver/availability', d.token, { limited: true, days: { [wd]: ['08:00–10:00'] } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.days, { [wd]: ['08:00–10:00'] });
  assert.equal((await call('GET', '/me', d.token)).body.driver.availability.limited, true);
  await call('POST', '/driver/online', d.token, { online: true });

  const fits = (await call('POST', '/orders', c.token, { ...order, title: 'Passt Kommode', slot: '08:00–10:00' })).body;
  const off = (await call('POST', '/orders', c.token, { ...order, title: 'Passt nicht Regal', slot: '14:00–16:00' })).body;
  const notes = (await call('GET', '/notifications', d.token)).body.filter((n: any) => n.type === 'new_request').map((n: any) => n.body).join('|');
  assert.match(notes, /Passt Kommode/); assert.doesNotMatch(notes, /Passt nicht Regal/);
  const market = (await call('GET', '/driver/market', d.token)).body;
  assert.ok(market.some((x: any) => x.id === fits.id)); assert.ok(!market.some((x: any) => x.id === off.id));
  const everything = (await call('GET', '/driver/market?all=1', d.token)).body;
  assert.equal(everything.find((x: any) => x.id === off.id).fitsSchedule, false);
  assert.equal((await call('POST', `/orders/${off.id}/offer`, d.token, { price: 30 })).status, 200, 'Angebot außerhalb der Zeiten bleibt möglich');

  // Festpreis-Angebot: Direktbuchung nur zu passenden Zeiten; Abwesenheit
  const lid = (await call('POST', '/driver/listings', d.token, { ...listingBase, ...(await photos(d.token)) })).body.id;
  assert.ok(lid);
  assert.equal((await call('GET', `/listings/${lid}`, c.token)).body.schedule.limited, true);
  assert.equal((await call('POST', '/orders', c.token, { ...order, withdrawalConsent: true, listingId: lid, slot: '14:00–16:00' })).body.error, 'provider_time');
  assert.equal((await call('POST', '/orders', c.token, { ...order, withdrawalConsent: true, listingId: lid, slot: '08:00–10:00' })).status, 200);
  r = await call('PATCH', '/driver/availability', d.token, { limited: false, awayFrom: tomorrow, awayUntil: addDays(tomorrow, 2) });
  assert.match(r.body.summary, /abwesend ab/);
  assert.equal((await call('GET', `/listings/${lid}`, c.token)).body.bookable, true, 'heute noch da');
  const away = await call('POST', '/orders', c.token, { ...order, withdrawalConsent: true, listingId: lid, slot: '08:00–10:00' });
  assert.equal(away.body.error, 'provider_time'); assert.match(away.body.message, /nicht da/);
  await call('PATCH', '/driver/availability', d.token, { limited: false, awayFrom: berlinDate(), awayUntil: tomorrow });
  assert.equal((await call('GET', `/listings/${lid}`, c.token)).body.bookable, false, 'heute abwesend');
  assert.ok((await call('GET', '/me/export', d.token)).body.fahrer.verfuegbarkeit.abwesendBis);
});

test('Keine Doppelbuchung: zweites Angebot im selben Zeitfenster wird zurückgezogen, nächste Fahrt zuerst', async () => {
  const d = await verifiedDriver('doppelt@fahrer.de', 'Doppel');
  const c = await verifiedCustomer('doppelt@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  const a = (await call('POST', '/orders', c.token, { ...order, title: 'Erster Tisch' })).body;
  const b = (await call('POST', '/orders', c.token, { ...order, title: 'Zweiter Tisch' })).body;
  const later = (await call('POST', '/orders', c.token, { ...order, title: 'Später Schrank', date: addDays(berlinDate(), 3) })).body;
  for (const o of [a, b, later]) assert.equal((await call('POST', `/orders/${o.id}/offer`, d.token, { price: 30 })).status, 200);
  const offerOf = async (oid: string) => (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  // Erst den späteren Termin annehmen, dann den frühen: „Meine Fahrt“ zeigt den frühen
  assert.equal((await call('POST', `/orders/${later.id}/offers/${(await offerOf(later.id)).id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  const offerB = await offerOf(b.id);
  assert.equal((await call('POST', `/orders/${a.id}/offers/${(await offerOf(a.id)).id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  assert.equal((await call('GET', `/orders/${b.id}/offers`, c.token)).body.length, 0, 'Angebot im selben Zeitfenster zurückgezogen');
  assert.equal((await call('POST', `/orders/${b.id}/offers/${offerB.id}/accept`, c.token, { withdrawalConsent: true })).body.error, 'offer_gone');
  assert.equal((await call('POST', `/orders/${b.id}/offer`, d.token, { price: 30 })).body.error, 'busy');
  const ride = (await call('GET', '/driver/ride', d.token)).body;
  assert.equal(ride.ride.title, 'Erster Tisch');
  assert.deepEqual(ride.upcoming.map((o: any) => o.title), ['Später Schrank']);
});
