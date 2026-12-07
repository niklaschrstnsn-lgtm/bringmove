/* Ganz Deutschland (07.12.2026): PLZ-Datenbank, Servicegebiete per Ort oder Umkreis freischalten,
 * Nachfrage-Übersicht, Fahrer-Einsatzgebiet und Marktplatz-Umkreis außerhalb von Darmstadt */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD, testAccountId } = await import('./fixtures.ts');
const { run, one, id, now } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { plz, town, searchTowns, plzWithin } = await import('../src/plz.ts');
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1);
createStaff({ email: 'chefin@test.de', password: TEST_PASSWORD, firstName: 'Che', lastName: 'Fin', role: 'owner' });
createStaff({ email: 'sup@test.de', password: TEST_PASSWORD, firstName: 'Su', lastName: 'Port', role: 'support' });
const staff = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const owner = await staff('chefin@test.de'), sup = await staff('sup@test.de');
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const order = (over: Record<string, any> = {}) => ({ title: 'Kommode', category: 'Möbel', size: 'M', pickupStreet: 'Torstraße 12', pickupZip: '10115', dropStreet: 'Invalidenstraße 5', dropZip: '10117', date: day, slot: meta.slots[3], ...over });
const photo = (i: number) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, testAccountId(i), `${u}.jpg`, 'image/jpeg', now()); return u; };
const item = (i: number, over: Record<string, any> = {}) => ({ title: 'Sofa, grau, 3-Sitzer', description: 'Gut erhalten.', category: 'moebel', condition: 'good', priceType: 'fixed', price: 90, zip: '10115', size: 'L', pickup: true, bringmove: true, imageIds: [photo(i)], ...over });

test('PLZ-Datenbank: alle Zustell-PLZ mit Ort und Mittelpunkt, Ortssuche, Umkreis', () => {
  assert.equal(plz('10115')?.town, 'Berlin');
  assert.equal(plz('80331')?.town, 'München');
  assert.equal(plz('99999'), undefined);
  assert.equal(plz('01053'), undefined, 'keine Großkunden-PLZ');
  assert.ok(town('Berlin')!.zips.length > 150);
  assert.equal(searchTowns('münch')[0].name, 'München');
  assert.equal(searchTowns('Frankfurt')[0].name, 'Frankfurt am Main', 'größter Ort zuerst');
  const near = plzWithin(plz('64289')!, 10);
  assert.ok(near.some(p => p.zip === '64283') && !near.some(p => p.zip === '60311'));
});

test('PLZ prüfen: bekannt/bedient, Nachfrage wird gezählt (einmal pro Person und Tag)', async () => {
  const da = (await call('GET', '/places/64289')).body;
  assert.equal(da.serviced, true); assert.equal(da.name, 'Darmstadt-Kranichstein');
  const b = (await call('GET', '/places/10115', k)).body;
  assert.deepEqual([b.known, b.serviced, b.town, b.state], [true, false, 'Berlin', 'Berlin']);
  await call('GET', '/places/10115', k);
  await call('GET', '/places/10117');
  assert.equal((await call('GET', '/places/99999')).body.known, false);
  assert.equal((await call('GET', '/places/12')).status, 400);
  assert.equal(one('SELECT COUNT(*) n FROM area_interest')!.n, 2);
  const m = (await call('GET', '/places/64289/map?km=10')).body;
  assert.equal(m.center.name, 'Darmstadt-Kranichstein');
  assert.ok(m.places.some((p: any) => p.name === 'Weiterstadt'));
  assert.ok((await call('GET', '/places?q=Leip')).body.some((t: any) => t.name === 'Leipzig'));
});

test('Außerhalb der Gebiete: kein Auftrag, kein Inserat, aber Fahrer-Standort und Warteliste möglich', async () => {
  assert.equal((await call('POST', '/orders', k, order())).body.error, 'service_area');
  assert.equal((await call('POST', '/market/items', k, item(0))).body.error, 'service_area');
  assert.match((await call('POST', '/market/items', k, item(0))).body.message, /noch nicht verfügbar/);
  const a = await call('PATCH', '/driver/area', f, { baseZip: '10115', radiusKm: 50, notifyOffline: false });
  assert.equal(a.status, 200); assert.equal(a.body.baseDistrict, 'Berlin');
  assert.equal((await call('PATCH', '/driver/area', f, { baseZip: '99999', radiusKm: 10 })).status, 400);
  const w = (await call('POST', '/waitlist', undefined, { role: 'customer', email: 'warte@test.de', zip: '10119', consent: true })).body;
  assert.deepEqual([w.inArea, w.district], [false, 'Berlin']);
});

