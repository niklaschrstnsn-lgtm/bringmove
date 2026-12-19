import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const site = mkdtempSync(join(tmpdir(), 'bm-site-'));
mkdirSync(join(site, 'fahrer'));
writeFileSync(join(site, 'index.html'), '<h1>Start</h1>');
writeFileSync(join(site, 'fahrer', 'index.html'), '<h1>Fahrer</h1>');
writeFileSync(join(site, '404.html'), '<h1>Nicht gefunden</h1>');

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.WEBSITE_DIR = site;
const { buildApp } = await import('../src/app.ts');
const { one } = await import('../src/db.ts');
const { resetThrottle } = await import('../src/waitlist.ts');
const app = await buildApp();

const post = async (payload: any) => { const r = await app.inject({ method: 'POST', url: '/api/waitlist', payload }); return { status: r.statusCode, body: r.json() }; };
const driver = { role: 'driver', email: 'Lea@Example.de', firstName: 'Lea', zip: '64283', vehicleType: 'Kombi', consent: true, page: '/fahrer', utm: { source: 'instagram', medium: 'paid_social', campaign: 'fahrer_start' } };

test('Fahrer trägt sich ein – mit Kampagnen-Parametern und PLZ-Prüfung', async () => {
  const r = await post(driver);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { ok: true, inArea: true, district: 'Darmstadt-Mitte', confirmationRequired: true });
  const row = one('SELECT * FROM waitlist WHERE email = ?', 'lea@example.de')!;
  assert.equal(row.utm_source, 'instagram'); assert.equal(row.vehicle_type, 'Kombi'); assert.equal(row.landing_path, '/fahrer');
});

test('Doppelte Eintragung aktualisiert still, kein Datenleck', async () => {
  const r = await post({ ...driver, zip: '60311' });
  assert.equal(r.status, 200);
  assert.equal(r.body.inArea, false);
  assert.equal(one('SELECT COUNT(*) n FROM waitlist')!.n, 1);
});

test('Validierung: Einwilligung, E-Mail, PLZ, Name, Fahrzeug', async () => {
  assert.equal((await post({ ...driver, consent: false })).body.error, 'consent');
  assert.equal((await post({ ...driver, consent: 'true' })).body.error, 'consent');
  assert.equal((await post({ ...driver, email: 'kein-at' })).body.error, 'email');
  assert.equal((await post({ ...driver, zip: '642' })).body.error, 'zip');
  assert.equal((await post({ ...driver, firstName: '' })).status, 400);
  assert.equal((await post({ ...driver, vehicleType: 'LKW 40t' })).body.error, 'vehicle');
  assert.equal((await post({ ...driver, role: 'admin' })).status, 400);
});

test('Kunden brauchen keinen Namen; Honeypot wird verworfen', async () => {
  const r = await post({ role: 'customer', email: 'kunde@example.de', zip: '64297', consent: true });
  assert.equal(r.status, 200); assert.equal(r.body.district, 'Darmstadt-Eberstadt');
  const bot = await post({ role: 'customer', email: 'bot@example.de', zip: '64297', consent: true, website: 'http://spam' });
  assert.equal(bot.status, 200);
  assert.equal(one('SELECT 1 x FROM waitlist WHERE email = ?', 'bot@example.de'), undefined);
});

test('Vierte Gruppe Marktplatz: getrennt gezählt, ohne Namen, mit Bestätigungs-Mail', async () => {
  const r = await post({ role: 'market', email: 'markt@example.de', zip: '64289', consent: true, utm: { source: 'fb', campaign: 'markt' } });
  assert.equal(r.status, 200);
  const row = one(`SELECT role, first_name FROM waitlist WHERE email = 'markt@example.de'`) as any;
  assert.equal(row.role, 'market');
  assert.equal(row.first_name, null);
  const firma = await post({ role: 'company', email: 'firma@example.de', firstName: 'Ana', companyName: 'Ana Transporte', zip: '64283', consent: true });
  assert.equal(firma.status, 200);
  const list = (await app.inject({ method: 'GET', url: '/api/admin/waitlist' })).json();
  assert.equal(list.byRole.market.total, 1);
  assert.equal(list.byRole.company.total, 1);
  assert.ok(list.byRole.customer.total >= 1);
  assert.ok(list.byRole.driver.total >= 1);
  assert.equal(list.byRole.market.confirmed, 0);
});

