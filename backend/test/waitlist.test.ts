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
