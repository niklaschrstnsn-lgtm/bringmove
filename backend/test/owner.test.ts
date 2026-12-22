import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts: ensureOwnerAccounts, TEST_ACCOUNTS: OWNER_ACCOUNTS, TEST_PASSWORD: OWNER_PASSWORD } = await import('./fixtures.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

test('Testkonten: Kunde, Fahrer, Firma – sofort nutzbar, nur einmal angelegt', async () => {
  assert.equal(ensureOwnerAccounts(), 3);
  assert.equal(ensureOwnerAccounts(), 0, 'kein zweites Mal');
  const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: OWNER_PASSWORD })).body;
  const k = await login(OWNER_ACCOUNTS[0].email);
  assert.equal(k.user.role, 'customer'); assert.equal(k.user.registration.done, k.user.registration.steps);
  const f = await login(OWNER_ACCOUNTS[1].email);
  assert.equal(f.user.driver.verification, 'verified');
  assert.equal((await call('POST', '/driver/online', f.token, { online: true })).body.driver.online, true, 'Fahrer kann online gehen');
  const u = await login(OWNER_ACCOUNTS[2].email);
  assert.equal(u.user.accountType, 'company'); assert.equal(u.user.company.name, 'Firma Test GmbH');
  assert.equal((await call('POST', '/driver/online', u.token, { online: true })).body.driver.online, true, 'Firma kann online gehen');
  // Kunde kann sofort anfragen
  const meta = (await call('GET', '/meta')).body;
  const r = await call('POST', '/orders', k.token, { title: 'Kommode', category: 'Möbel', size: 'M', value: 50, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), slot: meta.slots[2] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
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
  // Entfernung zwischen den Stadtteilen zählt erst ab 4 km (1 €/km) – hier je nach Strecke 0 oder mehr
  const dist = Math.min(15, Math.round(Math.max(0, (job.priceHint.km ?? 0) - 4)));
  assert.equal(job.priceHint.min, 28 + 30 + 6 + dist, 'Größe L + 2 Helfer + 3 Stockwerke ohne Aufzug (+ Entfernung)');
  assert.equal(job.priceHint.max, 40 + 30 + 6 + dist);

  // Ohne Angaben: keine Helfer, Erdgeschoss
  const r2 = await call('POST', '/orders', k, { ...base, title: 'Lampe', size: 'S' });
  assert.deepEqual(r2.body.carry, { helpers: 0, pickupFloor: 0, pickupElevator: false, dropFloor: 0, dropElevator: false });
});

test('Offline kommen Meldungen zu neuen Aufträgen nur nach ausdrücklichem Einschalten', async () => {
  ensureOwnerAccounts();
  const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: OWNER_PASSWORD })).body.token as string;
  const k = await login(OWNER_ACCOUNTS[0].email), f = await login(OWNER_ACCOUNTS[1].email);
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const order = async (title: string) => { const r = await call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Verkauf', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 45', dropZip: '64283', date: day, slot: '16:00–18:00' }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  const got = async (title: string) => (await call('GET', '/notifications', f)).body.some((n: any) => n.type === 'new_request' && n.body.includes(title));
  const { one } = await import('../src/db.ts');
  assert.equal(one(`SELECT dflt_value v FROM pragma_table_info('drivers') WHERE name = 'notify_offline'`)!.v, '0', 'bei der Anmeldung aus');
  await call('POST', '/driver/online', f, { online: false });
  // Nicht gesetzt oder kein echtes „ja“ → bleibt aus
  for (const v of [undefined, 'true', 1]) assert.equal((await call('PATCH', '/driver/area', f, { baseZip: '64285', radiusKm: 10, notifyOffline: v })).body.notifyOffline, false);
  await order('Hocker ohne Opt-in'); assert.equal(await got('Hocker ohne Opt-in'), false);
  await call('PATCH', '/driver/area', f, { baseZip: '64285', radiusKm: 10, notifyOffline: true });
  await order('Hocker mit Opt-in'); assert.equal(await got('Hocker mit Opt-in'), true);
  await call('PATCH', '/driver/area', f, { baseZip: '64285', radiusKm: 10, notifyOffline: false });
  await order('Hocker wieder aus'); assert.equal(await got('Hocker wieder aus'), false);
});

