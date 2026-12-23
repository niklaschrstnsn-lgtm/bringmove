/* Grenze für private Kuriere: 250 € im Kalenderjahr, keine Höchstzahl an Fahrten (privatelimit.ts). Führerschein nur bestätigen (trade.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
delete process.env.SERVICE_FEE_CENTS; // Standard: 2,99 €
delete process.env.PLATFORM_FEE_PERCENT; // Standard: 8 %
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { confirmContact } = await import('./fixtures.ts');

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
async function register(role: string, first: string, confirmed = true) {
  const r = await call('POST', '/auth/register', undefined, { role, email: `direkt${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${3000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); if (confirmed) confirmContact(r.body.user.id); return { token: r.body.token as string, id: r.body.user.id as string };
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


/** Buchen (Angebot zu `price`), optional bis zur Übergabe */
async function book(c: { token: string }, d: { token: string }, price: number, extra = {}) {
  const oid = (await call('POST', '/orders', c.token, base(extra))).body.id as string;
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const f = (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  assert.equal(f.price, Math.round(price * 100 + 299) / 100); assert.equal(f.deliveryPrice, price);
  r = await call('POST', `/orders/${oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return oid;
}
createStaff({ email: 'chef@bringmove.de', password: 'Sicher!Passwort1', firstName: 'Clara', lastName: 'Chef', role: 'owner' });
const chef = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token as string;
const limit = async (t: string) => (await call('GET', '/me', t)).body.driver.privateLimit;
const SLOT = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
let k = 0;
const free = () => { const i = k++; return { date: addDays(berlinDate(), 1 + Math.floor(i / 6)), slot: SLOT[i % 6] }; }; // jede Buchung ein eigenes Zeitfenster
const offer = async (c: { token: string }, d: { token: string }, price: number) => { const oid = (await call('POST', '/orders', c.token, base(free()))).body.id as string; return { oid, r: await call('POST', `/orders/${oid}/offer`, d.token, { price }) }; };

test('Nur der Betrag zählt: viele kleine Fahrten sperren nicht, bei 250 € ist Schluss', async () => {
  const c = await customer(), d = await courier('none');
  let l = await limit(d.token); assert.deepEqual([l.rides, l.amount, l.maxAmount, l.reached, l.near, 'maxRides' in l], [0, 0, 250, false, false, false]);
  for (let i = 0; i < 11; i++) await book(c, d, 10, free());
  l = await limit(d.token); assert.deepEqual([l.rides, l.amount, l.reached, l.near], [11, 110, false, false], '11 Fahrten zu 10 € sind in Ordnung');
  const row = async () => (await call('GET', '/staff/verifications', chef)).body.private.limits.find((x: any) => x.id === d.id);
  assert.deepEqual([(await row()).rides, (await row()).reached], [11, false], 'viele Fahrten: nur Anzeige für das Team');
  // Mehr als der Restbetrag geht nicht, genau der Restbetrag schon
  const more = await offer(c, d, 141); assert.equal(more.r.body.error, 'private_limit_amount'); assert.match(more.r.body.message, /140,00/);
  const notes = () => all(`SELECT title FROM notifications WHERE user_id = ? AND type = 'private_limit' ORDER BY created_at, rowid`, d.id).map(x => x.title);
  await book(c, d, 90, free()); assert.equal((await limit(d.token)).near, true); assert.match(notes()[0], /Du hast noch 50,00\s€ frei/);
  const open = await offer(c, d, 30); assert.equal(open.r.status, 200);
  await book(c, d, 5, free()); assert.equal(notes().length, 1, 'Warnung nur einmal');
  await book(c, d, 45, free());
  l = await limit(d.token); assert.deepEqual([l.amount, l.reached], [250, true]); assert.equal(notes()[1], 'Grenze für dieses Jahr erreicht');
  assert.equal(one('SELECT status FROM offers WHERE order_id = ? AND driver_id = ?', open.oid, d.id)!.status, 'withdrawn', 'offenes Angebot passt nicht mehr');
  assert.equal((await offer(c, d, 5)).r.body.error, 'private_limit');
  assert.equal((await call('GET', '/driver/market', d.token)).status, 200, 'ansehen geht weiter');
});

test('Storno macht den Betrag wieder frei; Kunde erfährt nichts von der Grenze', async () => {
  const c = await customer(), d = await courier('none');
  const a = await offer(c, d, 200), b = await offer(c, d, 60); // zwei offene Angebote, zusammen zu viel
  assert.equal(a.r.status, 200); assert.equal(b.r.status, 200);
  const f = (await call('GET', `/orders/${a.oid}/offers`, c.token)).body[0];
  run(`UPDATE offers SET status = 'pending' WHERE order_id = ?`, b.oid);
  assert.equal((await call('POST', `/orders/${a.oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  const g = one('SELECT id FROM offers WHERE order_id = ?', b.oid)!; run(`UPDATE offers SET status = 'pending' WHERE id = ?`, g.id);
  const late = await call('POST', `/orders/${b.oid}/offers/${g.id}/accept`, c.token, { withdrawalConsent: true });
  assert.notEqual(late.status, 200); assert.doesNotMatch(late.body.message, /Grenze|Gewerbe|250/);
  assert.equal((await limit(d.token)).amount, 200);
  assert.equal((await call('POST', `/orders/${a.oid}/cancel`, c.token, {})).status, 200);
  assert.deepEqual([(await limit(d.token)).rides, (await limit(d.token)).amount], [0, 0]);
});

test('Gewerbe hinzufügen: Nachweis, Prüfung in der Konsole, gleiches Konto ohne Grenze', async () => {
  const c = await customer(), d = await courier('none');
  await book(c, d, 250, free()); assert.equal((await limit(d.token)).reached, true);
  assert.equal((await call('POST', '/driver/trade', d.token, {})).body.error, 'trade_photo');
  const send = async () => call('POST', '/driver/trade', d.token, { photoId: await upload(d.token) });
  assert.equal((await send()).body.driver.privateLimit.request.status, 'pending');
  assert.equal((await send()).status, 409);
  assert.ok((await call('GET', '/staff/verifications', chef)).body.private.requests.some((x: any) => x.id === d.id));
  assert.equal((await call('POST', `/staff/drivers/${d.id}/trade-reject`, chef, { reason: 'Das Foto ist unscharf.' })).status, 200);
  assert.equal((await limit(d.token)).request.reason, 'Das Foto ist unscharf.'); assert.equal((await limit(d.token)).reached, true);
  await send(); assert.equal((await call('POST', `/staff/drivers/${d.id}/trade-ok`, chef, {})).status, 200);
  assert.equal(await limit(d.token), null); assert.equal((await offer(c, d, 80)).r.status, 200);
});

test('Gewerbliche haben keine Grenze; gelöschtes Konto fängt mit gleicher Nummer nicht bei null an', async () => {
  const c = await customer(), g = await courier('later');
  await book(c, g, 400, free()); assert.equal(await limit(g.token), null);
  const d = await courier('none'); run('UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?', '+4915177700011', d.id);
  const oid = await book(c, d, 220, free()); run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?`, Date.now(), oid);
  assert.equal((await call('DELETE', '/me', d.token)).status, 200);
  const e = await courier('none'); run('UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?', '+4915177700011', e.id);
  assert.equal((await limit(e.token)).amount, 220);
});

test('Führerschein: Bestätigung statt Fotos, alte App-Versionen mit Fotos gehen weiter', async () => {
  const u = await register('driver', 'Kai'), t = u.token;
  const b = { trade: 'none', modes: ['car'], insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) };
  assert.equal((await call('POST', '/driver/onboarding', t, b)).body.error, 'license');
  assert.equal((await call('POST', '/driver/onboarding', t, { ...b, licenseConfirmed: 'ja' })).body.error, 'license', 'nur echtes true zählt');
  assert.equal((await call('POST', '/driver/onboarding', t, { ...b, licenseConfirmed: true })).status, 200);
  assert.ok(one(`SELECT 1 FROM courier_confirmations WHERE user_id = ? AND checkbox_key = 'license'`, u.id));
  assert.equal(one(`SELECT COUNT(*) n FROM driver_documents WHERE user_id = ? AND kind LIKE 'license%'`, u.id)!.n, 0);
  assert.equal((await call('POST', `/staff/drivers/${u.id}/verify`, chef)).status, 200, 'Freigabe ohne Führerschein-Foto');
  const old = await courier('none'); // schickt noch Fotos
  assert.equal(one(`SELECT COUNT(*) n FROM driver_documents WHERE user_id = ? AND kind LIKE 'license%'`, old.id)!.n, 2);
});
