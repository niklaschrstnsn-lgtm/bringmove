import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { ensureOwnerAccounts, OWNER_ACCOUNTS, OWNER_PASSWORD } = await import('../src/owner-accounts.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

test('Testkonten des Eigentümers: Kunde, Fahrer, Firma – sofort nutzbar, nur einmal angelegt', async () => {
  assert.equal(ensureOwnerAccounts(), 3);
  assert.equal(ensureOwnerAccounts(), 0, 'kein zweites Mal');
  const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: OWNER_PASSWORD })).body;
  const k = await login(OWNER_ACCOUNTS[0].email);
  assert.equal(k.user.role, 'customer'); assert.equal(k.user.registration.done, 3);
  const f = await login(OWNER_ACCOUNTS[1].email);
  assert.equal(f.user.driver.verification, 'verified');
  assert.equal((await call('POST', '/driver/online', f.token, { online: true })).body.driver.online, true, 'Fahrer kann online gehen');
  const u = await login(OWNER_ACCOUNTS[2].email);
  assert.equal(u.user.accountType, 'company'); assert.equal(u.user.company.name, 'Testfirma Niklas');
  assert.equal((await call('POST', '/driver/online', u.token, { online: true })).body.driver.online, true, 'Firma kann online gehen');
  // Kunde kann sofort anfragen
  const meta = (await call('GET', '/meta')).body;
  const r = await call('POST', '/orders', k.token, { title: 'Kommode', category: 'Möbel', size: 'M', value: 50, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), slot: meta.slots[2] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('In Produktion werden keine Testkonten angelegt', async () => {
  const { config } = await import('../src/config.ts');
  const dev = config.dev; config.dev = false;
  try { assert.equal(ensureOwnerAccounts(), 0); } finally { config.dev = dev; }
});

test('Tragehilfe: Helfer, Stockwerk und Aufzug landen im Auftrag und in der Preisspanne', async () => {
  ensureOwnerAccounts();
  const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: OWNER_PASSWORD })).body.token as string;
  const k = await login(OWNER_ACCOUNTS[0].email), f = await login(OWNER_ACCOUNTS[1].email);
  const meta = (await call('GET', '/meta')).body;
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const base = { title: 'Kleiderschrank', category: 'Möbel', size: 'L', value: 90, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] };
  assert.equal((await call('POST', '/orders', k, { ...base, helpers: 3 })).status, 400, 'höchstens 2 Helfer');
  const r = await call('POST', '/orders', k, { ...base, helpers: 2, pickupFloor: 3, pickupElevator: false, dropFloor: 2, dropElevator: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.carry, { helpers: 2, pickupFloor: 3, pickupElevator: false, dropFloor: 2, dropElevator: true });
  await call('POST', '/driver/online', f, { online: true });
  const job = (await call('GET', '/driver/market', f)).body.find((o: any) => o.id === r.body.id);
  assert.equal(job.carry.helpers, 2);
  assert.deepEqual(job.priceHint, { min: 28 + 30 + 6, max: 40 + 30 + 6 }, 'Größe L + 2 Helfer + 3 Stockwerke ohne Aufzug');
  // Ohne Angaben: keine Helfer, Erdgeschoss
  const r2 = await call('POST', '/orders', k, { ...base, title: 'Lampe', size: 'S' });
  assert.deepEqual(r2.body.carry, { helpers: 0, pickupFloor: 0, pickupElevator: false, dropFloor: 0, dropElevator: false });
});
