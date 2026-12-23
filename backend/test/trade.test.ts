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
const { all, one } = await import('../src/db.ts');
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
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'later', dutiesConfirmed: true })).body.error, 'insurance');
  const ok = await call('POST', '/driver/onboarding', d.token, { ...await docs(d.token), trade: 'registered', tradePhotoId: await upload(d.token), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
  assert.equal(ok.status, 200); assert.deepEqual(ok.body.driver.trade, { status: 'registered', courierStatus: 'commercial', proofUploaded: true, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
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

test('Privat / Gelegentliche Mitnahme: alle drei Bestätigungen Pflicht, Freigabe ohne Nachweis möglich', async () => {
  const owner = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: PW })).body.token;
  const d = await driver();
  const base = { ...await docs(d.token), trade: 'none' };
  assert.equal((await call('POST', '/driver/onboarding', d.token, base)).body.error, 'duties');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true })).body.error, 'insurance');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: 'ja', insuranceConfirmed: true })).body.error, 'duties', 'nur echtes true zählt');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true, insuranceConfirmed: true })).body.error, 'independent');
  assert.equal((await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true, insuranceConfirmed: true, independentConfirmed: true })).body.error, 'private_limits', 'Privat: Grenze und Haftung sind Pflicht');
  const r = await call('POST', '/driver/onboarding', d.token, { ...base, dutiesConfirmed: true, insuranceConfirmed: true, independentConfirmed: true, privateLimitsConfirmed: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.driver.trade, { status: 'none', courierStatus: 'private_cost_sharing', proofUploaded: false, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });
  const row = one('SELECT duties_confirmed_at, insurance_confirmed_at, courier_status FROM drivers WHERE user_id = ?', d.id)!;
  assert.ok(row.duties_confirmed_at > 0 && row.insurance_confirmed_at > 0, 'Zeitpunkte gespeichert');
  assert.equal(row.courier_status, 'private_cost_sharing');
  const cc = all('SELECT user_id, checkbox_key, text_version, accepted_at, courier_status FROM courier_confirmations WHERE user_id = ? ORDER BY checkbox_key', d.id);
  assert.deepEqual(cc.map(x => [x.checkbox_key, x.text_version, x.courier_status]), ['duties', 'independent', 'insurance', 'private_limits'].map(k => [k, k === 'private_limits' ? '2026-12-23' : '2026-12-21', 'private_cost_sharing']));
  assert.ok(cc.every(x => x.accepted_at > 0));
  assert.equal((await call('POST', `/staff/drivers/${d.id}/verify`, owner)).status, 200, 'kein trade_missing');
});
