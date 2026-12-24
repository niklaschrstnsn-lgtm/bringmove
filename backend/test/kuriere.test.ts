/* Konsole: Kuriere auf einen Blick – online zuerst, Suche, Filter „nur online“, Rechte, nie eine Position */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, insertDeliveredOrder } = await import('./fixtures.ts');
const { run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const app = await buildApp();
createTestAccounts();
const PW = 'Sicher!Passwort1';
const call = async (url: string, token?: string) => { const r = await app.inject({ method: 'GET', url: '/api' + url, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const staff = async (email: string) => (await app.inject({ method: 'POST', url: '/api/staff/login', payload: { email, password: PW } })).json().token as string;
createStaff({ email: 'kuriere-sup@test.de', password: PW, firstName: 'Su', lastName: 'Port', role: 'support' });

test('Kuriere: online zuerst, Kennzahlen, Filter und Suche; ohne Standort', async () => {
  const t = await staff('kuriere-sup@test.de');
  const fahrer = testAccountId(1), firma = testAccountId(2), kunde = testAccountId(0);
  run(`UPDATE drivers SET online = 1, lat = 49.87, lng = 8.65, base_zip = '64283', radius_km = 15, modes = 'car,bike' WHERE user_id = ?`, firma);
  insertDeliveredOrder(kunde, fahrer, { title: 'Sessel', priceCents: 3000, stars: 5 });

  const all = (await call('/staff/couriers', t)).body;
  assert.equal(all.length, 2, 'nur Kurierkonten, keine Kunden');
  assert.equal(all[0].id, firma, 'online steht oben');
  assert.equal(all[0].online, true); assert.equal(all[0].company, 'Firma Test GmbH'); assert.equal(all[0].accountType, 'company');
  assert.deepEqual(all[0].modes, ['Auto', 'Fahrrad']); assert.match(all[0].area, /15 km/);
  const f = all.find((c: any) => c.id === fahrer);
  assert.equal(f.online, false); assert.equal(f.delivered, 1); assert.equal(f.rating, 5); assert.equal(f.ratingCount, 1);
  assert.ok(!JSON.stringify(all).includes('49.87') && !('lat' in all[0]), 'keine Position');

  const on = (await call('/staff/couriers?online=1', t)).body;
  assert.deepEqual(on.map((c: any) => c.id), [firma]);
  assert.deepEqual((await call('/staff/couriers?q=fahrer@test', t)).body.map((c: any) => c.id), [fahrer]);
});

test('Kuriere: nur für angemeldetes Team', async () => {
  assert.equal((await call('/staff/couriers')).status, 401);
  const login = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'kunde@test.de', password: PW } })).json();
  assert.notEqual((await call('/staff/couriers', login.token)).status, 200);
});
