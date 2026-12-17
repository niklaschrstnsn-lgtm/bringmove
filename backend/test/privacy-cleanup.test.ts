/* Datenschutz-Löschfristen: Ausweis-Rückseite/Führerschein 30 Tage nach Freigabe, Fahrer-Standort nach der Fahrt */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_DRIVERS = 'true';
const { buildApp } = await import('../src/app.ts');
const { one, all, run, now } = await import('../src/db.ts');
const { cleanupDocuments } = await import('../src/documents.ts');
const { filePath } = await import('../src/files.ts');
const { forgetLocation, cleanupLocations } = await import('../src/orders.ts');
const { insertDeliveredOrder } = await import('./fixtures.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return (res.json() as { id: string }).id;
}
const PW = 'Sicher!Passwort1';

test('Ausweis-Rückseite und Führerschein werden 30 Tage nach der Freigabe gelöscht, Vorderseite/Selfie/Gewerbe bleiben', async () => {
  const r = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'loeschen@example.org', password: PW, acceptTerms: true, firstName: 'Lena', lastName: 'Lösch', phone: '0151 44000001' });
  const t = r.body.token as string, uid = r.body.user.id as string;
  const ok = await call('POST', '/driver/onboarding', t, { firstName: 'Lena', lastName: 'Lösch', birthDate: '01.01.1990', vehicleType: 'Kombi', vehiclePlate: 'DA-LL 1',
    idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t),
    trade: 'registered', tradePhotoId: await upload(t), insuranceConfirmed: true });
  assert.equal(ok.status, 200);
  const d = one('SELECT verification, verified_at FROM drivers WHERE user_id = ?', uid)!;
  assert.equal(d.verification, 'verified'); assert.ok(d.verified_at);
  const files = Object.fromEntries(all('SELECT dd.kind, u.file FROM driver_documents dd JOIN uploads u ON u.id = dd.upload_id WHERE dd.user_id = ?', uid).map(x => [x.kind, x.file]));
  assert.equal(cleanupDocuments().deleted, 0, 'vor Ablauf nichts löschen');
  assert.equal(cleanupDocuments(now() + 31 * 86400_000).deleted, 3);
  const left = all('SELECT kind FROM driver_documents WHERE user_id = ? ORDER BY kind', uid).map(x => x.kind);
  assert.deepEqual(left, ['id_front', 'selfie', 'trade_license']);
  for (const k of ['id_back', 'license_front', 'license_back']) assert.equal(existsSync(filePath(files[k])), false, k);
  assert.equal(existsSync(filePath(files.id_front)), true);
  assert.ok(files.id_front.startsWith('private/'), 'Unterlagen liegen privat');
});

test('Nicht freigegebene Fahrer behalten ihre Unterlagen', async () => {
  const r = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'offen@example.org', password: PW, acceptTerms: true, firstName: 'Olaf', lastName: 'Offen', phone: '0151 44000002' });
  const uid = r.body.user.id as string;
  run(`UPDATE drivers SET verification = 'pending' WHERE user_id = ?`, uid);
  const up = await upload(r.body.token);
  run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', uid, up, 'id_back', now() - 90 * 86400_000);
  cleanupDocuments(now() + 31 * 86400_000);
  assert.ok(one('SELECT 1 FROM driver_documents WHERE user_id = ?', uid));
});

test('Standort wird nach der Fahrt gelöscht, aber nicht während einer weiteren Fahrt', async () => {
  const uid = one(`SELECT user_id FROM drivers WHERE verification = 'verified'`)!.user_id as string;
  const cust = (await call('POST', '/auth/register', undefined, { role: 'customer', email: 'kunde-ort@example.org', password: PW, acceptTerms: true, firstName: 'Kai', lastName: 'Kunde' })).body.user.id as string;
  run('UPDATE drivers SET lat = 49.87, lng = 8.65, location_at = ? WHERE user_id = ?', now(), uid);
  const oid = insertDeliveredOrder(cust, uid, { title: 'Sofa', priceCents: 4000, stars: 5 });
  run(`UPDATE orders SET status = 'in_transit' WHERE id = ?`, oid);
  forgetLocation(uid);
  assert.ok(one('SELECT lat FROM drivers WHERE user_id = ?', uid)!.lat, 'laufende Fahrt: Standort bleibt');
  cleanupLocations();
  assert.ok(one('SELECT lat FROM drivers WHERE user_id = ?', uid)!.lat);
  run(`UPDATE orders SET status = 'delivered' WHERE id = ?`, oid);
  forgetLocation(uid);
  assert.equal(one('SELECT lat FROM drivers WHERE user_id = ?', uid)!.lat, null);
  run('UPDATE drivers SET lat = 49.87, lng = 8.65, location_at = ? WHERE user_id = ?', now() - 2 * 86400_000, uid);
  cleanupLocations();
  assert.equal(one('SELECT location_at FROM drivers WHERE user_id = ?', uid)!.location_at, null);
});
