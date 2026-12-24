/* Buchungssperre bis zum Start (booking.ts): nur freigegebene Konten fragen an, bieten an und buchen – und nur untereinander */
import { execFileSync } from 'node:child_process';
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
const { config } = await import('../src/config.ts');
const { all, one, run } = await import('../src/db.ts');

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

const { notifyNearby } = await import('../src/area.ts');
/** Sperre an, nur diese Adressen dürfen */
async function locked(emails: string[], fn: () => Promise<void>) {
  const before = [config.bookings, config.bookingEmails] as const;
  config.bookings = false; config.bookingEmails = emails;
  try { await fn(); } finally { [config.bookings, config.bookingEmails] = before; }
}
const n = (sql: string, ...p: any[]) => Number(one(sql, ...p)!.n);

test('Buchungssperre: Fremde sehen sich um, freigegebene Konten buchen nur untereinander', async () => {
  const kim = await verifiedCustomer('kim@kunde.de'), fremd = await verifiedCustomer('fremd@kunde.de');
  const kai = await verifiedDriver('kai@fahrer.de', 'Kai'), neu = await verifiedDriver('neu@fahrer.de', 'Neu');
  for (const d of [kai, neu]) await call('POST', '/driver/online', d.token, { online: true });
  assert.equal((await call('GET', '/meta')).body.booking, true, 'ohne Sperre offen');
  const old = (await call('POST', '/orders', fremd.token, { ...order, title: 'Alte Anfrage' })).body.id; // von vor der Sperre
  const oldOffer = (await call('POST', `/orders/${old}/offer`, neu.token, { price: 30, helpers: 0, carryTo: 'home' })).status;
  assert.equal(oldOffer, 200);

  await locked(['kim@kunde.de', 'kai@fahrer.de'], async () => {
    assert.equal((await call('GET', '/meta')).body.booking, false);
    for (const [u, ok] of [[kim, true], [kai, true], [fremd, false], [neu, false]] as const) assert.equal((await call('GET', '/me', u.token)).body.booking, ok);

    // Fremde: anfragen, anbieten und buchen geht nicht, umsehen und zurückziehen schon
    const before = n('SELECT COUNT(*) n FROM orders');
    let r = await call('POST', '/orders', fremd.token, order);
    assert.deepEqual([r.status, r.body.error], [403, 'booking_closed']); assert.equal(n('SELECT COUNT(*) n FROM orders'), before, 'nichts angelegt');
    const offer = one('SELECT id FROM offers WHERE order_id = ?', old)!.id;
    r = await call('POST', `/orders/${old}/offers/${offer}/accept`, fremd.token, { withdrawalConsent: true });
    assert.equal(r.body.error, 'booking_closed'); assert.equal(one('SELECT status FROM orders WHERE id = ?', old)!.status, 'open');
    assert.equal((await call('GET', '/driver/market', neu.token)).status, 200, 'Aufträge ansehen');
    assert.equal((await call('DELETE', `/orders/${old}/offer`, neu.token)).status, 200, 'zurückziehen bleibt möglich');
    assert.equal((await call('POST', `/orders/${old}/offer`, neu.token, { price: 30, helpers: 0, carryTo: 'home' })).body.error, 'booking_closed');
    // Freigegebener Kurier, aber fremder Kunde
    assert.equal((await call('POST', `/orders/${old}/offer`, kai.token, { price: 30, helpers: 0, carryTo: 'home' })).body.error, 'booking_closed_other');

    // Freigegeben: ganzer Weg; fremde Kuriere bekommen keine Meldung und können nicht anbieten
    r = await call('POST', '/orders', kim.token, order); assert.equal(r.status, 200, JSON.stringify(r.body));
    const oid = r.body.id;
    notifyNearby(one('SELECT * FROM orders WHERE id = ?', oid)!, 'new');
    const told = new Set(all(`SELECT user_id FROM notifications WHERE type = 'new_request' AND data LIKE ?`, `%${oid}%`).map(x => x.user_id));
    assert.equal(told.has(kai.id), true); assert.equal(told.has(neu.id), false);
    assert.equal((await call('POST', `/orders/${oid}/offer`, neu.token, { price: 20, helpers: 0, carryTo: 'home' })).body.error, 'booking_closed');
    assert.equal((await call('POST', `/orders/${oid}/offer`, kai.token, { price: 25, helpers: 0, carryTo: 'home' })).status, 200);
    const mine = one('SELECT id FROM offers WHERE order_id = ?', oid)!.id;
    r = await call('POST', `/orders/${oid}/offers/${mine}/accept`, kim.token, { withdrawalConsent: true });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(one('SELECT status FROM orders WHERE id = ?', oid)!.status, 'confirmed');
    // Gebuchtes läuft weiter, auch wenn das Konto nicht mehr freigegeben ist
    config.bookingEmails = [];
    assert.equal((await call('GET', `/orders/${oid}`, kim.token)).status, 200);
    assert.equal((await call('POST', `/orders/${oid}/cancel`, kim.token, {})).status, 200, 'stornieren geht immer');
  });
  // Ohne bestätigte E-Mail-Adresse keine Freigabe
  await locked(['kim@kunde.de'], async () => {
    run('UPDATE users SET email_verified = 0 WHERE id = ?', kim.id);
    const { bookingFor } = await import('../src/booking.ts'); assert.equal(bookingFor(kim.id), false);
    run('UPDATE users SET email_verified = 1 WHERE id = ?', kim.id); assert.equal(bookingFor(kim.id), true);
  });
});

