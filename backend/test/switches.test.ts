/* Schalter der Konsole (switches.ts): nur Inhaber, wirkt sofort, überlebt den Neustart, „off“ auf dem Server gewinnt */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'test-schluessel';
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { loadSwitches } = await import('../src/switches.ts');
const app = await buildApp();
const PW = 'Sicher!Passwort1';
async function call(method: string, url: string, headers: Record<string, string> = {}, payload?: any) {
  const r = await app.inject({ method: method as any, url: '/api' + url, headers, payload }); return { status: r.statusCode, body: r.json() };
}
const staff = async (email: string, role: any) => { createStaff({ email, password: PW, firstName: 'Team', lastName: role, role }); return { authorization: `Bearer ${(await call('POST', '/staff/login', {}, { email, password: PW })).body.token}` }; };
const boss = await staff('chef@test.de', 'owner'), admin = await staff('verwaltung@test.de', 'admin');
const live = async () => (await call('GET', '/meta')).body.groups;

test('nur der Inhaber sieht und bedient die Schalter', async () => {
  for (const h of [admin, {} as Record<string, string>]) { assert.ok([401, 403].includes((await call('GET', '/staff/switches', h)).status)); assert.ok([401, 403].includes((await call('POST', '/staff/switches/groups', h, { on: false })).status)); }
  assert.equal(await live(), true); assert.equal(one('SELECT COUNT(*) n FROM feature_switches')!.n, 0);
  assert.deepEqual((await call('GET', '/staff/switches', boss)).body.map((s: any) => [s.key, s.on, s.changedAt]), [['groups', true, null], ['local', true, null], ['market', true, null], ['ads', true, null], ['nearby', true, null], ['services', true, null]]);
});

test('ausschalten und einschalten wirkt sofort, steht im Protokoll und behält die Daten', async () => {
  const groups = one('SELECT COUNT(*) n FROM communities')!.n;
  const r = await call('POST', '/staff/switches/groups', boss, { on: false });
  assert.equal(r.status, 200); assert.equal(r.body[0].on, false); assert.ok(r.body[0].changedBy); assert.equal(await live(), false);
  assert.equal(one('SELECT COUNT(*) n FROM communities')!.n, groups);
  config.groups = true; loadSwitches(); assert.equal(await live(), false); // Neustart: Wahl aus der Konsole gilt vor dem Wert vom Server
  assert.equal((await call('POST', '/staff/switches/groups', boss, { on: true })).status, 200); assert.equal(await live(), true);
  assert.deepEqual(all(`SELECT action FROM audit_log WHERE target = 'groups' ORDER BY created_at, rowid`).map(x => x.action), ['Bereich ausgeschaltet', 'Bereich eingeschaltet']);
  // Webseiten für Geschäfte: die öffentliche Übersicht verschwindet und kommt wieder
  const page = async () => (await app.inject({ url: '/geschaefte' })).statusCode;
  assert.equal(await page(), 200); await call('POST', '/staff/switches/local', boss, { on: false }); assert.equal(await page(), 404);
  await call('POST', '/staff/switches/local', boss, { on: true }); assert.equal(await page(), 200);
});

test('Marktplatz aus: auch am Server zu, laufende Käufe und das Händlerprofil nicht', async () => {
  const get = async (u: string) => (await call('GET', u)).status, item = { title: 'Regal' };
  assert.equal((await call('GET', '/meta')).body.market, true); assert.equal(await get('/market/items'), 200);
  assert.equal((await call('POST', '/staff/switches/market', boss, { on: false })).status, 200);
  assert.equal((await call('GET', '/meta')).body.market, false);
  for (const u of ['/market/items', '/market/items?q=sofa', '/market/items/x', '/market/suggest?q=so', '/market/sellers/x', '/market/my/items', '/market/favorites', '/market/drafts', '/market/searches']) assert.equal(await get(u), 404, u);
  assert.equal((await call('POST', '/market/items', {}, item)).body.error, 'market_off');
  for (const u of ['/market/purchases', '/market/business']) assert.equal(await get(u), 401, u); // offen, braucht nur eine Anmeldung
  assert.equal(await get('/market/meta'), 200);
  await call('POST', '/staff/switches/market', boss, { on: true }); assert.equal(await get('/market/items'), 200);
});

test('falsche Angaben und feste Sperre auf dem Server', async () => {
  assert.equal((await call('POST', '/staff/switches/gibtsnicht', boss, { on: true })).status, 404);
  for (const on of ['ja', 1, undefined]) assert.equal((await call('POST', '/staff/switches/groups', boss, { on })).status, 400);
  process.env.GROUPS = 'off'; config.groups = false;
  try {
    run('UPDATE feature_switches SET enabled = 1 WHERE key = ?', 'groups'); loadSwitches(); assert.equal(await live(), false);
    assert.equal((await call('POST', '/staff/switches/groups', boss, { on: true })).status, 409);
    assert.equal((await call('GET', '/staff/switches', boss)).body[0].locked, true);
  } finally { delete process.env.GROUPS; config.groups = true; }
});
