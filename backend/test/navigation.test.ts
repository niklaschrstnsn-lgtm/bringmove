/* „Ich fahre los“ und Wegbeschreibung: nur der fahrende Kurier, Position wird nie gespeichert, Kunde sieht keinen Standort */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ORS_API_KEY = 'test';
const { buildApp } = await import('../src/app.ts');
const { one, all, run } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { berlinDate, addDays } = await import('../src/domain.ts');
const { insertDeliveredOrder } = await import('./fixtures.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

let layer = 'address', broken = false; const seen: { url: string; body: any }[] = [];
globalThis.fetch = (async (u: any, init: any) => {
  const url = String(u); seen.push({ url, body: init?.body ? JSON.parse(init.body) : null });
  if (url.includes('/pelias/v1/')) return Response.json({ features: [{ geometry: { coordinates: [8.65, 49.87] }, properties: { layer } }] });
  if (broken) return new Response('', { status: 503 });
  return Response.json({ features: [{ geometry: { coordinates: [[8.6512346, 49.8727], [8.65, 49.87]] }, properties: { summary: { distance: 1234, duration: 300 }, segments: [{ steps: [
    { type: 11, instruction: 'Losfahren', name: '-', way_points: [0, 1] }, { type: 10, instruction: 'Ankunft', name: 'Rheinstraße', way_points: [1, 1] }] }] } }] });
}) as any;

let n = 0;
async function account(role: string) {
  n++;
  const r = await call('POST', '/auth/register', undefined, { role, email: `navi${n}@example.org`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: `Nr${'abcdefghij'[n]}`, phone: `0151 4600000${n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  if (role === 'driver') run(`UPDATE drivers SET verification = 'verified', selfie_status = 'ok', online = 1 WHERE user_id = ?`, r.body.user.id);
  return { t: r.body.token as string, id: r.body.user.id as string };
}
const kunde = await account('customer'), kurier = await account('driver'), fremd = await account('driver');
function ride(status = 'confirmed', date = berlinDate(), mode = 'car') {
  const oid = insertDeliveredOrder(kunde.id, kurier.id, { title: 'Sofa', priceCents: 4000, stars: 5 });
  run('UPDATE orders SET status = ?, win_date = ?, mode = ?, delivered_at = NULL WHERE id = ?', status, date, mode, oid);
  return oid;
}
const here = { lat: 49.87271234567, lng: 8.65123456789 };

test('„Ich fahre los“: der Kunde bekommt genau eine Nachricht und sieht den Stand, aber keinen Standort', async () => {
  const oid = ride();
  assert.equal((await call('POST', `/orders/${oid}/set-off`, fremd.t)).status, 404);
  assert.equal((await call('POST', `/orders/${oid}/set-off`, kunde.t)).status, 403);
  for (let i = 0; i < 2; i++) assert.equal((await call('POST', `/orders/${oid}/set-off`, kurier.t)).status, 200);
  assert.equal(one(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND type = 'on_way'`, kunde.id)!.n, 1);
  const o = (await call('GET', `/orders/${oid}`, kunde.t)).body;
  assert.equal(o.status, 'confirmed'); assert.ok(o.times.setOff);
  assert.equal((await call('GET', `/orders/${oid}/track`, kunde.t)).body.driverPosition, null);
  assert.equal(one('SELECT COUNT(*) n FROM location_shares')!.n, 0);
  assert.equal((await call('POST', `/orders/${oid}/arrive-pickup`, kurier.t, { early: true })).body.status, 'at_pickup');
  assert.equal((await call('POST', `/orders/${oid}/set-off`, kurier.t)).status, 409);
});
test('Nicht am Tag vorher; sagt der Kurier ab, fängt der nächste neu an', async () => {
  assert.equal((await call('POST', `/orders/${ride('confirmed', addDays(berlinDate(), 1))}/set-off`, kurier.t)).body.error, 'too_early');
  const oid = ride(); await call('POST', `/orders/${oid}/set-off`, kurier.t);
  const r = await call('POST', `/orders/${oid}/driver-cancel`, kurier.t, { reason: 'other' });
  if (r.status === 404) assert.fail('Route zum Stornieren heißt anders'); 
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(one('SELECT set_off_at s FROM orders WHERE id = ?', oid)!.s, null);
});
test('Route: richtige Wege je Transportart, Position auf etwa 1 m gekürzt und nirgends gespeichert', async () => {
  for (const [mode, profile] of [['car', 'driving-car'], ['bike', 'cycling-regular'], ['cargobike', 'cycling-regular'], ['foot', 'foot-walking']]) {
    const oid = ride('confirmed', berlinDate(), mode); seen.length = 0;
    const r = await call('POST', `/orders/${oid}/route`, kurier.t, here);
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.target, 'pickup'); assert.equal(r.body.km, 1.2); assert.equal(r.body.minutes, 5);
    assert.deepEqual(r.body.steps[1], { at: 1, type: 10, text: 'Ziel erreicht', name: 'Rheinstraße' });
    const q = seen.at(-1)!; assert.ok(q.url.includes(`/${profile}/`), q.url); assert.deepEqual(q.body.coordinates[0], [8.65123, 49.87271]);
    assert.ok(!JSON.stringify(all('SELECT * FROM orders WHERE id = ?', oid)).includes('8.65123'));
  }
  assert.equal(one('SELECT COUNT(*) n FROM location_shares')!.n, 0);
  assert.equal((await call('POST', `/orders/${ride('in_transit')}/route`, kurier.t, here)).body.target, 'drop');
});
test('Route nur für den fahrenden Kurier und nur unterwegs; Fehler nennen die Karten-App', async () => {
  const oid = ride();
  assert.equal((await call('POST', `/orders/${oid}/route`, fremd.t, here)).status, 404);
  assert.equal((await call('POST', `/orders/${oid}/route`, kunde.t, here)).status, 403);
  assert.equal((await call('POST', `/orders/${oid}/route`, kurier.t, {})).status, 400);
  assert.equal((await call('POST', `/orders/${ride('at_pickup')}/route`, kurier.t, here)).status, 409);
  broken = true; assert.equal((await call('POST', `/orders/${oid}/route`, kurier.t, here)).body.error, 'route_failed'); broken = false;
  layer = 'locality'; assert.equal((await call('POST', `/orders/${ride()}/route`, kurier.t, here)).body.error, 'address'); layer = 'address';
  assert.equal((await call('GET', '/meta')).body.navigation, true);
  const key = config.orsKey; (config as any).orsKey = '';
  assert.equal((await call('POST', `/orders/${oid}/route`, kurier.t, here)).status, 503); assert.equal((await call('GET', '/meta')).body.navigation, false);
  (config as any).orsKey = key;
});
