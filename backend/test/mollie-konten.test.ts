/* Mollie-Konten für Kuriere und Transportunternehmen (Schritt 3, Eigentümer 22.12.2026) – nur gegen die Attrappe. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
process.env.PAYMENT_PROVIDER = 'mollie';
process.env.MOLLIE_API_KEY = 'test_' + 'A'.repeat(30);
process.env.MOLLIE_CLIENT_ID = 'app_' + 'C'.repeat(20);
process.env.MOLLIE_CLIENT_SECRET = 'S'.repeat(32);
process.env.MOLLIE_ACCESS_TOKEN = 'access_' + 'T'.repeat(20);
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, run, now, id } = await import('../src/db.ts');
const { hashPassword } = await import('../src/auth.ts');
const { termsStamp } = await import('../src/terms.ts');
const M = await import('../src/mollie.ts');
const { createMollieFake } = await import('../src/mollie-fake.ts');
const { refreshAccounts } = await import('../src/mollieconnect.ts');
const fake = createMollieFake();
M.useMollieTransport(fake.transport);
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.body ? (() => { try { return r.json(); } catch { return r.body; } })() : null, location: r.headers.location as string | undefined }; };
const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const k = await login(TEST_ACCOUNTS[0].email), f = await login(TEST_ACCOUNTS[1].email), firm = await login(TEST_ACCOUNTS[2].email);
await call('POST', '/driver/online', f, { online: true });
const uidOf = (email: string) => one('SELECT id FROM users WHERE email = ?', email)!.id as string;
const driverId = uidOf(TEST_ACCOUNTS[1].email), firmId = uidOf(TEST_ACCOUNTS[2].email);
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const newOrder = async (title: string) => (await call('POST', '/orders', k, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[1] })).body;
const linkIdOf = (url: string) => new URL(url).pathname.split('/').pop()!;
const stateOf = (url: string) => new URL(url).searchParams.get('state')!;

// Teamfahrer des Unternehmens (wie nach POST /api/company/join)
const empId = id('u');
run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, terms_version, created_at)
     VALUES (?, 'driver', 'team@test.de', ?, 'Team', 'Fahrer', '+491510000099', 1, 'verified', 1, '01.01.1990', ?, ?)`, empId, hashPassword(TEST_PASSWORD), termsStamp(), now());
run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, account_type, company_id) VALUES (?, 'verified', 'ok', ?, 0, 'employee', ?)`, empId, now(), firmId);
const emp = await login('team@test.de');

test('Startwerte: Konto nötig, nicht bereit, Einrichtung eingeschaltet; Teamfahrer brauchen keins', async () => {
  const me = (await call('GET', '/me', f)).body;
  assert.deepEqual({ required: me.driver.payoutAccount.required, ready: me.driver.payoutAccount.ready, status: me.driver.payoutAccount.status, enabled: me.driver.payoutAccount.enabled }, { required: true, ready: false, status: 'none', enabled: true });
  const e = (await call('GET', '/me', emp)).body;
  assert.equal(e.driver.payoutAccount.required, false); assert.equal(e.driver.payoutAccount.viaCompany, true);
  const r = await call('POST', '/driver/mollie/link', emp, {});
  assert.equal(r.status, 403); assert.equal(r.body.error, 'employee');
  assert.deepEqual(M.connectMissing({ apiKey: '', clientId: '', clientSecret: '', accessToken: '' }), ['MOLLIE_CLIENT_ID', 'MOLLIE_CLIENT_SECRET', 'MOLLIE_ACCESS_TOKEN']);
});

test('Alte IBAN- und SEPA-Wege sind gesperrt, solange Mollie aktiv ist', async () => {
  let r = await call('PUT', '/driver/payout-account', f, { holder: 'Fahrer Test', iban: 'DE89370400440532013000', password: TEST_PASSWORD });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'mollie_active');
  r = await call('POST', '/driver/payouts', f);
  assert.equal(r.status, 409); assert.equal(r.body.error, 'mollie_active');
  assert.equal(one('SELECT COUNT(*) n FROM payout_accounts WHERE user_id = ?', driverId)!.n, 0);
});

test('Kurier: Adresse Pflicht, Client Link vorausgefüllt, Rücksprung verbindet das Konto, Prüfung durch Mollie, dann Angebot', async () => {
  let r = await call('POST', '/driver/mollie/link', f, {});
  assert.equal(r.status, 400);
  r = await call('POST', '/driver/mollie/link', f, { street: 'Rheinstraße 5', zip: '64283', city: 'Darmstadt' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const url = new URL(r.body.url);
  assert.equal(url.origin, 'https://my.mollie.com');
  assert.equal(url.searchParams.get('client_id'), process.env.MOLLIE_CLIENT_ID);
  assert.equal(url.searchParams.get('scope'), 'onboarding.read onboarding.write organizations.read');
  assert.match(url.searchParams.get('redirect_uri')!, /\/api\/mollie\/oauth\/callback$/);
  assert.ok(stateOf(r.body.url).length >= 30);
  const cl = fake.clientLinks.get(linkIdOf(r.body.url))!;
  assert.deepEqual({ name: cl.body.name, email: cl.body.owner.email, zip: cl.body.address.postalCode, country: cl.body.address.country }, { name: 'Fahrer Test', email: TEST_ACCOUNTS[1].email, zip: '64283', country: 'DE' });
  // Nur der Hash des state liegt in der Datenbank
  const row = one('SELECT * FROM mollie_accounts WHERE user_id = ?', driverId)!;
  assert.equal(row.onboarding_status, 'link_created'); assert.notEqual(row.state_hash, stateOf(r.body.url)); assert.equal(row.test, 1);

  const { code, orgId } = fake.authorize(linkIdOf(r.body.url));
  const cb = await call('GET', `/mollie/oauth/callback?code=${code}&state=${encodeURIComponent(stateOf(r.body.url))}`);
  assert.equal(cb.status, 302); assert.match(cb.location!, /\/app\/driver\/payout-account\?mollie=ok$/);
  const acc = one('SELECT * FROM mollie_accounts WHERE user_id = ?', driverId)!;
  assert.equal(acc.organization_id, orgId); assert.equal(acc.onboarding_status, 'needs-data'); assert.equal(acc.can_receive, 0); assert.equal(acc.state_hash, null);
  // Tokens nur verschlüsselt
  assert.ok(acc.refresh_token_enc && !String(acc.refresh_token_enc).includes('refresh_'));
  assert.ok(acc.access_token_enc && !String(acc.access_token_enc).includes('access_'));
  // Gleicher state ein zweites Mal → abgelehnt
  assert.match((await call('GET', `/mollie/oauth/callback?code=${code}&state=${encodeURIComponent(stateOf(r.body.url))}`)).location!, /mollie=abgelaufen/);
  // Angebot weiter gesperrt; App bekommt den Link zu Mollies Assistenten, aber nie Tokens oder Konto-ID
  const o = await newOrder('Kommode');
  assert.equal((await call('POST', `/orders/${o.id}/offer`, f, { price: 25 })).body.error, 'payout_account_required');
  const st = (await call('GET', '/driver/mollie', f)).body;
  assert.equal(st.needsData, true); assert.match(st.dashboardUrl, /^https:\/\/my\.mollie\.com\//);
  assert.ok(!JSON.stringify(st).includes(orgId) && !JSON.stringify(st).includes('access_'));
  // Mollie prüft fertig → Job erneuert den Token und übernimmt den Stand → Benachrichtigung → Angebot geht
  fake.setOnboarding(orgId, 'in-review');
  assert.equal((await call('POST', '/driver/mollie/refresh', f)).body.status, 'in-review');
  fake.setOnboarding(orgId, 'completed');
  run('UPDATE mollie_accounts SET checked_at = 0, token_expires_at = 0 WHERE user_id = ?', driverId);
  assert.deepEqual(await refreshAccounts(), { checked: 1, errors: 0 });
  assert.equal((await call('GET', '/me', f)).body.driver.payoutAccount.ready, true);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'payout_account_ready'`, driverId));
  const ok = await call('POST', `/orders/${o.id}/offer`, f, { price: 25 });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  // Fertiges Konto: kein neuer Link
  assert.equal((await call('POST', '/driver/mollie/link', f, { street: 'Rheinstraße 5', zip: '64283', city: 'Darmstadt' })).body.error, 'already_ready');
});

test('Transportunternehmen: Konto läuft auf die Firma (Name und Anschrift aus den Firmendaten)', async () => {
  const r = await call('POST', '/driver/mollie/link', firm, { street: 'wird ignoriert', zip: '00000', city: 'x' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const cl = fake.clientLinks.get(linkIdOf(r.body.url))!;
  assert.deepEqual({ name: cl.body.name, street: cl.body.address.streetAndNumber, zip: cl.body.address.postalCode, city: cl.body.address.city }, { name: 'Firma Test GmbH', street: 'Teststraße 1', zip: '64283', city: 'Darmstadt' });
  const { code, orgId } = fake.authorize(linkIdOf(r.body.url));
  fake.setOnboarding(orgId, 'completed');
  assert.match((await call('GET', `/mollie/oauth/callback?code=${code}&state=${encodeURIComponent(stateOf(r.body.url))}`)).location!, /mollie=ok/);
  assert.equal((await call('GET', '/me', firm)).body.driver.payoutAccount.ready, true);
  // Teamfahrer bleiben ohne eigenes Konto
  assert.equal(one('SELECT COUNT(*) n FROM mollie_accounts WHERE user_id = ?', empId)!.n, 0);
});

test('Rücksprung: Abbruch, unbekannter state, abgelaufener state, Mollie-Konto schon vergeben', async () => {
  const cust = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'kurier2@test.de', password: TEST_PASSWORD, firstName: 'Zweiter', lastName: 'Kurier', phone: '+491510000077', acceptTerms: true });
  assert.equal(cust.status, 200, JSON.stringify(cust.body));
  const k2 = cust.body.token as string, k2id = uidOf('kurier2@test.de');
  run('UPDATE users SET phone_verified = 1, email_verified = 1 WHERE id = ?', k2id);
  run(`INSERT OR IGNORE INTO drivers (user_id, verification, selfie_status, online, account_type) VALUES (?, 'verified', 'ok', 0, 'individual')`, k2id);
  const link = async () => (await call('POST', '/driver/mollie/link', k2, { street: 'Luisenplatz 1', zip: '64283', city: 'Darmstadt' })).body.url as string;
  // Abbruch bei Mollie
  let u = await link();
  assert.match((await call('GET', `/mollie/oauth/callback?error=access_denied&state=${encodeURIComponent(stateOf(u))}`)).location!, /mollie=abgebrochen/);
  // Unbekannter state
  assert.match((await call('GET', '/mollie/oauth/callback?code=x&state=falsch')).location!, /mollie=abgelaufen/);
  // Abgelaufen (älter als 24 h)
  u = await link();
  run('UPDATE mollie_accounts SET updated_at = ? WHERE user_id = ?', now() - 25 * 60 * 60 * 1000, k2id);
  assert.match((await call('GET', `/mollie/oauth/callback?code=x&state=${encodeURIComponent(stateOf(u))}`)).location!, /mollie=abgelaufen/);
  // Ein Mollie-Konto gehört genau einem BringMove-Konto: der Fake gibt beim Autorisieren das Konto des ersten Kuriers zurück
  u = await link();
  const taken = one('SELECT organization_id FROM mollie_accounts WHERE user_id = ?', driverId)!.organization_id as string;
  fake.clientLinks.get(linkIdOf(u))!.orgId = taken; // Attrappe: dieser Link führt zum schon verbundenen Konto
  const again = fake.authorize(linkIdOf(u)).code;
  assert.match((await call('GET', `/mollie/oauth/callback?code=${again}&state=${encodeURIComponent(stateOf(u))}`)).location!, /mollie=vergeben/);
  assert.equal(one('SELECT organization_id FROM mollie_accounts WHERE user_id = ?', k2id)!.organization_id, null);
  // Mollie nicht erreichbar → „fehler“, nichts gespeichert
  u = await link();
  const c3 = fake.authorize(linkIdOf(u)).code;
  fake.failNext(503);
  assert.match((await call('GET', `/mollie/oauth/callback?code=${c3}&state=${encodeURIComponent(stateOf(u))}`)).location!, /mollie=fehler/);
  assert.equal(one('SELECT refresh_token_enc FROM mollie_accounts WHERE user_id = ?', k2id)!.refresh_token_enc, null);
});

test('Datenauskunft nennt den Stand, nie Tokens', async () => {
  const ex = JSON.stringify((await call('GET', '/me/export', f)).body);
  assert.ok(ex.includes('completed'));
  assert.ok(!ex.includes('access_') && !ex.includes('refresh_') && !ex.includes('token'));
});
