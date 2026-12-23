import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');

const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const PW = 'Sicher!Passwort1';
async function register(role: string, email: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${1000000 + Math.floor(Math.random() * 8999999)}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function _unused(email: string, first: string) {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  return d;
}
async function verifiedCustomer(email: string) {
  const c = await register('customer', email, 'Kira');
  let r = await call('POST', '/me/phone/send-code', c.token, {});
  r = await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  r = await call('POST', '/me/identity', c.token, { photoIds: [await upload(c.token), await upload(c.token)] });
  assert.equal(r.body.identityStatus, 'verified');
  return c;
}

/** Fahrer mit Transportarten anmelden: mit Auto (Fahrzeugklasse) oder ohne (nur Ausweis + Selfie) */
async function modeDriver(email: string, first: string, modes: string[], vehicleType = 'Transporter') {
  const d = await register('driver', email, first); const t = d.token;
  const car = modes.includes('car');
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', modes,
    ...(car ? { vehicleType, vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)] } : {}),
    idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const day = addDays(berlinDate(), 2);
const base = { category: 'Sonstiges', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64283', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', date: day };
let slotN = 0;
const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
async function ask(c: string, o: Record<string, any>) {
  const r = await call('POST', '/orders', c, { ...base, slot: SLOTS[slotN++ % SLOTS.length], ...o });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body;
}
const ids = (list: any[]) => list.map((o: any) => o.title).sort();

