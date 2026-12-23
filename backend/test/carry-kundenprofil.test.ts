/* Trage-Angabe im Angebot und kleines Kundenprofil für Kuriere */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const app = await buildApp();
createTestAccounts();
const PW = 'Sicher!Passwort1';
async function call(method: string, url: string, token?: string, payload?: any) {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.json() };
}
createStaff({ email: 'chef@team.de', password: PW, firstName: 'Che', lastName: 'Fin', role: 'owner' });
const chef = (await call('POST', '/staff/login', undefined, { email: 'chef@team.de', password: PW })).body.token as string;
const idx = (role: string) => TEST_ACCOUNTS.findIndex(a => a.kind === role);
const token = async (role: string) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[idx(role)].email, password: TEST_PASSWORD })).body.token as string;
const c = await token('customer'), d = await token('driver'), cid = testAccountId(idx('customer')), did = testAccountId(idx('driver'));
assert.equal((await call('POST', '/driver/online', d, { online: true })).status, 200);
let day = 1;
const create = async (extra: Record<string, any> = {}) => {
  const r = await call('POST', '/orders', c, { title: 'Regal', category: 'Möbel', size: 'M', value: 60, pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776',
    dropStreet: 'Grundstraße 1', dropZip: '64285', notes: '', date: addDays(berlinDate(), day++), slot: '14:00–16:00', photoIds: [], ...extra });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id as string;
};
const offer = (oid: string, b: Record<string, any> = {}) => call('POST', `/orders/${oid}/offer`, d, { price: 30, helpers: 0, ...b });
const offersOf = async (oid: string) => (await call('GET', `/orders/${oid}/offers`, c)).body;
const accept = async (oid: string) => { const r = await call('POST', `/orders/${oid}/offers/${(await offersOf(oid))[0].id}/accept`, c, { withdrawalConsent: true }); assert.equal(r.body.status, 'confirmed', JSON.stringify(r.body)); return r.body; };

test('Tragen: gefragt nur bei Bedarf, sichtbar vor der Buchung, danach vereinbart', async () => {
  const oid = await create({ dropFloor: 3 });
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.carryWanted, true);
  assert.equal((await offer(oid, { carryTo: 'quatsch' })).status, 400);
  assert.equal((await offer(oid, { carryTo: 'constructor' })).status, 400);
  assert.equal((await offer(oid, { carryTo: 'none', helpers: 1 })).status, 400, 'nicht tragen, aber Helfer');
  assert.equal(one('SELECT COUNT(*) n FROM offers WHERE order_id = ?', oid)!.n, 0, 'abgelehnte Angaben speichern kein Angebot');

  const r = await offer(oid, { carryTo: 'door' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.order.myOffer.carryTo.key, 'door');
  assert.equal((await offersOf(oid))[0].carryTo.label, 'Trägt bis zur Haustür');
  await offer(oid, { carryTo: 'flat', price: 45 }); // Angebot ändern ersetzt die Angabe
  assert.deepEqual((await offersOf(oid)).map((f: any) => [f.deliveryPrice, f.carryTo.key]), [[45, 'flat']]);

  const o = await accept(oid);
  assert.equal(o.carryAgreed.label, 'Trägt bis in die Wohnung');
  assert.equal(o.deliveryPrice, 45, 'kein Zuschlag');
  assert.ok(o.events.some((e: any) => /47,00.€ inkl. Servicegebühr · trägt bis in die Wohnung/.test(e.text)), JSON.stringify(o.events));
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.carryAgreed.key, 'flat');
  assert.equal((await call('GET', `/staff/orders/${oid}`, chef)).body.carryAgreed.key, 'flat');
  assert.ok((await call('GET', '/me/export', d)).body.angebote.some((x: any) => x.tragen === 'Trägt bis in die Wohnung'));
  await call('POST', `/orders/${oid}/driver-cancel`, d, { reason: 'vehicle' });
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.carryAgreed, null, 'nach dem Storno gilt nichts mehr');
});

test('Tragen: ältere App ohne Angabe geht weiter, ohne Bedarf wird nichts gespeichert', async () => {
  const alt = await create({ helpers: 2 });
  assert.equal((await call('POST', `/orders/${alt}/offer`, d, { price: 30 })).status, 200);
  const [f] = await offersOf(alt);
  assert.equal(f.carryTo, null); assert.equal(f.helpers, 2);

  const eben = await create();
  assert.equal((await call('GET', `/orders/${eben}`, d)).body.carryWanted, false);
  assert.equal((await offer(eben, { carryTo: 'flat' })).status, 200);
  assert.equal((await offersOf(eben))[0].carryTo, null);
  const wohnung = await create({ details: { dropPlace: 'flat' } });
  assert.equal((await call('GET', `/orders/${wohnung}`, d)).body.carryWanted, true, '„In die Wohnung“ zählt als Tragen');
});

test('Kundenprofil: nur Vorname, Bild, Sterne, Transporte – nur für Kuriere, die den Auftrag sehen', async () => {
  const oid = await create();
  const u = one('SELECT * FROM users WHERE id = ?', cid)!;
  const p = await call('GET', `/orders/${oid}/customer`, d);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.deepEqual(Object.keys(p.body).sort(), ['avatarUrl', 'firstName', 'initial', 'memberSince', 'rating', 'ratingCount', 'transports']);
  assert.equal(p.body.firstName, u.first_name);
  assert.deepEqual([p.body.rating, p.body.ratingCount, p.body.transports], [null, 0, 0]);
  for (const secret of [u.last_name, u.email, u.phone, u.id, 'Rheinstraße', 'Grundstraße'].filter(Boolean)) assert.ok(!JSON.stringify(p.body).includes(secret), secret);
  assert.equal((await call('GET', `/orders/${oid}/customer`, c)).status, 403, 'nicht für Kunden');
  assert.equal((await call('GET', `/orders/${oid}/customer`)).status, 401);

  // Sterne zählen erst, wenn beide bewertet haben oder nach 14 Tagen – wie beim Kurierprofil
  await offer(oid); await accept(oid);
  run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?`, Date.now(), oid);
  assert.equal((await call('POST', `/orders/${oid}/rating`, d, { stars: 4, comment: 'Gut vorbereitet' })).status, 200);
  const next = await create();
  const get = async () => (await call('GET', `/orders/${next}/customer`, d)).body;
  assert.deepEqual([(await get()).rating, (await get()).transports], [null, 1]);
  assert.equal((await call('POST', `/orders/${oid}/rating`, c, { stars: 5 })).status, 200);
  const after = await get();
  assert.deepEqual([after.rating, after.ratingCount], [4, 1]);
  assert.doesNotMatch(JSON.stringify(after), /Gut vorbereitet/);

  // Auftrag, den der Kurier nicht (mehr) sehen darf: kein Profil
  await call('POST', `/orders/${next}/cancel`, c);
  assert.equal((await call('GET', `/orders/${next}/customer`, d)).status, 404);
  assert.ok(did);
});
