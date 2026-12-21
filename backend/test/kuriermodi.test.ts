/* Drei Kurier-Modi + Wunschpreis (Eigentümer 21.12.2026): Privat-Fahrer (Auto, Deckel), Kurier mit Kleingewerbe (frei),
 * Nachbarschaftshilfe (0 €, nur Trinkgeld). Kunde legt einen Wunschpreis fest; Kuriere nehmen ihn an oder senden ein Gegenangebot. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
process.env.PRIVATE_CAP_CENTS_PER_KM = '100'; // 1 €/km, damit der Deckel im Stadtgebiet über 5 € liegt
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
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
  const r = await call('POST', '/auth/register', undefined, { role, email: `modus${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${3000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return { token: r.body.token as string, id: r.body.user.id as string };
}
async function customer() {
  const c = await register('customer', 'Kim');
  const r = await call('POST', '/me/phone/send-code', c.token, {});
  await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  return c;
}
async function courier(trade = 'later', modes = ['car'], expect = 200) {
  const d = await register('driver', 'Kai'); const t = d.token;
  const car = modes.includes('car');
  const r = await call('POST', '/driver/onboarding', t, { trade, modes, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', ...(car ? { vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)] } : {}), idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, expect, JSON.stringify(r.body));
  if (expect !== 200) return { ...d, error: r.body.error as string };
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const base = (extra: Record<string, any> = {}) => ({ title: 'Kleines Paket', category: 'Sonstiges', size: 'S', pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 1), slot: '12:00–14:00', ...extra });

test('Modus passt zur Transportart: Privat-Fahrer nur mit Auto, Nachbarschaftshilfe nur ohne Auto', async () => {
  assert.equal((await courier('none', ['bike'], 400) as any).error, 'mode_trade');
  assert.equal((await courier('neighbor', ['car'], 400) as any).error, 'mode_trade');
  const nb = await courier('neighbor', ['foot', 'bike']);
  assert.equal((await call('PATCH', '/driver/modes', nb.token, { modes: ['car'] })).body.error, 'mode_trade');
  const pv = await courier('none', ['car']);
  assert.equal((await call('PATCH', '/driver/modes', pv.token, { modes: ['bike'] })).body.error, 'mode_trade');
  assert.equal((await call('GET', '/me', nb.token)).body.driver.trade.status, 'neighbor');
});

test('Wunschpreis: annehmen ohne Mindestpreis, Gegenangebot mit Mindestpreis, ungültige Werte', async () => {
  const c = await customer(), d = await courier('later');
  assert.equal((await call('POST', '/orders', c.token, base({ wishPrice: 3 }))).body.error, 'wish_price');
  const oid = (await call('POST', '/orders', c.token, base({ wishPrice: 6 }))).body.id;
  let r = await call('GET', `/orders/${oid}`, d.token);
  assert.equal(r.body.wishPrice, 6);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 6 })).body.error, 'price_too_low', 'Gegenangebot unter Mindestpreis');
  r = await call('POST', `/orders/${oid}/offer`, d.token, { accept: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.myOffer.price, 6); assert.equal(r.body.order.myOffer.kind, 'accept');
  r = await call('GET', `/orders/${oid}/offers`, c.token);
  assert.equal(r.body[0].price, 8); assert.equal(r.body[0].deliveryPrice, 6); assert.equal(r.body[0].kind, 'accept');
  // ohne Wunschpreis kein „Annehmen“
  const o2 = (await call('POST', '/orders', c.token, base())).body.id;
  assert.equal((await call('POST', `/orders/${o2}/offer`, d.token, { accept: true })).body.error, 'no_wish');
});

test('Privat-Fahrer: Wunschpreis über dem Deckel nur als Gegenangebot', async () => {
  const c = await customer(), d = await courier('none', ['car']);
  const oid = (await call('POST', '/orders', c.token, base({ wishPrice: 400 }))).body.id;
  const hint = (await call('GET', `/orders/${oid}`, d.token)).body.priceHint;
  assert.ok(hint.cap > 0 && hint.cap < 400);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { accept: true })).body.error, 'price_cap');
  const r = await call('POST', `/orders/${oid}/offer`, d.token, { price: hint.cap });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.myOffer.kind, 'counter');
});

test('Nachbarschaftshilfe: Angebot immer 0 €, keine Pauschale, keine Zahlung, kein Verdienst', async () => {
  const c = await customer(), d = await courier('neighbor', ['foot', 'bike']);
  await call('POST', '/driver/online', d.token, { online: true });
  const oid = (await call('POST', '/orders', c.token, base({ size: 'XS', wishPrice: 0 }))).body.id;
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price: 25 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.myOffer.price, 0); assert.equal(r.body.order.myOffer.kind, 'neighbor');
  r = await call('GET', `/orders/${oid}/offers`, c.token);
  assert.equal(r.body[0].price, 0); assert.equal(r.body[0].kind, 'neighbor');
  r = await call('POST', `/orders/${oid}/offers/${r.body[0].id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = one('SELECT price_cents, service_cents FROM orders WHERE id = ?', oid)!;
  assert.deepEqual({ ...o }, { price_cents: 0, service_cents: 0 });
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', oid)!.n, 0, 'keine Zahlung bei 0 €');
});
