/* Kuriere ohne Gewerbe (Preisdeckel), Widerrufshinweis beim Buchen, Nutzer melden (21.12.2026) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
process.env.PRIVATE_CAP_CENTS_PER_KM = '100'; // im Test 1 €/km, damit der Deckel im Stadtgebiet über 5 € liegt (Standard: 35 Cent)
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
async function _unused2(email: string, first: string) {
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

/** Fahrer mit Transportarten anmelden: mit Auto (Fahrzeugklasse) oder ohne (nur Ausweis + Selfie) */
async function modeDriver(email: string, first: string, modes: string[], vehicleType = 'Transporter') {
  const d = await register('driver', email, first); const t = d.token;
  const car = modes.includes('car');
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', modes,
    ...(car ? { vehicleType, vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)] } : {}),
    idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const day = addDays(berlinDate(), 2);
const base = { category: 'Sonstiges', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64283', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', date: day };
let slotN = 0;
const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
async function ask(c: string, o: Record<string, any>) {
  const r = await call('POST', '/orders', c, { ...base, slot: SLOTS[slotN++ % SLOTS.length], ...o });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body;
}

/** Kurier mit Angabe zum Gewerbe (none = ohne Gewerbe in Eigenverantwortung) */
async function tradeDriver(email: string, first: string, trade: 'none' | 'later') {
  const d = await register('driver', email, first); const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', modes: ['car'], vehicleType: 'Transporter', vehiclePlate: 'DA-BM 1',
    licensePhotoIds: [await upload(t), await upload(t)], idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}

test('Preisdeckel: Kurier ohne Gewerbe höchstens X €/km (mind. 5 €), mit Gewerbe frei', async () => {
  const meta = (await call('GET', '/meta')).body;
  assert.deepEqual(meta.fees, { serviceFee: 2, commissionPercent: 10 });
  assert.deepEqual(meta.privateCap, { perKm: 1, min: 5 });
  const c = await verifiedCustomer('deckel@kunde.de');
  const privat = await tradeDriver('privat@kurier.de', 'Pia', 'none');
  const gewerbe = await tradeDriver('gewerbe@kurier.de', 'Gero', 'later');
  const far = await ask(c.token, { title: 'Kommode', size: 'M', pickupZip: '64291', dropZip: '64319' }); // Arheilgen → Pfungstadt, gut 10 km
  const hint = (await call('GET', `/orders/${far.id}`, privat.token)).body.priceHint;
  assert.ok(hint.cap > 8 && hint.cap < 20, JSON.stringify(hint));
  assert.equal(hint.floor, 5);
  assert.ok(hint.max <= hint.cap);
  const tooHigh = await call('POST', `/orders/${far.id}/offer`, privat.token, { price: hint.cap + 1 });
  assert.equal(tooHigh.body.error, 'price_cap');
  assert.equal((await call('POST', `/orders/${far.id}/offer`, privat.token, { price: hint.cap })).status, 200);
  // Mindestpreis gilt für Kuriere ohne Gewerbe nicht (sonst läge er über dem Deckel), 5 € sind das Minimum
  const near = await ask(c.token, { title: 'Lampe', size: 'S', dropZip: '64283' }); // gleiche PLZ → 1 km gerechnet
  assert.equal((await call('GET', `/orders/${near.id}`, privat.token)).body.priceHint.cap, 5);
  assert.equal((await call('POST', `/orders/${near.id}/offer`, privat.token, { price: 5 })).status, 200);
  // Mit Gewerbe: kein Deckel
  const g = (await call('GET', `/orders/${far.id}`, gewerbe.token)).body.priceHint;
  assert.equal(g.cap, null);
  assert.equal((await call('POST', `/orders/${far.id}/offer`, gewerbe.token, { price: 120 })).status, 200);
  // Festpreis-Angebote nur mit Gewerbe
  assert.equal((await call('POST', '/driver/listings', privat.token, { title: 'Transporter', description: 'Möbel', price: 40, maxSize: 'L', helpers: 0, zips: 'all', driverPhotoId: await upload(privat.token), vehiclePhotoId: await upload(privat.token) })).body.error, 'trade_required');
});

test('Buchen nur mit Zustimmung zum Widerrufshinweis; Zeitpunkt wird gespeichert', async () => {
  const { one } = await import('../src/db.ts');
  const c = await verifiedCustomer('widerruf@kunde.de');
  const d = await tradeDriver('widerruf@kurier.de', 'Wim', 'later');
  const o = await ask(c.token, { title: 'Regal', size: 'M', dropZip: '64285' });
  assert.equal((await call('POST', `/orders/${o.id}/offer`, d.token, { price: 40 })).status, 200);
  const offer = (await call('GET', `/orders/${o.id}/offers`, c.token)).body[0];
  assert.equal((await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, {})).body.error, 'withdrawal_consent');
  assert.equal((await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: 'ja' })).body.error, 'withdrawal_consent');
  assert.equal((await call('GET', `/orders/${o.id}`, c.token)).body.status, 'open');
  const ok = await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(ok.body.status, 'confirmed', JSON.stringify(ok.body));
  assert.ok(one('SELECT withdrawal_consent_at t FROM orders WHERE id = ?', o.id)!.t > 0);
});

test('Nutzer melden: vom Profil oder aus einem Auftrag (nur Beteiligte), nicht sich selbst', async () => {
  const c = await verifiedCustomer('melden@kunde.de');
  const d = await tradeDriver('melden@kurier.de', 'Mona', 'later');
  const fremd = await verifiedCustomer('fremd@kunde.de');
  assert.equal((await call('POST', `/users/${c.id}/report`, c.token, { reason: 'other' })).body.error, 'validation');
  assert.equal((await call('POST', `/users/${d.id}/report`, c.token, { reason: 'quatsch' })).body.error, 'validation');
  const o = await ask(c.token, { title: 'Sessel', size: 'M', dropZip: '64285' });
  assert.equal((await call('POST', `/users/${d.id}/report`, fremd.token, { reason: 'fraud', orderId: o.id })).status, 403);
  const r = await call('POST', `/users/${d.id}/report`, c.token, { reason: 'fraud', details: 'Wollte Vorkasse per PayPal' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await call('POST', `/users/${d.id}/report`, c.token, { reason: 'fraud' })).body.duplicate, true);
});
