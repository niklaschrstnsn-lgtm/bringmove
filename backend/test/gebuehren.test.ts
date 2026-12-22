/* Zahlungsmodell (Eigentümer 21.12.2026, letzte Fassung): Kunde zahlt Lieferpreis + 2,99 € Servicegebühr, Kurier erhält Lieferpreis − 8 %,
 * Trinkgeld 100 %. Der Satz wird bei Bestätigung je Auftrag festgeschrieben. Die übrigen Tests laufen mit PLATFORM_FEE_PERCENT=10 und
 * 2 € Gebühr (package.json), weil ihre Beträge damit gerechnet sind – hier gelten die Standardwerte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
delete process.env.PLATFORM_FEE_PERCENT; // Standard aus config.ts
delete process.env.SERVICE_FEE_CENTS; // 2,99 €
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { config } = await import('../src/config.ts');
const { one } = await import('../src/db.ts');

const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return res.json().id as string;
}
let n = 0;
async function register(role: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email: `geb${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${2000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function customer() {
  const c = await register('customer', 'Kim');
  const r = await call('POST', '/me/phone/send-code', c.token, {});
  await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  return c;
}
async function courier() {
  const d = await register('driver', 'Kai'); const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const base = () => ({ title: 'Kommode', category: 'Möbel', size: 'M', pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 1), slot: '12:00–14:00' });

async function bookAndDeliver(c: { token: string }, d: { token: string }, price: number, beforeDelivery?: () => void) {
  const oid = (await call('POST', '/orders', c.token, base())).body.id as string;
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('GET', `/orders/${oid}/offers`, c.token);
  assert.equal(r.body[0].price, Math.round(price * 100 + 299) / 100, 'Kunde sieht Lieferpreis + 2,99 €');
  r = await call('POST', `/orders/${oid}/offers/${r.body[0].id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  beforeDelivery?.();
  const { pickup_code } = one('SELECT pickup_code FROM orders WHERE id = ?', oid)!;
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token);
  r = await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: pickup_code, photoIds: [await upload(d.token), await upload(d.token)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/orders/${oid}/arrive-dropoff`, d.token);
  const code = (await call('POST', `/orders/${oid}/reveal-code`, c.token)).body.deliveryCode;
  r = await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code, photoIds: [await upload(d.token), await upload(d.token)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return oid;
}

test('8 % vom Lieferpreis, 2,99 € Servicegebühr, Kurier erhält 92 %', async () => {
  assert.equal(config.platformFeePercent, 8);
  assert.deepEqual((await call('GET', '/meta')).body.fees, { serviceFee: 2.99, commissionPercent: 8 });
  const c = await customer(), d = await courier();
  const oid = await bookAndDeliver(c, d, 50);
  const o = one('SELECT price_cents, service_cents, fee_percent, fee_cents, driver_earning_cents FROM orders WHERE id = ?', oid)!;
  assert.deepEqual({ ...o }, { price_cents: 5000, service_cents: 299, fee_percent: 8, fee_cents: 400, driver_earning_cents: 4600 });
  const pay = one('SELECT amount_cents FROM payments WHERE order_id = ?', oid)!;
  assert.equal(pay.amount_cents, 5299, 'Kunde zahlt Lieferpreis + Servicegebühr');
  const rc = (await call('GET', `/orders/${oid}/receipt`, d.token)).body;
  assert.equal(rc.feePercent, 8); assert.equal(rc.fee, 4); assert.equal(rc.net, 46);
});

test('Satz bleibt je Auftrag fest, auch wenn er sich nach der Buchung ändert', async () => {
  const c = await customer(), d = await courier();
  const oid = await bookAndDeliver(c, d, 40, () => { config.platformFeePercent = 15; });
  try {
    const o = one('SELECT fee_percent, fee_cents, driver_earning_cents FROM orders WHERE id = ?', oid)!;
    assert.deepEqual({ ...o }, { fee_percent: 8, fee_cents: 320, driver_earning_cents: 3680 });
  } finally { config.platformFeePercent = 8; }
});

test('Trinkgeld nach der Lieferung: einmal, 1–50 €, 100 % an den Kurier, Verdienst unverändert', async () => {
  const c = await customer(), d = await courier();
  const oid = await bookAndDeliver(c, d, 30);
  assert.equal((await call('POST', `/orders/${oid}/tip`, c.token, { amount: 60 })).body.error, 'validation');
  assert.equal((await call('POST', `/orders/${oid}/tip`, d.token, { amount: 5 })).status, 403, 'nur der Kunde');
  const r = await call('POST', `/orders/${oid}/tip`, c.token, { amount: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.tip.amount, 5);
  assert.equal((await call('POST', `/orders/${oid}/tip`, c.token, { amount: 5 })).body.error, 'tip_exists');
  const o = one('SELECT driver_earning_cents FROM orders WHERE id = ?', oid)!;
  assert.equal(o.driver_earning_cents, 2760, 'Trinkgeld ändert den Verdienst aus dem Lieferpreis nicht');
  const e = (await call('GET', '/driver/earnings', d.token)).body;
  assert.equal(e.tips.total, 5);
  assert.equal((await call('GET', `/orders/${oid}`, d.token)).body.tip.amount, 5);
  assert.equal((await call('GET', `/orders/${oid}/receipt`, c.token)).body.tip, 5);
});

test('Mollie ohne erreichbaren Zugang: Buchen scheitert, kein Rückfall auf Testgeld', async () => {
  const c = await customer(), d = await courier();
  const oid = (await call('POST', '/orders', c.token, base())).body.id;
  await call('POST', `/orders/${oid}/offer`, d.token, { price: 40 });
  const f = (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  config.paymentProvider = 'mollie';
  try {
    const r = await call('POST', `/orders/${oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true });
    // Ohne Schlüssel erreicht die Bezahlseite Mollie nicht (502) – nie eine Testzahlung, nie eine Bestätigung
    assert.ok([502, 503].includes(r.status), String(r.status)); assert.equal(r.body.error, 'payment_unavailable');
    assert.equal(one('SELECT status FROM orders WHERE id = ?', oid)!.status, 'open');
    assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', oid)!.n, 0);
  } finally { config.paymentProvider = 'test'; }
});
