/* Sofort-Transport: 2-Stunden-Fenster, 15 Minuten für Angebote, 8–20 Uhr (express.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate, slotEnd } = await import('../src/domain.ts');
// Feste Uhr: Date.now wird je Test auf eine Berliner Uhrzeit von heute gestellt
const realNow = Date.now;
let T = realNow();
Date.now = () => T;
const at = (hhmm: string) => slotEnd(berlinDate(realNow()), `00:00–${hhmm}`) + (Number(hhmm.slice(3, 5)) || 0) * 60_000;
const MIN = 60_000;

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
const express = { ...order, express: true, date: undefined, slot: undefined };

test('Sofort-Transport: nur zwischen 8 und 20 Uhr, Fenster 2 Stunden, nicht mit Festpreis', async () => {
  T = at('09:00');
  const c = await verifiedCustomer('sofort@kunde.de');
  T = at('07:30');
  let r = await call('POST', '/orders', c.token, express);
  assert.equal(r.status, 400); assert.equal(r.body.error, 'express_closed');
  T = at('18:01');
  r = await call('POST', '/orders', c.token, express);
  assert.equal(r.status, 400); assert.equal(r.body.error, 'express_closed');
  T = at('18:00');
  r = await call('POST', '/orders', c.token, express);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.window.label, 'Sofort · heute bis 20:00 Uhr');
  assert.equal(r.body.window.slot, '18:00–20:00');
  T = at('10:40');
  r = await call('POST', '/orders', c.token, express);
  assert.equal(r.status, 200);
  assert.equal(r.body.window.slot, '12:00–14:00');
  assert.equal(r.body.express.offerLabel, 'Angebote bis 10:55 Uhr');
  assert.equal(r.body.express.offersOpen, true);
  // Mit Festpreis-Angebot nicht möglich
  r = await call('POST', '/orders', c.token, { ...express, listingId: 'l_x' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'express_direct');
  // Normale Anfrage unverändert
  r = await call('POST', '/orders', c.token, order);
  assert.equal(r.status, 200); assert.equal(r.body.express, null);
});

test('Sofort-Transport: Kuriere werden benachrichtigt, 15 Minuten Angebotsfrist, ohne Angebot endet die Anfrage', async () => {
  T = at('11:00');
  const d = await verifiedDriver('sofort@fahrer.de', 'Sina');
  const c = await verifiedCustomer('sofort2@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  const a = (await call('POST', '/orders', c.token, express)).body;
  const b = (await call('POST', '/orders', c.token, { ...express, title: 'Kleiner Schrank' })).body;
  const notes = (await call('GET', '/notifications', d.token)).body;
  const list = Array.isArray(notes) ? notes : notes.items ?? notes.list ?? [];
  assert.ok(list.some((n: any) => String(n.title).startsWith('Sofort-Transport in deiner Nähe')), JSON.stringify(list).slice(0, 300));
  assert.ok(ids((await call('GET', '/driver/market?all=1', d.token)).body).includes(a.id));
  // Angebot innerhalb der Frist für b
  T = at('11:10');
  assert.equal((await call('POST', `/orders/${b.id}/offer`, d.token, { price: 40 })).status, 200);
  // Nach 15 Minuten: kein neues Angebot, a ohne Angebot ist beendet, b mit Angebot bleibt offen
  T = at('11:16');
  const late = await call('POST', `/orders/${a.id}/offer`, d.token, { price: 40 });
  assert.equal(late.status, 409);
  assert.ok(!ids((await call('GET', '/driver/market?all=1', d.token)).body).includes(a.id));
  assert.equal((await call('GET', `/orders/${a.id}`, c.token)).body.status, 'expired');
  const cn = (await call('GET', '/notifications', c.token)).body;
  assert.ok(JSON.stringify(cn).includes('Kein Sofort-Kurier gefunden'));
  assert.equal((await call('GET', `/orders/${b.id}`, c.token)).body.status, 'open');
  // Annehmen geht im Fenster
  const offers = (await call('GET', `/orders/${b.id}/offers`, c.token)).body;
  const acc = await call('POST', `/orders/${b.id}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  // Datenauskunft enthält die Sofort-Angabe
  const exp = (await call('GET', '/me/export', c.token)).body;
  assert.ok(JSON.stringify(exp).includes('Sofort · heute bis 13:00 Uhr'));
});

test('Sofort-Transport: nach dem 2-Stunden-Fenster kein Annehmen mehr', async () => {
  T = at('12:00');
  const d = await verifiedDriver('sofort3@fahrer.de', 'Sven');
  const c = await verifiedCustomer('sofort3@kunde.de');
  await call('POST', '/driver/online', d.token, { online: true });
  const o = (await call('POST', '/orders', c.token, express)).body;
  T = at('12:05');
  assert.equal((await call('POST', `/orders/${o.id}/offer`, d.token, { price: 40 })).status, 200);
  T = at('14:01');
  assert.equal((await call('GET', `/orders/${o.id}`, c.token)).body.status, 'open'); // noch nicht abgeräumt
  const offers = (await call('GET', `/orders/${o.id}/offers`, c.token)).body;
  const acc = await call('POST', `/orders/${o.id}/offers/${offers[0]?.id ?? 'x'}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(acc.status, 409);
  await call('GET', '/driver/market?all=1', d.token);
  assert.equal((await call('GET', `/orders/${o.id}`, c.token)).body.status, 'expired');
});