test('Migration: alte Warteliste bekommt die Gruppe Marktplatz, Einträge bleiben', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { MIGRATIONS } = await import('../src/migrations.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE waitlist (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('driver','customer','company')), email TEXT NOT NULL COLLATE NOCASE, UNIQUE (role, email))`);
  db.exec(`INSERT INTO waitlist VALUES ('a', 'driver', 'a@example.de')`);
  MIGRATIONS.find(m => m.id === '2026-12-11-01-waitlist-market')!.up(db as any);
  db.exec(`INSERT INTO waitlist VALUES ('b', 'market', 'a@example.de')`);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM waitlist').get() as any).n, 2);
  assert.throws(() => db.exec(`INSERT INTO waitlist VALUES ('c', 'admin', 'c@example.de')`));
});

test('Neue Gruppen Monteure/Dienstleister und Geschäfte: Pflichtfelder, getrennt gezählt, eigene Mail', async () => {
  const ohneName = await post({ role: 'provider', email: 'mont@example.de', zip: '64283', consent: true });
  assert.equal(ohneName.status, 400);
  assert.equal(ohneName.body.error, 'first_name');
  const mont = await post({ role: 'provider', email: 'mont@example.de', firstName: 'Mo', zip: '64283', consent: true, page: '/partner/' });
  assert.equal(mont.status, 200);
  const ohneLaden = await post({ role: 'shop', email: 'laden@example.de', firstName: 'Lu', zip: '64283', consent: true });
  assert.equal(ohneLaden.status, 400);
  assert.equal(ohneLaden.body.error, 'company_name');
  assert.match(ohneLaden.body.message, /Geschäfts/);
  const laden = await post({ role: 'shop', email: 'laden@example.de', firstName: 'Lu', companyName: 'Blumen Lu', zip: '64283', consent: true });
  assert.equal(laden.status, 200);
  const row = one(`SELECT role, first_name, company_name FROM waitlist WHERE email = 'laden@example.de'`) as any;
  assert.deepEqual({ ...row }, { role: 'shop', first_name: 'Lu', company_name: 'Blumen Lu' });
  // Monteure speichern keinen Firmennamen
  assert.equal((one(`SELECT company_name FROM waitlist WHERE email = 'mont@example.de'`) as any).company_name, null);
  const list = (await app.inject({ method: 'GET', url: '/api/admin/waitlist' })).json();
  assert.equal(list.byRole.provider.total, 1);
  assert.equal(list.byRole.shop.total, 1);
  const { templates } = await import('../src/email.ts');
  assert.match(templates.waitlistConfirm('shop', 'Lu', 't', 'w').subject, /Geschäfts/);
  assert.match(templates.waitlistConfirm('provider', 'Mo', 't', 'w').lines![0], /noch in Planung/);
  assert.match(templates.launch('provider', 'Mo', 'w').button!.url, /\/partner\/#anmelden$/);
  const dry = (await app.inject({ method: 'POST', url: '/api/admin/waitlist/notify', payload: { role: 'shop', dryRun: true } })).json();
  assert.equal(dry.ok, true);
});

test('Migration: Warteliste bekommt die Gruppen provider und shop, alle Einträge bleiben', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { MIGRATIONS } = await import('../src/migrations.ts');
  const db = new DatabaseSync(':memory:');
  // Stand nach der Migration vom 11.12.2026 (Text so, wie SQLite ihn nach dem Umbau speichert)
  db.exec(`CREATE TABLE waitlist (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('driver','customer','company','market')), email TEXT NOT NULL COLLATE NOCASE, zip TEXT, UNIQUE (role, email))`);
  db.exec(`INSERT INTO waitlist VALUES ('a', 'driver', 'a@example.de', '64283'), ('b', 'market', 'b@example.de', '10115')`);
  const m = MIGRATIONS.find(x => x.id === '2026-12-19-01-waitlist-provider-shop')!;
  m.up(db as any);
  assert.deepEqual(db.prepare('SELECT id, role, email, zip FROM waitlist ORDER BY id').all().map((r: any) => ({ ...r })), [
    { id: 'a', role: 'driver', email: 'a@example.de', zip: '64283' }, { id: 'b', role: 'market', email: 'b@example.de', zip: '10115' }]);
  db.exec(`INSERT INTO waitlist VALUES ('c', 'provider', 'c@example.de', '64283'), ('d', 'shop', 'c@example.de', '64283')`);
  assert.throws(() => db.exec(`INSERT INTO waitlist VALUES ('e', 'admin', 'e@example.de', '64283')`));
  assert.throws(() => db.exec(`INSERT INTO waitlist VALUES ('f', 'shop', 'C@example.de', '64283')`), /UNIQUE/);
  m.up(db as any); // zweiter Lauf ändert nichts
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM waitlist').get() as any).n, 4);
  // Kette ab ganz alter Tabelle: erst Marktplatz, dann die neuen Gruppen
  const old = new DatabaseSync(':memory:');
  old.exec(`CREATE TABLE waitlist (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('driver','customer','company')), email TEXT NOT NULL COLLATE NOCASE, UNIQUE (role, email))`);
  old.exec(`INSERT INTO waitlist VALUES ('a', 'company', 'a@example.de')`);
  MIGRATIONS.find(x => x.id === '2026-12-11-01-waitlist-market')!.up(old as any);
  m.up(old as any);
  old.exec(`INSERT INTO waitlist VALUES ('b', 'shop', 'a@example.de')`);
  assert.equal((old.prepare('SELECT COUNT(*) AS n FROM waitlist').get() as any).n, 2);
});

