/* Private Fahrer: Kleingewerbe (angemeldet / später nachreichen) und Versicherung bei der Fahrer-Anmeldung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { one } = await import('../src/db.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return (res.json() as { id: string }).id;
}
const PW = 'Sicher!Passwort1';
let n = 0;
async function driver() {
  const r = await call('POST', '/auth/register', undefined, { role: 'driver', email: `gewerbe${++n}@example.org`, password: PW, acceptTerms: true, firstName: 'Paula', lastName: 'Privat', phone: `0151 3300${n}00` });
  return { token: r.body.token as string, id: r.body.user.id as string };
}
const docs = async (t: string) => ({ firstName: 'Paula', lastName: 'Privat', birthDate: '01.01.1995', vehicleType: 'Kombi', vehiclePlate: 'DA-PP 1',
  idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });

test('Anmeldung privater Fahrer verlangt Angabe zum Gewerbe und Versicherung', async () => {
  const d = await driver();
  assert.equal((await call('POST', '/driver/onboarding', d.token, await docs(d.token))).body.error, 'trade');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'registered', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true })).body.error, 'trade_photo');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'later' })).body.error, 'insurance');
  const ok = await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'registered', tradePhotoId: await upload(d.token), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
  assert.equal(ok.status, 200); assert.deepEqual(ok.body.driver.trade, { status: 'registered', proofUploaded: true, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
});

test('„Später nachreichen“: Freigabe erst mit Gewerbenachweis', async () => {
  createStaff({ email: 'chef@bringmove.de', password: PW, firstName: 'Clara', lastName: 'Chef', role: 'owner' });
  const owner = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: PW })).body.token;
  const d = await driver();
  const r = await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
  assert.equal(r.body.driver.verification, 'pending'); assert.equal(r.body.driver.trade.proofUploaded, false);
  const list = await call('GET', '/staff/verifications', owner);
  assert.equal(list.body.drivers.find((x: any) => x.id === d.id).trade.proofUploaded, false);
  assert.equal((await call('POST', `/staff/drivers/${d.id}/verify`, owner)).body.error, 'trade_missing');
  const up = await call('POST', '/driver/trade', d.token, { photoId: await upload(d.token) });
  assert.equal(up.body.driver.trade.status, 'registered'); assert.equal(up.body.driver.trade.proofUploaded, true);
  assert.equal((await call('POST', `/staff/drivers/${d.id}/verify`, owner)).status, 200);
});

test('Ohne Gewerbe in Eigenverantwortung: beide Bestätigungen Pflicht, Freigabe ohne Nachweis möglich', async () => {
  const owner = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: PW })).body.token;
  const d = await driver();
  const base = { ...await docs(d.token), trade: 'none', insuranceConfirmed: true };
  assert.equal((await call('POST', '/driver/onboarding', d.token, base)).body.error, 'duties');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true })).body.error, 'independent');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: 'ja', independentConfirmed: true })).body.error, 'duties', 'nur echtes true zählt');
  const r = await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true, independentConfirmed: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.driver.trade, { status: 'none', proofUploaded: false, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
  const row = one('SELECT duties_confirmed_at, independent_confirmed_at FROM drivers WHERE user_id = ?', d.id)!;
  assert.ok(row.duties_confirmed_at > 0 && row.independent_confirmed_at > 0, 'Zeitpunkte gespeichert');
  assert.equal((await call('POST', `/staff/drivers/${d.id}/verify`, owner)).status, 200, 'kein trade_missing');
});
