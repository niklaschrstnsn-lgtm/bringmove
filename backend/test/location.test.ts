/* Live-Standort: nur mit Freigabe je Auftrag, nur „Unterwegs“, automatisches Ende, auf etwa 10 m gerundet, kein Verlauf */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { one, all, run, now } = await import('../src/db.ts');
const { cleanupSharing, SHARE_CONSENT } = await import('../src/location.ts');
const { emitOrder } = await import('../src/orders.ts');
const { streetAt } = await import('../src/tracking.ts');
const { config } = await import('../src/config.ts');
const { basePoint } = await import('../src/area.ts');
const { insertDeliveredOrder } = await import('./fixtures.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

let n = 0;
async function account(role: string) {
  n++;
  const r = await call('POST', '/auth/register', undefined, { role, email: `ort${n}@example.org`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: `Nr${'abcdefghij'[n]}`, phone: `0151 4500000${n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  if (role === 'driver') run(`UPDATE drivers SET verification = 'verified', selfie_status = 'ok', online = 1 WHERE user_id = ?`, r.body.user.id);
  return { t: r.body.token as string, id: r.body.user.id as string };
}
const kunde = await account('customer'), fremd = await account('customer'), kurier = await account('driver'), firma = await account('driver');
function ride(status = 'in_transit') {
  const oid = insertDeliveredOrder(kunde.id, kurier.id, { title: 'Sofa', priceCents: 4000, stars: 5 });
  run('UPDATE orders SET status = ?, pickup_at = ?, delivered_at = NULL WHERE id = ?', status, now(), oid);
  return oid;
}
const share = (oid: string, on = true, t = kurier.t) => call('POST', `/orders/${oid}/location-sharing`, t, { share: on, version: SHARE_CONSENT.version });
const send = () => call('POST', '/driver/location', kurier.t, { lat: 49.87654321, lng: 8.65432109, heading: 90, speed: 12, street: 'Geheime Straße' });
const track = async (oid: string, t = kunde.t) => (await call('GET', `/orders/${oid}/track`, t)).body;
const stored = () => one('SELECT COUNT(*) n FROM location_shares WHERE lat IS NOT NULL')!.n;
const reason = (oid: string) => one('SELECT end_reason r FROM location_shares WHERE order_id = ? ORDER BY started_at DESC, rowid DESC', oid)?.r;
const finish = (oid: string) => { run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?`, now(), oid); emitOrder(oid, 'delivered'); };

test('Ohne Freigabe speichert der Server keinen Standort – auch nicht mit laufendem Auftrag', async () => {
  assert.equal((await send()).body.active, false);
  const oid = ride();
  assert.equal((await send()).body.active, false);
  assert.equal(stored(), 0);
  const v = await track(oid);
  assert.equal(v.sharing, false); assert.equal(v.driverPosition, null); assert.ok(v.eta, 'geschätzte Ankunft gibt es trotzdem');
  assert.equal(one('SELECT lat FROM drivers WHERE user_id = ?', kurier.id)!.lat, null);
  finish(oid);
});

test('Freigabe nur unterwegs, nur vom fahrenden Kurier, nur mit aktuellem Hinweistext und nicht offline', async () => {
  for (const s of ['confirmed', 'at_pickup', 'at_dropoff', 'delivered']) { const o = ride(s); assert.equal((await share(o)).body.error, 'not_in_transit', s); finish(o); }
  const oid = ride();
  assert.equal((await share(oid, true, firma.t)).status, 404);
  assert.equal((await share(oid, true, kunde.t)).status, 403);
  assert.equal((await call('POST', `/orders/${oid}/location-sharing`, kurier.t, { share: true })).body.error, 'consent');
  run('UPDATE drivers SET online = 0 WHERE user_id = ?', kurier.id);
  assert.equal((await share(oid)).body.error, 'offline');
  run('UPDATE drivers SET online = 1 WHERE user_id = ?', kurier.id);
  assert.equal((await share(oid)).body.active.orderId, oid);
  finish(oid);
});

test('Kunde sieht die Position auf etwa 10 m gerundet, ohne Tempo und Verlauf; Fremde und Firmenkonto sehen nichts', async () => {
  const oid = ride(); await share(oid);
  await send(); await send();
  const v = await track(oid);
  assert.deepEqual(v.driverPosition, { lat: 49.8765, lng: 8.6543 }); assert.equal(v.sharing, true); assert.equal(v.precise, true); assert.equal(v.street, null, 'ohne Routendienst kein Straßenname, nie der vom Gerät geschickte'); assert.ok(v.locationAt);
  for (const k of ['speedKmh', 'trail']) assert.equal(v[k], undefined, k);
  assert.deepEqual({ ...one('SELECT lat, lng FROM location_shares WHERE order_id = ?', oid)! }, { lat: 49.8765, lng: 8.6543 }, 'auch gespeichert nur gerundet');
  assert.equal(one('SELECT COUNT(*) n FROM ride_track')!.n, 0);
  assert.equal((await call('GET', `/orders/${oid}`, kunde.t)).body.locationSharing, true);
  assert.equal((await call('GET', `/orders/${oid}/track`, fremd.t)).status, 404);
  // Teamfahrer: das Unternehmen ist Vertragspartner, darf ihn aber nicht orten
  run('UPDATE orders SET driver_id = ?, assigned_driver_id = ? WHERE id = ?', firma.id, kurier.id, oid);
  const f = await track(oid, firma.t);
  assert.equal(f.driverPosition, null); assert.equal(f.street, null); assert.equal(f.precise, false); assert.equal(f.locationAt, null); assert.equal(f.sharing, false); assert.equal(f.remainingKm, null);
  assert.equal((await call('GET', `/orders/${oid}`, firma.t)).body.locationSharing, undefined);
  assert.ok((await track(oid)).driverPosition, 'Kunde sieht den Teamfahrer weiter');
  finish(oid);
});

test('Teilen endet automatisch und löscht die Position: Ankunft, Zustellung, Storno, Problem, offline, Abmelden, Zeitablauf', async () => {
  const cases: [string, (oid: string) => unknown][] = [
    ['courier', oid => share(oid, false)],
    ['arrived', oid => call('POST', `/orders/${oid}/arrive-dropoff`, kurier.t)],
    ['finished', oid => finish(oid)],
    ['finished', oid => { run(`UPDATE orders SET status = 'cancelled' WHERE id = ?`, oid); emitOrder(oid, 'cancelled'); }],
    ['issue', oid => call('POST', `/orders/${oid}/issue`, kurier.t, { reason: 'other', note: 'Niemand öffnet die Tür' })],
    ['offline', () => call('POST', '/driver/online', kurier.t, { online: false })],
  ];
  for (const [why, stop] of cases) {
    const oid = ride(); await share(oid); await send(); assert.equal(stored(), 1, why);
    await stop(oid);
    assert.equal(stored(), 0, why); assert.equal(reason(oid), why);
    assert.equal((await send()).body.active, false, why); assert.equal((await track(oid)).driverPosition, null, why);
    assert.equal((await call('GET', '/me', kurier.t)).body.driver.locationSharing, null, why);
    run('UPDATE drivers SET online = 1 WHERE user_id = ?', kurier.id); finish(oid);
  }
  // Während eines offenen Problems lässt sich nicht erneut teilen
  const p = ride(); await call('POST', `/orders/${p}/issue`, kurier.t, { reason: 'other', note: 'Niemand öffnet die Tür' });
  assert.equal((await share(p)).body.error, 'not_in_transit'); finish(p);
  // Höchstdauer: sofort unsichtbar, der Job räumt auf
  const oid = ride(); await share(oid); await send();
  run('UPDATE location_shares SET started_at = ? WHERE order_id = ?', now() - 7 * 3600_000, oid);
  assert.equal((await track(oid)).driverPosition, null);
  assert.equal(cleanupSharing().ended, 1); assert.equal(stored(), 0); assert.equal(reason(oid), 'expired');
  // Alte Position ohne neue Meldung verschwindet nach 10 Minuten, die Freigabe bleibt
  await share(oid); await send(); run('UPDATE location_shares SET located_at = ? WHERE ended_at IS NULL', now() - 11 * 60_000);
  assert.equal((await track(oid)).driverPosition, null); cleanupSharing(); assert.equal(stored(), 0);
  assert.ok((await call('GET', '/me', kurier.t)).body.driver.locationSharing);
  // Abmelden
  await send(); assert.equal(stored(), 1); await call('POST', '/auth/logout', kurier.t); assert.equal(stored(), 0); assert.equal(reason(oid), 'logout');
  kurier.t = (await call('POST', '/auth/login', undefined, { email: one('SELECT email FROM users WHERE id = ?', kurier.id)!.email, password: 'Sicher!Passwort1' })).body.token;
  finish(oid);
});

test('Alte Einwilligung („ungefähr“) bleibt bei etwa 100 m, auch wenn die App genauer sendet', async () => {
  const oid = ride();
  assert.equal((await call('POST', `/orders/${oid}/location-sharing`, kurier.t, { share: true, version: '2026-12-22' })).body.error, 'consent', 'neu nur mit dem neuen Text');
  await share(oid); assert.equal((await call('GET', '/me', kurier.t)).body.driver.locationSharing.precise, true);
  run(`UPDATE location_shares SET text_version = '2026-12-22' WHERE order_id = ?`, oid); await send();
  assert.equal((await call('GET', '/me', kurier.t)).body.driver.locationSharing.precise, false);
  const v = await track(oid); assert.deepEqual(v.driverPosition, { lat: 49.877, lng: 8.654 }); assert.equal(v.precise, false);
  const log = (await call('GET', '/driver/location-sharing', kurier.t)).body.log.find((l: any) => l.orderId === oid);
  assert.match(log.text, /ungefähren Live-Standort/, 'Nachweis zeigt den Text, dem wirklich zugestimmt wurde');
  finish(oid);
});

test('Straßenname kommt aus der Route, nur nah an der Strecke und nur mit neuer Einwilligung', async () => {
  const line: [number, number][] = [[49.87, 8.65], [49.88, 8.65], [49.88, 8.67]], streets = [{ from: 0, to: 1, name: 'Rheinstraße' }, { from: 1, to: 2, name: 'Kasinostraße' }];
  assert.equal(streetAt({ lat: 49.875, lng: 8.6502 }, line, streets), 'Rheinstraße');
  assert.equal(streetAt({ lat: 49.8801, lng: 8.66 }, line, streets), 'Kasinostraße');
  assert.equal(streetAt({ lat: 49.875, lng: 8.66 }, line, streets), null, 'abseits der Strecke lieber nichts');
  assert.equal(streetAt({ lat: 49.875, lng: 8.65 }, [], []), null);
  // Ganzer Weg mit nachgestelltem Routendienst
  const real = globalThis.fetch, key = config.orsKey; (config as any).orsKey = 'test'; let calls = 0;
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).includes('/pelias/v1/')) return Response.json({ features: [] });
    calls++; const [from, to] = JSON.parse(init.body).coordinates;
    return Response.json({ features: [{ geometry: { coordinates: [from, to] }, properties: { summary: { duration: 600, distance: 5200 }, segments: [{ steps: [{ name: 'Dieburger Straße', way_points: [0, 1] }, { name: '-', way_points: [1, 1] }] }] } }] });
  }) as typeof fetch;
  try {
    const oid = ride(); await share(oid); await send();
    const v = await track(oid); assert.equal(v.street, 'Dieburger Straße'); assert.equal(v.remainingMin, 10); assert.equal(v.etaSource, 'route');
    await track(oid); assert.equal(calls, 1, 'keine zusätzliche Abfrage für den Straßennamen');
    run(`UPDATE location_shares SET text_version = '2026-12-22' WHERE order_id = ?`, oid);
    assert.equal((await track(oid)).street, null);
    finish(oid);
  } finally { globalThis.fetch = real; (config as any).orsKey = key; }
});

test('Einwilligung ist nachweisbar und steht in der Datenauskunft; der Standort zählt nicht für das Einsatzgebiet', async () => {
  const x = (await call('GET', '/me/export', kurier.t)).body.fahrer.liveStandort;
  assert.equal(x.aktuellePosition, null); assert.ok(x.freigaben.length > 5);
  assert.ok(x.freigaben.some((f: any) => f.wortlaut === SHARE_CONSENT.text)); assert.ok(x.freigaben[0].von && x.freigaben[0].bis && x.freigaben[0].grund);
  // Zeitangaben vorher entfernen: „…:49.8…Z“ sähe sonst aus wie der Breitengrad
  const TIME = /\d{4}-\d\d-\d\dT[\d:.]+Z/g; assert.ok(TIME.test(x.freigaben[0].von), 'Zeitformat');
  assert.equal(JSON.stringify(x).replace(TIME, '').includes('49.8'), false);
  run('UPDATE drivers SET lat = 52.5, lng = 13.4, location_at = ?, base_zip = NULL WHERE user_id = ?', now(), kurier.id);
  assert.equal(basePoint(one('SELECT * FROM drivers WHERE user_id = ?', kurier.id)!), null);
  assert.ok(all('SELECT 1 FROM location_shares').length);
});
