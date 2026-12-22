import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { all } = await import('../src/db.ts');
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1), firm = await login(2);
await call('POST', '/driver/online', f, { online: true });
await call('POST', '/driver/online', firm, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

test('Angebot nennt die mitgebrachten Helfer; angenommen gilt die Helferzahl des Angebots', async () => {
  const o = (await call('POST', '/orders', k, { title: 'Schrank', category: 'Möbel', size: 'L', helpers: 2, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] })).body;
  assert.equal(o.carry.helpers, 2);
  assert.equal((await call('POST', `/orders/${o.id}/offer`, f, { price: 60, helpers: 3 })).status, 400, 'höchstens 2 Helfer');
  assert.equal((await call('POST', `/orders/${o.id}/offer`, f, { price: 60, helpers: 1 })).status, 200);
  assert.equal((await call('POST', `/orders/${o.id}/offer`, firm, { price: 75 })).status, 200, 'ohne Angabe: wie gewünscht');
  const mine = (await call('GET', `/orders/${o.id}`, f)).body.myOffer;
  assert.equal(mine.helpers, 1);
  const offers = (await call('GET', `/orders/${o.id}/offers`, k)).body;
  assert.deepEqual(offers.map((x: any) => [x.helpers, x.requestedHelpers]), [[1, 2], [2, 2]]);
  const ev = (await call('GET', `/orders/${o.id}`, k)).body.events.map((e: any) => e.text).join(' | ');
  assert.match(ev, /inkl\. 1 Helfer/);
  const done = (await call('POST', `/orders/${o.id}/offers/${offers[0].id}/accept`, k, { withdrawalConsent: true })).body;
  assert.equal(done.status, 'confirmed'); assert.equal(done.carry.helpers, 1, 'vereinbart: 1 Helfer');
  const firmOffer = (await call('GET', '/driver/offers', firm)).body[0];
  assert.equal(firmOffer.status, 'rejected'); assert.equal(firmOffer.helpers, 2);
});

test('Datenauskunft: eigene Daten ohne Geheimnisse, gedrosselt', async () => {
  const r = await call('GET', '/me/export', k);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.konto.email, TEST_ACCOUNTS[0].email);
  assert.ok(r.body.auftraegeAlsKunde.length >= 1);
  const text = JSON.stringify(r.body);
  assert.ok(!text.includes('scrypt$'), 'kein Passwort-Hash');
  for (const o of all('SELECT pickup_code, delivery_code FROM orders WHERE customer_id = ?', r.body.konto.id)) assert.ok(!text.includes(`"${o.pickup_code}"`) && !text.includes(`"${o.delivery_code}"`), 'keine Abhol-/Übergabecodes');
  assert.ok(!text.includes('iban_enc'), 'keine verschlüsselte IBAN');
  assert.equal((await call('GET', '/me/export', k)).status, 429, 'zweiter Abruf sofort danach gesperrt');
  const fx = (await call('GET', '/me/export', f)).body;
  assert.equal(fx.fahrer.pruefung, 'verified'); assert.equal(fx.auftraegeAlsFahrer[0].kunde, 'Kunde T.', 'Kunde nur mit Initial');
  assert.equal((await call('GET', '/me/export')).status, 401);
});

test('Textbausteine: Startvorlagen, nur Administration darf ändern, Audit', async () => {
  const { createStaff } = await import('../src/staff.ts');
  createStaff({ email: 'support@test.de', password: 'Sicher!Passwort1', firstName: 'Sup', lastName: 'Port', role: 'support' });
  createStaff({ email: 'admin@test.de', password: 'Sicher!Passwort1', firstName: 'Ad', lastName: 'Min', role: 'admin' });
  const st = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: 'Sicher!Passwort1' })).body.token as string;
  const sup = await st('support@test.de'), adm = await st('admin@test.de');
  const list = (await call('GET', '/staff/snippets', sup)).body;
  assert.ok(list.items.length >= 5); assert.ok(list.items.some((x: any) => x.body.includes('{vorname}')));
  assert.equal((await call('POST', '/staff/snippets', sup, { title: 'Test', category: 'Allgemein', body: 'Hallo {vorname}!' })).status, 403, 'Support darf nicht anlegen');
  assert.equal((await call('POST', '/staff/snippets', adm, { title: 'Test', category: 'Quatsch', body: 'Hallo {vorname}!' })).status, 400);
  const c = (await call('POST', '/staff/snippets', adm, { title: 'Abholung verschoben', category: 'Auftrag', body: 'Hallo {vorname}, neuer Termin steht.' })).body;
  assert.equal((await call('PATCH', `/staff/snippets/${c.id}`, adm, { title: 'Termin verschoben', category: 'Auftrag', body: 'Hallo {vorname}, der neue Termin steht.' })).body.title, 'Termin verschoben');
  assert.equal((await call('DELETE', `/staff/snippets/${c.id}`, adm)).status, 200);
  assert.equal((await call('GET', '/staff/snippets', k)).status, 403, 'Kunden haben keinen Zugriff');
  const audit = (await call('GET', '/staff/audit', adm)).body;
  const actions = (audit.items ?? audit).map((x: any) => x.action);
  assert.ok(actions.includes('Textbaustein angelegt') && actions.includes('Textbaustein gelöscht'));
});