test('Drosselung greift nach zu vielen Versuchen', async () => {
  resetThrottle();
  let last = 0;
  for (let i = 0; i < 25; i++) last = (await post({ ...driver, email: `x${i}@example.de` })).status;
  assert.equal(last, 429);
});

test('Admin: Export als CSV und Löschung', async () => {
  const csv = await app.inject({ method: 'GET', url: '/api/admin/waitlist?format=csv' });
  assert.equal(csv.statusCode, 200);
  assert.match(csv.headers['content-type'] as string, /text\/csv/);
  assert.match(csv.body, /lea@example\.de/);
  const del = await app.inject({ method: 'DELETE', url: '/api/admin/waitlist', payload: { email: 'lea@example.de' } });
  assert.equal(del.json().deleted, 1);
});

test('Website wird mit sauberen URLs, Sicherheits-Headern und 404-Seite ausgeliefert', async () => {
  const home = await app.inject({ method: 'GET', url: '/' });
  assert.equal(home.statusCode, 200); assert.match(home.body, /Start/);
  assert.match(String(home.headers['content-security-policy']), /default-src 'self'/);
  const fahrer = await app.inject({ method: 'GET', url: '/fahrer/' });
  assert.equal(fahrer.statusCode, 200); assert.match(fahrer.body, /Fahrer/);
  const redirect = await app.inject({ method: 'GET', url: '/fahrer' });
  assert.ok([200, 301, 302].includes(redirect.statusCode));
  const missing = await app.inject({ method: 'GET', url: '/gibt-es-nicht' });
  assert.equal(missing.statusCode, 404); assert.match(missing.body, /Nicht gefunden/);
  const api404 = await app.inject({ method: 'GET', url: '/api/unbekannt' });
  assert.equal(api404.statusCode, 404); assert.equal(api404.json().error, 'not_found');
  assert.equal((await app.inject({ method: 'GET', url: '/api/health' })).statusCode, 200);
});

test('Löschfristen: unbestätigt nach 30 Tagen, nach Start-Benachrichtigung nach 6 Monaten', async () => {
  const { run } = await import('../src/db.ts');
  const { cleanupWaitlist } = await import('../src/waitlist.ts');
  resetThrottle();
  for (const email of ['alt@example.de', 'neu@example.de', 'info@example.de', 'aktiv@example.de'])
    assert.equal((await post({ role: 'customer', email, zip: '64283', consent: true })).status, 200);
  const day = 86_400_000, t = Date.now();
  run('UPDATE waitlist SET created_at = ? WHERE email = ?', t - 31 * day, 'alt@example.de');
  run('UPDATE waitlist SET confirmed_at = ?, notified_at = ? WHERE email = ?', t - 200 * day, t - 190 * day, 'info@example.de');
  run('UPDATE waitlist SET confirmed_at = ?, created_at = ? WHERE email = ?', t - 40 * day, t - 40 * day, 'aktiv@example.de');
  assert.equal(cleanupWaitlist(t), 2);
  assert.equal(one('SELECT 1 FROM waitlist WHERE email = ?', 'alt@example.de'), undefined);
  assert.equal(one('SELECT 1 FROM waitlist WHERE email = ?', 'info@example.de'), undefined);
  assert.ok(one('SELECT 1 FROM waitlist WHERE email = ?', 'neu@example.de'));
  assert.ok(one('SELECT 1 FROM waitlist WHERE email = ?', 'aktiv@example.de'));
});
