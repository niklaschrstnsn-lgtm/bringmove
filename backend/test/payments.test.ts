import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts: ensureOwnerAccounts, TEST_ACCOUNTS: OWNER_ACCOUNTS, TEST_PASSWORD: OWNER_PASSWORD } = await import('./fixtures.ts');
const { one } = await import('../src/db.ts');
const app = await buildApp();
ensureOwnerAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string;
}
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: OWNER_ACCOUNTS[i].email, password: OWNER_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1);
await call('POST', '/driver/online', f, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
async function confirmedOrder(title: string, price = 20) {
  const o = (await call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] })).body;
  await call('POST', `/orders/${o.id}/offer`, f, { price });
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  return (await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true })).body;
}

test('Testzahlung: vorgemerkt bei Annahme, freigegeben bei Storno durch Kunde oder Fahrer', async () => {
  let o = await confirmedOrder('Stuhl A');
  assert.equal(o.payment.status, 'authorized'); assert.equal(o.payment.test, true);
  assert.equal(o.payment.amount * 100, one('SELECT price_cents + service_cents s FROM orders WHERE id = ?', o.id)!.s);
  o = (await call('POST', `/orders/${o.id}/cancel`, k)).body;
  assert.equal(o.payment.status, 'released');
  o = await confirmedOrder('Stuhl B');
  await call('POST', `/orders/${o.id}/driver-cancel`, f, { reason: 'Panne' });
  assert.equal((await call('GET', `/orders/${o.id}`, k)).body.payment.status, 'released', 'Fahrer-Storno gibt frei');
});

test('Testzahlung: Einzug bei Übergabe, Verdienst erst danach, Erstattung durch Support (Verantwortung ungeklärt) lässt Verdienst unverändert', async () => {
  const o = await confirmedOrder('Kommode', 30);
  assert.equal((await call('GET', '/driver/earnings', f)).body.available, 0);
  await call('POST', `/orders/${o.id}/arrive-pickup`, f, { early: true });
  const code = one('SELECT pickup_code, delivery_code FROM orders WHERE id = ?', o.id)!;
  assert.equal((await call('POST', `/orders/${o.id}/confirm-pickup`, f, { code: code.pickup_code, photoIds: [await upload(f), await upload(f)] })).status, 200);
  await call('POST', `/orders/${o.id}/arrive-dropoff`, f);
  await call('POST', `/orders/${o.id}/reveal-code`, k);
  assert.equal((await call('POST', `/orders/${o.id}/confirm-delivery`, f, { code: code.delivery_code, photoIds: [await upload(f), await upload(f)] })).status, 200);
  const after = (await call('GET', `/orders/${o.id}`, k)).body;
  assert.equal(after.payment.status, 'captured');
  assert.equal((await call('GET', '/driver/earnings', f)).body.available, 27, '30 € minus 10 % Provision');
  const receipt = (await call('GET', `/orders/${o.id}/receipt`, k)).body;
  assert.equal(receipt.payment.status, 'captured'); assert.equal(receipt.payment.test, true);
  // Support erstattet
  assert.equal((await call('POST', `/staff/payments/${o.id}/refund`, 'KEY', {})).status, 400, 'Grund ist Pflicht');
  assert.equal((await call('POST', `/staff/payments/${o.id}/refund`, 'KEY', { reason: 'Artikel beschädigt angekommen' })).status, 200);
  assert.equal((await call('GET', `/orders/${o.id}`, k)).body.payment.status, 'refunded');
  // Plan A (17.12.2026): Ohne geklärte Verantwortung des Fahrers bleibt sein Verdienst unverändert (vorher: still auf 0 gesetzt)
  assert.equal((await call('GET', '/driver/earnings', f)).body.available, 27, 'Verdienst bleibt bei ungeklärter Verantwortung');
  assert.ok((await call('GET', '/staff/payments', 'KEY')).body.some((p: any) => p.orderId === o.id && p.status === 'refunded'));
  assert.equal((await call('POST', `/staff/payments/${o.id}/refund`, 'KEY', { reason: 'nochmal erstatten' })).status, 409);
});
