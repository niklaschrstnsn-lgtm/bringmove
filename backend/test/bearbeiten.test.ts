/* App-Test 25.12.2026, Teil 2: offene Anfrage bearbeiten, Datum im Zeitfenster, Entfernung zu Läden */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { one, all, run } = await import('../src/db.ts');
const { addDays, berlinDate, dayLabelLong, km, place, zipCityProblem } = await import('../src/domain.ts');
const { createTestAccounts, testAccountId, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');

const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any): Promise<{ status: number; body: any }> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string;
}
createTestAccounts();
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const kunde = await login(0), kurier = await login(1);
assert.equal((await call('POST', '/driver/online', kurier, { online: true })).status, 200);
const morgen = addDays(berlinDate(), 1), order = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789',
  dropStreet: 'Frankfurter Straße 8', dropZip: '64293', notes: 'Hinterhaus', date: morgen, slot: '10:00–12:00', details: { furnitureType: 'Stuhl', fragile: true, pickupAccess: 'Klingel links' } };
const create = async (extra = {}) => { const r = await call('POST', '/orders', kunde, { ...order, ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const status = (oid: string) => one('SELECT status FROM offers WHERE order_id = ?', oid)!.status;
const notes = (oid: string, type: string) => all('SELECT * FROM notifications WHERE user_id = ? AND type = ?', testAccountId(1), type).filter(n => JSON.stringify(n).includes(oid)).length;

test('Offene Anfrage bearbeiten: neue Angaben gelten, alte Angebote nicht mehr, der Kurier kann neu anbieten', async () => {
  const photo = await upload(kunde), o = await create({ photoIds: [photo] });
  assert.equal(o.canEdit, true); assert.deepEqual(o.photoIds, [photo]);
  const f = await call('POST', `/orders/${o.id}/offer`, kurier, { price: 25 }); assert.equal(f.status, 200, JSON.stringify(f.body));
  const r = await call('PATCH', `/orders/${o.id}`, kunde, { ...order, photoIds: [photo], title: 'Grauer Schrank', size: 'L', notes: 'Bitte klingeln', slot: '12:00–14:00', helpers: 1, vehicleNeed: 'transporter', details: { furnitureType: 'Schrank', dropPlace: 'flat' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.title, r.body.size, r.body.notes, r.body.window.slot, r.body.carry.helpers, r.body.vehicleNeed.level, r.body.details.furnitureType, r.body.details.fragile, r.body.details.dropPlace.key, r.body.offerCount],
    ['Grauer Schrank', 'L', 'Bitte klingeln', '12:00–14:00', 1, 'transporter', 'Schrank', false, 'flat', 0]);
  assert.deepEqual(r.body.photoIds, [photo]); assert.equal(r.body.photos.length, 1);
  assert.match(r.body.events[0].text, /Anfrage geändert, das bisherige Angebot gilt nicht mehr/);
  assert.equal(status(o.id), 'outdated'); assert.equal(notes(o.id, 'order_changed'), 1);
  // Der Kurier sieht den Auftrag weiter und gibt ein neues Angebot ab
  const m = await call('GET', '/driver/market', kurier);
  assert.ok(m.body.some((x: any) => x.id === o.id));
  assert.equal((await call('POST', `/orders/${o.id}/offer`, kurier, { price: 40 })).status, 200);
  assert.equal(status(o.id), 'pending');
});

test('Bearbeiten: Was Kuriere vor der Buchung nicht sehen, lässt ihre Angebote bestehen', async () => {
  const o = await create();
  await call('POST', `/orders/${o.id}/offer`, kurier, { price: 25 });
  const r = await call('PATCH', `/orders/${o.id}`, kunde, { ...order, pickupStreet: 'Heidelberger Straße 14', sellerName: 'Familie Braun', details: { ...order.details, pickupAccess: 'Klingel rechts' } });
  assert.equal(r.status, 200); assert.equal(r.body.pickup.street, 'Heidelberger Straße 14'); assert.equal(r.body.details.pickupAccess, 'Klingel rechts');
  assert.equal(r.body.offerCount, 1); assert.equal(status(o.id), 'pending'); assert.equal(notes(o.id, 'order_changed'), 0);
});

test('Bearbeiten: mehrere Gegenstände werden ersetzt, gleiche Prüfungen wie beim Anlegen', async () => {
  const o = await create({ items: [{ name: 'Tisch', quantity: 1, size: 'M' }, { name: 'Stuhl', quantity: 4, size: 'S' }] });
  let r = await call('PATCH', `/orders/${o.id}`, kunde, { ...order, items: [{ name: 'Tisch', quantity: 1, size: 'M' }, { name: 'Stuhl', quantity: 2, size: 'S' }] });
  assert.equal(r.body.items.pieces, 3);
  r = await call('PATCH', `/orders/${o.id}`, kunde, order); assert.equal(r.body.items, null); assert.equal(r.body.title, 'Grauer Sessel');
  assert.equal((await call('PATCH', `/orders/${o.id}`, kunde, { ...order, title: 'Pistole' })).body.error, 'prohibited');
  assert.equal((await call('PATCH', `/orders/${o.id}`, kunde, { ...order, date: addDays(berlinDate(), 15) })).body.error, 'slot');
  assert.equal((await call('PATCH', `/orders/${o.id}`, kunde, { ...order, photoIds: ['gibtesnicht'] })).body.error, 'upload');
  assert.equal((await call('GET', `/orders/${o.id}`, kunde)).body.title, 'Grauer Sessel');
});

test('Bearbeiten geht nur für den Auftraggeber und nur, solange kein Angebot angenommen ist', async () => {
  const o = await create({ slot: '16:00–18:00' });
  assert.equal((await call('PATCH', `/orders/${o.id}`, undefined, order)).status, 401);
  assert.equal((await call('PATCH', `/orders/${o.id}`, kurier, order)).status, 403);
  const f = await call('POST', `/orders/${o.id}/offer`, kurier, { price: 25 }); assert.equal(f.status, 200);
  const fid = one('SELECT id FROM offers WHERE order_id = ?', o.id)!.id;
  const a = await call('POST', `/orders/${o.id}/offers/${fid}/accept`, kunde, { withdrawalConsent: true });
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(a.body.canEdit, false);
  const r = await call('PATCH', `/orders/${o.id}`, kunde, { ...order, title: 'Anderes' });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'state');
});

test('Direktbuchung und Sofort-Transport lassen sich nicht bearbeiten', async () => {
  const d = await create(); run('UPDATE orders SET direct_driver_id = ? WHERE id = ?', testAccountId(1), d.id);
  assert.equal((await call('GET', `/orders/${d.id}`, kunde)).body.canEdit, false);
  assert.equal((await call('PATCH', `/orders/${d.id}`, kunde, order)).body.error, 'not_editable');
});

test('Zeitfenster zeigt immer das Datum', async () => {
  const o = await create(), dm = `${morgen.slice(8, 10)}.${morgen.slice(5, 7)}.`;
  assert.equal(o.window.label, `Morgen (${dm}), 10:00 – 12:00 Uhr`);
  assert.match(dayLabelLong(addDays(berlinDate(), 5)), /^(So|Mo|Di|Mi|Do|Fr|Sa), \d\d\.\d\d\.$/);
});

test('Entfernung zu Läden in Darmstadt: ab Bessungen höchstens rund 6 km (19,7 km heißt: falsche PLZ im Profil)', () => {
  const from = place('64285')!;
  for (const z of ['64283', '64285', '64287', '64289', '64291', '64293', '64295', '64297']) assert.ok(km(from, place(z)!) < 7, z);
  assert.equal(Math.round(km(from, place('64625')!) * 10) / 10, 19.7); // Bensheim
});

test('PLZ und Ort müssen zusammenpassen, Stadtteile und lange Namen bleiben möglich', () => {
  assert.match(zipCityProblem('64625', 'Darmstadt')!, /gehört zu Bensheim, nicht zu Darmstadt/);
  for (const [z, c] of [['64285', 'Darmstadt'], ['64347', 'Griesheim'], ['64285', 'Darmstadt-Bessungen'], ['60311', 'Frankfurt'], ['60311', 'Frankfurt am Main'], ['64285', 'Irgendwo'], ['99999', 'Darmstadt']]) assert.equal(zipCityProblem(z, c), null, `${z} ${c}`);
});

test('Registrierung: Namen ohne Buchstaben oder mit Zahlen werden abgelehnt', async () => {
  const { nameProblem } = await import('../src/domain.ts');
  for (const bad of ['123', '', '  ', 'Müller2', '--']) assert.ok(nameProblem(bad), bad);
  for (const good of ['Müller', 'O’Neil', 'Şahin', 'Li', 'Anna-Lena', 'Иван']) assert.equal(nameProblem(good), null, good);
  const r = await call('POST', '/auth/register', undefined, { role: 'customer', firstName: 'Nina', lastName: '123', email: 'zahl@test.de', password: TEST_PASSWORD, acceptTerms: true });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'name');
});