test('Buchungssperre: Festpreis-Angebote', async () => {
  const kim = await verifiedCustomer('kim2@kunde.de'), kai = await verifiedDriver('kai2@fahrer.de', 'Kai');
  const lid = (await call('POST', '/driver/listings', kai.token, { ...listingBase, ...(await photos(kai.token)) })).body.id;
  const direct = { ...order, listingId: lid, withdrawalConsent: true };
  await locked(['kim2@kunde.de'], async () => {
    assert.equal((await call('GET', `/listings/${lid}`)).status, 200, 'ansehen geht');
    assert.equal((await call('POST', '/orders', kim.token, direct)).body.error, 'booking_closed_other', 'Kurier nicht freigegeben');
  });
  const r = await call('POST', '/orders', kim.token, direct); assert.equal(r.status, 200, JSON.stringify(r.body));
  await locked(['kim2@kunde.de'], async () => { assert.equal((await call('POST', `/orders/${r.body.id}/direct/accept`, kai.token)).body.error, 'booking_closed'); });
  await locked(['kai2@fahrer.de'], async () => { assert.equal((await call('POST', `/orders/${r.body.id}/direct/accept`, kai.token)).body.error, 'booking_closed_other'); });
  await locked(['kim2@kunde.de', 'kai2@fahrer.de'], async () => { assert.equal((await call('POST', `/orders/${r.body.id}/direct/accept`, kai.token)).status, 200); });
});

test('Buchungssperre: im Live-Betrieb an, bis BOOKINGS=open steht', () => {
  const src = `const { config } = await import('./src/config.ts'); console.log(config.bookings + ' ' + config.bookingEmails.join('|'));`;
  const out = (env: Record<string, string>) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { cwd: join(import.meta.dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), PAYOUT_ENCRYPTION_KEY: 'y'.repeat(40), ...env } as any, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  assert.equal(out({}), 'false'); assert.equal(out({ BOOKINGS: 'ja' }), 'false', 'nur genau „open“ öffnet'); assert.equal(out({ BOOKINGS: 'open' }), 'true');
  assert.equal(out({ PHONE_EXEMPT_EMAILS: 'A@test.de', SHOPS_PREVIEW_EMAILS: 'b@test.de', BOOKING_EMAILS: 'c@test.de; d@test.de' }), 'false c@test.de|d@test.de|b@test.de|a@test.de');
  assert.equal(out({ NODE_ENV: 'development' }), 'true');
});