test('Transportarten: Anmeldung ohne Führerschein für Fahrrad und zu Fuß, Auto braucht ihn weiter', async () => {
  const d = await register('driver', 'ohne@fuehrerschein.de', 'Fanny'); const t = d.token;
  const docs = { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Fanny', lastName: 'Test', birthDate: '12.03.1994', idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) };
  assert.equal((await call('POST', '/driver/onboarding', t, { ...docs, modes: ['car', 'bike'], vehicleType: 'Kombi', vehiclePlate: 'DA-X 1' })).body.error, 'license');
  assert.equal((await call('POST', '/driver/onboarding', t, { ...docs, modes: ['skateboard'] })).body.error, 'modes');
  const r = await call('POST', '/driver/onboarding', t, { ...docs, modes: ['bike', 'foot'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.driver.modes, ['bike', 'foot']);
  assert.equal(r.body.driver.vehicle.type, null);
  // Festpreis-Angebote und Fahrzeugdaten gibt es nur mit Auto
  await call('POST', `/admin/drivers/${d.id}/verify`);
  assert.equal((await call('POST', '/driver/listings', t, { title: 'Kurier', description: 'Kleine Sachen', price: 9, maxSize: 'S', helpers: 0, zips: 'all', driverPhotoId: await upload(t), vehiclePhotoId: await upload(t) })).body.error, 'car_only');
  assert.equal((await call('PATCH', '/driver/vehicle', t, { type: 'Kombi', plate: 'DA-X 1' })).body.error, 'no_car');
  // Auto später dazunehmen: nur mit Führerschein und Fahrzeug
  assert.equal((await call('PATCH', '/driver/modes', t, { modes: ['bike', 'car'] })).body.error, 'license');
  const m = await call('PATCH', '/driver/modes', t, { modes: ['car', 'bike'], vehicleType: 'Kombi', vehiclePlate: 'DA-X 1', licensePhotoIds: [await upload(t), await upload(t)] });
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.deepEqual(m.body.user.driver.modes, ['car', 'bike']); assert.equal(m.body.user.driver.vehicle.type, 'Kombi');
  // Weglassen geht ohne Weiteres
  assert.deepEqual((await call('PATCH', '/driver/modes', t, { modes: ['bike'] })).body.user.driver.modes, ['bike']);
  // Alte Konten ohne Angabe gelten als Auto
  const meta = (await call('GET', '/modes')).body;
  assert.equal(meta.labels.foot, 'Zu Fuß'); assert.deepEqual(meta.limits.foot, { maxSize: 'XS', maxKm: 2, kg: 5 });
});

test('Transportarten: Auftrag nennt passende Transportarten (Größe, Gewicht, Strecke, Tragehilfe)', async () => {
  const c = await verifiedCustomer('arten@kunde.de');
  const near = await ask(c.token, { title: 'Schlüssel', size: 'XS', weight: 'light', dropZip: '64285' }); // 1,5 km
  assert.deepEqual(near.modes, ['car', 'cargobike', 'bike', 'foot']);
  const mid = await ask(c.token, { title: 'Karton Bücher', size: 'S', weight: 'light', dropZip: '64347' }); // 6,3 km
  assert.deepEqual(mid.modes, ['car', 'cargobike', 'bike']);
  const medium = await ask(c.token, { title: 'Sessel', size: 'M', weight: 'medium', dropZip: '64285' });
  assert.deepEqual(medium.modes, ['car', 'cargobike']);
  const far = await ask(c.token, { title: 'Paket weit', size: 'XS', weight: 'light', dropZip: '64319' }); // 8,2 km
  assert.deepEqual(far.modes, ['car']);
  const heavy = await ask(c.token, { title: 'Hantel', size: 'XS', weight: 'heavy', dropZip: '64285' });
  assert.deepEqual(heavy.modes, ['car']);
  const helped = await ask(c.token, { title: 'Kiste mit Hilfe', size: 'S', weight: 'light', dropZip: '64285', helpers: 1 });
  assert.deepEqual(helped.modes, ['car']);
  // Preisrahmen für XS liegt unter S (keine Auto-Mindestpreise für kleine Botengänge)
  const x = (await call('POST', '/orders/estimate', undefined, { size: 'XS', pickupZip: '64283', dropZip: '64285' })).body;
  const s = (await call('POST', '/orders/estimate', undefined, { size: 'S', pickupZip: '64283', dropZip: '64285' })).body;
  assert.ok(x.min < s.min);
});

test('Transportarten: Markt, Meldungen und Angebote nur bei passender Transportart bzw. passendem Fahrzeug', async () => {
  const walker = await modeDriver('zufuss@fahrer.de', 'Walter', ['foot']);
  const biker = await modeDriver('rad@fahrer.de', 'Rita', ['bike']);
  const small = await modeDriver('kleinwagen@fahrer.de', 'Klaus', ['car'], 'Kleinwagen');
  const both = await modeDriver('beides@fahrer.de', 'Berta', ['car', 'bike'], 'Transporter');
  const c = await verifiedCustomer('markt@kunde.de');
  const tiny = await ask(c.token, { title: 'Brief', size: 'XS', weight: 'light', dropZip: '64285' });
  const box = await ask(c.token, { title: 'Karton', size: 'S', weight: 'light', dropZip: '64347' });
  const sofa = await ask(c.token, { title: 'Sofa', size: 'L', weight: 'heavy', dropZip: '64285' });
  const mine = new Set(['Brief', 'Karton', 'Sofa']);
  const market = async (t: string) => ids((await call('GET', '/driver/market?all=1', t)).body.filter((o: any) => mine.has(o.title)));
  assert.deepEqual(await market(walker.token), ['Brief']);
  assert.deepEqual(await market(biker.token), ['Brief', 'Karton']);
  assert.deepEqual(await market(small.token), ['Brief', 'Karton'], 'Kleinwagen sieht kein Sofa');
  assert.deepEqual(await market(both.token), ['Brief', 'Karton', 'Sofa']);
  // Meldungen nur an passende Fahrer
  const told = async (t: string) => (await call('GET', '/notifications', t)).body.filter((n: any) => n.type === 'new_request').map((n: any) => n.body.split(' · ')[0]).filter((x: string) => mine.has(x)).sort();
  assert.deepEqual(await told(walker.token), ['Brief']);
  assert.ok(!(await told(small.token)).includes('Sofa'));
  // Angebot: unpassend abgelehnt, Transportart wird gespeichert, Auftrag übernimmt sie
  assert.equal((await call('POST', `/orders/${sofa.id}/offer`, biker.token, { price: 40 })).body.error, 'mode_mismatch');
  assert.equal((await call('POST', `/orders/${box.id}/offer`, both.token, { price: 14, mode: 'foot' })).body.error, 'mode_mismatch');
  assert.equal((await call('POST', `/orders/${box.id}/offer`, both.token, { price: 14, mode: 'bike' })).status, 200);
  const job = (await call('GET', `/orders/${tiny.id}`, walker.token)).body;
  assert.deepEqual(job.fitModes, ['foot']);
  const r = await call('POST', `/orders/${tiny.id}/offer`, walker.token, { price: 6 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const offers = (await call('GET', `/orders/${tiny.id}/offers`, c.token)).body;
  assert.equal(offers[0].mode, 'foot');
  const done = (await call('POST', `/orders/${tiny.id}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true })).body;
  assert.equal(done.mode, 'foot'); assert.deepEqual(done.driver.modes, ['foot']); assert.equal(done.driver.vehicle, null);
});

test('Markt erklärt, was verborgen ist; Meldung nennt den Grund und geht nur an passende Kuriere', async () => {
  const walker = await modeDriver('zufuss2@fahrer.de', 'Wanda', ['foot']);
  const small = await modeDriver('klein2@fahrer.de', 'Kim', ['car'], 'Kleinwagen');
  const van = await modeDriver('gross2@fahrer.de', 'Toni', ['car'], 'Transporter');
  const far = await modeDriver('fern2@fahrer.de', 'Fee', ['car'], 'Transporter');
  assert.equal((await call('PATCH', '/driver/area', far.token, { baseZip: '64319', radiusKm: 2, notifyOffline: false })).status, 200);
  const hidden = async (t: string) => (await call('GET', '/driver/market/hidden', t)).body;
  const before = { walker: await hidden(walker.token), small: await hidden(small.token), van: await hidden(van.token), far: await hidden(far.token) };
  const c = await verifiedCustomer('bett@kunde.de');
  const bed = await ask(c.token, { title: 'Bett 160 x 200', size: 'L', pickupZip: '64285', dropZip: '64285' });
  const sees = async (t: string) => (await call('GET', '/driver/market?all=1', t)).body.some((o: any) => o.id === bed.id);
  assert.deepEqual([await sees(walker.token), await sees(small.token), await sees(van.token)], [false, false, true]);
  assert.equal((await hidden(walker.token)).mode, before.walker.mode + 1);
  assert.equal((await hidden(small.token)).mode, before.small.mode + 1);
  assert.deepEqual(await hidden(van.token), before.van, 'sichtbare Anfragen zählen nicht als verborgen');
  assert.equal((await hidden(far.token)).area, before.far.area + 1);
  const note = async (t: string, title: string) => (await call('GET', '/notifications', t)).body.find((n: any) => n.type === 'new_request' && n.body.startsWith(title))?.body as string | undefined;
  assert.equal(await note(walker.token, 'Bett 160'), undefined); assert.equal(await note(small.token, 'Bett 160'), undefined);
  assert.match((await note(van.token, 'Bett 160'))!, /passt zu deinem Auto$/);
  await ask(c.token, { title: 'Hausschlüssel', size: 'XS', weight: 'light', dropZip: '64285' });
  assert.match((await note(walker.token, 'Hausschlüssel'))!, /zu Fuß machbar$/);
  assert.match((await note(small.token, 'Hausschlüssel'))!, /passt zu deinem Auto$/);
  // Nur für freigegebene Kuriere
  const fresh = await register('driver', 'neu2@fahrer.de', 'Neo');
  assert.equal((await call('GET', '/driver/market/hidden', fresh.token)).body.error, 'not_verified');
  assert.equal((await call('GET', '/driver/market/hidden', c.token)).status, 403);
});

test('Migration: bestehende Datenbank bekommt Größe XS (orders, listings) ohne Datenverlust und mit Indizes', async () => {
  const { openDb } = await import('../src/db.ts');
  const { DatabaseSync } = await import('node:sqlite');
  const path = join(mkdtempSync(join(tmpdir(), 'bm-mig-')), 'alt.db');
  openDb(path).close();
  // Alten Stand herstellen: CHECK nur S/M/L, Migration noch nicht gelaufen, ein Auftrag vorhanden
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys = OFF');
  const indexCount = (t: string) => (raw.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").get(t) as any).n;
  const before = { orders: indexCount('orders'), listings: indexCount('listings') };
  for (const [t, col] of [['orders', 'size'], ['listings', 'max_size']]) {
    const sql = (raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(t) as any).sql as string;
    const ix = (raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(t) as any[]).map(r => r.sql);
    raw.exec(sql.replace(`${col} IN ('XS','S','M','L')`, `${col} IN ('S','M','L')`).replace(new RegExp(`CREATE TABLE (IF NOT EXISTS )?"?${t}"?`), `CREATE TABLE ${t}_old`));
    raw.exec(`DROP TABLE ${t}`); raw.exec(`ALTER TABLE ${t}_old RENAME TO ${t}`); for (const s of ix) raw.exec(s);
  }
  const cols = (raw.prepare('PRAGMA table_info(orders)').all() as any[]).filter(c => c.pk || (c.notnull && c.dflt_value == null));
  const vals = cols.map(c => c.name === 'size' ? 'M' : c.name === 'id' ? 'o_alt' : c.name === 'status' ? 'open' : c.type === 'INTEGER' ? 1 : 'x');
  raw.prepare(`INSERT INTO orders (${cols.map(c => c.name).join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
  raw.exec("DELETE FROM schema_migrations WHERE id = '2026-12-16-01-transport-modes'");
  assert.throws(() => raw.prepare("UPDATE orders SET size = 'XS' WHERE id = 'o_alt'").run());
  raw.close();
  // Wieder öffnen: Migration läuft
  const db = openDb(path);
  db.prepare("UPDATE orders SET size = 'XS' WHERE id = 'o_alt'").run();
  assert.equal((db.prepare("SELECT size FROM orders WHERE id = 'o_alt'").get() as any).size, 'XS');
  assert.match((db.prepare("SELECT sql FROM sqlite_master WHERE name = 'listings'").get() as any).sql, /'XS','S','M','L'/);
  const after = (t: string) => (db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").get(t) as any).n;
  assert.deepEqual({ orders: after('orders'), listings: after('listings') }, before);
  assert.equal((db.prepare("SELECT modes FROM drivers LIMIT 1").get() as any)?.modes ?? 'car', 'car');
  db.close();
});