test('Konsole: Nachfrage je Ort, Gebiet als Ort anlegen, freischalten, pausieren, löschen', async () => {
  const d = (await call('GET', '/staff/demand', sup)).body;
  const berlin = d.outside.find((x: any) => x.town === 'Berlin');
  assert.ok(berlin); assert.equal(berlin.lookups, 2); assert.equal(berlin.drivers, 1); assert.equal(berlin.waitCustomers, 1);
  assert.ok(d.inside.length === 0 || d.inside.every((x: any) => x.serviced));

  assert.equal((await call('GET', '/staff/places?q=Berl', sup)).body[0].name, 'Berlin');
  const pv = (await call('POST', '/staff/service-areas/preview', sup, { town: 'Berlin', state: 'BE' })).body;
  assert.ok(pv.zipCount > 150); assert.equal(pv.alreadyActive, 0);
  assert.equal((await call('POST', '/staff/service-areas', sup, { town: 'Berlin', state: 'BE' })).status, 403, 'nur Inhaber');
  const areas = (await call('POST', '/staff/service-areas', owner, { town: 'Berlin', state: 'BE' })).body;
  const ber = areas.find((a: any) => a.name === 'Berlin');
  assert.equal(ber.active, false);
  assert.equal((await call('POST', '/orders', k, order())).body.error, 'service_area', 'neu angelegt = noch pausiert');
  assert.match((await call('POST', '/orders', k, order())).body.message, /gerade keine neuen Aufträge/);

  await call('POST', `/staff/service-areas/${ber.id}/active`, owner, { active: true });
  assert.equal((await call('GET', '/places/10115')).body.serviced, true);
  const o = await call('POST', '/orders', k, order());
  assert.equal(o.status, 200, JSON.stringify(o.body));
  assert.equal(one('SELECT pickup_district FROM orders WHERE id = ?', o.body.id)!.pickup_district, 'Berlin');
  assert.equal((await call('POST', '/market/items', k, item(0))).status, 200);
  assert.equal((await call('POST', '/orders', k, order({ dropZip: '80331' }))).body.error, 'service_area', 'München nicht');
  assert.ok((await call('GET', '/staff/demand', sup)).body.inside.some((x: any) => x.town === 'Berlin'));

  assert.equal((await call('DELETE', `/staff/service-areas/${ber.id}`, owner)).status, 409, 'aktiv nicht löschbar');
  await call('POST', `/staff/service-areas/${ber.id}/active`, owner, { active: false });
  assert.equal((await call('DELETE', `/staff/service-areas/${ber.id}`, owner)).status, 200);
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'Servicegebiet angelegt'`));
});

test('Konsole: Gebiet als Umkreis um eine PLZ', async () => {
  const pv = (await call('POST', '/staff/service-areas/preview', sup, { zip: '60311', radiusKm: 5 })).body;
  assert.equal(pv.name, 'Frankfurt am Main + 5 km'); assert.ok(pv.zipCount >= 10);
  assert.equal((await call('POST', '/staff/service-areas/preview', sup, { zip: '60311', radiusKm: 500 })).status, 400);
  const areas = (await call('POST', '/staff/service-areas', owner, { zip: '60311', radiusKm: 5, name: 'Frankfurt Innenstadt' })).body;
  const ffm = areas.find((a: any) => a.name === 'Frankfurt Innenstadt');
  await call('POST', `/staff/service-areas/${ffm.id}/active`, owner, { active: true });
  assert.equal((await call('POST', '/orders', k, order({ pickupZip: '60311', dropZip: '60313', pickupStreet: 'Zeil 10', dropStreet: 'Hauptwache 2' }))).status, 200);
});

test('Marktplatz: Umkreissuche mit beliebiger PLZ', async () => {
  const r = (await call('GET', '/market/items?zip=10117&radius=10')).body;
  const list = r.items ?? r;
  assert.ok(list.some((i: any) => i.zip === '10115'));
  const far = (await call('GET', '/market/items?zip=80331&radius=25')).body;
  assert.ok(!(far.items ?? far).some((i: any) => i.zip === '10115'));
});