test('Umkreis: Markt und Benachrichtigungen nur im eingestellten Umkreis, auch offline auf Wunsch, „wieder frei“ nach Storno', async () => {
  ensureOwnerAccounts();
  const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: OWNER_PASSWORD })).body.token as string;
  const k = await login(OWNER_ACCOUNTS[0].email), f = await login(OWNER_ACCOUNTS[1].email), u = await login(OWNER_ACCOUNTS[2].email);
  const meta = (await call('GET', '/meta')).body;
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const order = (title: string) => call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[4] });
  const notes = async (t: string) => (await call('GET', '/notifications', t)).body.filter((n: any) => n.type === 'new_request').map((n: any) => n.title + ' | ' + n.body);

  // Fahrer: Kranichstein, 2 km, online. Firma: Kranichstein, 5 km, offline – aber „auch offline benachrichtigen“
  assert.equal((await call('PATCH', '/driver/area', f, { baseZip: '64289', radiusKm: 3 })).status, 400, 'nur feste Stufen');
  let r = await call('PATCH', '/driver/area', f, { baseZip: '64289', radiusKm: 2, notifyOffline: false });
  assert.deepEqual(r.body, { baseZip: '64289', baseDistrict: 'Darmstadt-Kranichstein', radiusKm: 2, notifyOffline: false });
  await call('POST', '/driver/online', f, { online: true });
  await call('PATCH', '/driver/area', u, { baseZip: '64289', radiusKm: 5, notifyOffline: true });
  await call('POST', '/driver/online', u, { online: false });

  const o = (await order('Stuhl Umkreis')).body;
  assert.ok(!(await notes(f)).some((n: string) => n.includes('Stuhl Umkreis')), 'Bessungen liegt außerhalb von 2 km');
  assert.ok((await notes(u)).some((n: string) => n.includes('Stuhl Umkreis') && /km entfernt/.test(n)), 'Firma im 5-km-Umkreis, offline benachrichtigt');
  assert.ok(!(await call('GET', '/driver/market', f)).body.some((x: any) => x.id === o.id), 'Markt filtert nach Umkreis');
  const all = (await call('GET', '/driver/market?all=1', f)).body.find((x: any) => x.id === o.id);
  assert.ok(all && all.distanceKm > 2, 'mit „alle anzeigen“ sichtbar, mit Entfernung');
  assert.equal((await call('GET', '/me', f)).body.driver.workArea.radiusKm, 2);

  // Firma übernimmt und storniert → Fahrer mit größerem Umkreis bekommt „wieder frei“
  await call('PATCH', '/driver/area', f, { baseZip: '64289', radiusKm: 10, notifyOffline: false });
  await call('POST', '/driver/online', u, { online: true });
  await call('POST', `/orders/${o.id}/offer`, u, { price: 20 });
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true });
  assert.equal((await call('POST', `/orders/${o.id}/driver-cancel`, u, { reason: 'Fahrzeug defekt' })).status, 200);
  const after = await notes(f);
  assert.ok(after.some((n: string) => n.startsWith('Auftrag in deiner Nähe wieder frei') && n.includes('Stuhl Umkreis')), JSON.stringify(after));
});

test('Kunde: genau eine feste Lieferadresse, änderbar (Umzug), mit Stockwerk und Aufzug', async () => {
  ensureOwnerAccounts();
  const k = (await call('POST', '/auth/login', undefined, { email: OWNER_ACCOUNTS[0].email, password: OWNER_PASSWORD })).body.token;
  assert.equal((await call('GET', '/me', k)).body.homeAddress, null);
  assert.equal((await call('PUT', '/me/home-address', k, { street: 'Rheinstraße 5', zip: '60311' })).body.error, 'service_area');
  let r = await call('PUT', '/me/home-address', k, { street: 'Rheinstraße 5', zip: '64283', floor: 3, elevator: true });
  assert.deepEqual(r.body, { street: 'Rheinstraße 5', zip: '64283', district: 'Darmstadt-Mitte', floor: 3, elevator: true });
  r = await call('PUT', '/me/home-address', k, { street: 'Jägertorstraße 5', zip: '64289', floor: 0 }); // Umzug
  const me = (await call('GET', '/me', k)).body;
  assert.equal(me.homeAddress.street, 'Jägertorstraße 5'); assert.equal(me.addresses.length, 1, 'nie mehr als eine');
  await call('DELETE', '/me/home-address', k);
  assert.equal((await call('GET', '/me', k)).body.homeAddress, null);
});

test('Warenwert ist optional und ohne Obergrenze', async () => {
  ensureOwnerAccounts();
  const k = (await call('POST', '/auth/login', undefined, { email: OWNER_ACCOUNTS[0].email, password: OWNER_PASSWORD })).body.token;
  const meta = (await call('GET', '/meta')).body;
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const base = { title: 'Regal ohne Wert', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[2] };
  let r = await call('POST', '/orders', k, base);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.value, null);
  r = await call('POST', '/orders', k, { ...base, value: '' }); assert.equal(r.body.value, null);
  r = await call('POST', '/orders', k, { ...base, value: '45,50' }); assert.equal(r.body.value, 45.5);
  r = await call('POST', '/orders', k, { ...base, value: 850 }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.value, 850);
  assert.equal((await call('POST', '/orders', k, { ...base, value: 'viel' })).body.error, 'validation');
});
