/* Zwei-Faktor-Anmeldung der Konsole: einrichten, Login mit Code, Code nur einmal, abschalten, Reset durch Inhaber */
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD } = await import('./fixtures.ts');
const { createStaff } = await import('../src/staff.ts');
const { codeFor, stepAt } = await import('../src/totp.ts');
const { run, one } = await import('../src/db.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
createStaff({ email: 'chefin@2fa.de', password: TEST_PASSWORD, firstName: 'Che', lastName: 'Fin', role: 'owner' });
createStaff({ email: 'support@2fa.de', password: TEST_PASSWORD, firstName: 'Sup', lastName: 'Port', role: 'support' });
const login = (email: string, code?: string) => call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD, code });

test('Einrichten, Anmelden mit Code, Code nur einmal gültig, Abschalten', async () => {
  const t = (await login('support@2fa.de')).body.token;
  assert.equal((await call('POST', '/staff/me/2fa/setup', t, { password: 'falsch' })).body.error, 'wrong_password');
  const setup = (await call('POST', '/staff/me/2fa/setup', t, { password: TEST_PASSWORD })).body;
  assert.match(setup.secret, /^[A-Z2-7]{32}$/); assert.match(setup.url, /^otpauth:\/\/totp\/.*secret=/);
  assert.equal(JSON.stringify(one('SELECT totp_pending FROM users WHERE email = ?', 'support@2fa.de')).includes(setup.secret), false, 'Schlüssel verschlüsselt gespeichert');
  assert.equal((await call('POST', '/staff/me/2fa/enable', t, { code: '000000' })).body.error, 'invalid_code');
  assert.equal((await call('POST', '/staff/me/2fa/enable', t, { code: codeFor(setup.secret, stepAt()) })).status, 200);
  assert.equal((await call('GET', '/staff/me', t)).body.twoFactor, true, 'eigene Sitzung läuft weiter');
});

test('Login verlangt den Code; derselbe Code gilt nicht zweimal', async () => {
  const t0 = (await login('chefin@2fa.de')).body.token;
  const setup = (await call('POST', '/staff/me/2fa/setup', t0, { password: TEST_PASSWORD })).body;
  // Zeitfenster immer frisch berechnen; „schon benutzt“ steuert der Test über totp_last_step (unabhängig vom 30-s-Takt)
  const rewind = () => run(`UPDATE users SET totp_last_step = ? WHERE email = 'chefin@2fa.de'`, stepAt() - 2);
  assert.equal((await call('POST', '/staff/me/2fa/enable', t0, { code: codeFor(setup.secret, stepAt()) })).status, 200);
  assert.equal((await call('GET', '/staff/me', t0)).body.twoFactor, true);
  assert.equal((await login('chefin@2fa.de')).body.error, 'code_required');
  const used = one(`SELECT totp_last_step s FROM users WHERE email = 'chefin@2fa.de'`)!.s as number;
  assert.equal((await login('chefin@2fa.de', codeFor(setup.secret, used))).body.error, 'invalid_code', 'schon benutzt');
  rewind();
  const code = codeFor(setup.secret, stepAt());
  const ok = await login('chefin@2fa.de', code);
  assert.equal(ok.status, 200); assert.ok(ok.body.token);
  assert.equal((await login('chefin@2fa.de', code)).body.error, 'invalid_code', 'Wiederholung abgelehnt');
  // Abschalten braucht Passwort + aktuellen Code
  assert.equal((await call('POST', '/staff/me/2fa/disable', ok.body.token, { password: TEST_PASSWORD, code: '123' })).body.error, 'invalid_code');
  rewind();
  assert.equal((await call('POST', '/staff/me/2fa/disable', ok.body.token, { password: TEST_PASSWORD, code: codeFor(setup.secret, stepAt()) })).status, 200);
  assert.equal((await login('chefin@2fa.de')).status, 200, 'ohne Code wieder möglich');
});

test('Inhaber setzt die Zwei-Faktor-Anmeldung eines Mitarbeiters zurück (Handy verloren)', async () => {
  run(`UPDATE users SET totp_secret = 'x', totp_enabled_at = 1 WHERE email = 'support@2fa.de'`);
  assert.equal((await login('support@2fa.de')).body.error, 'code_required');
  const owner = (await login('chefin@2fa.de')).body.token;
  const sup = one(`SELECT id FROM users WHERE email = 'support@2fa.de'`)!.id;
  const supTok = (await call('POST', '/staff/login', undefined, { email: 'chefin@2fa.de', password: TEST_PASSWORD })).body.token;
  assert.ok(supTok);
  const r = await call('POST', `/staff/team/${sup}/2fa-reset`, owner);
  assert.equal(r.status, 200); assert.equal(r.body.twoFactor, false);
  assert.equal((await login('support@2fa.de')).status, 200);
  assert.ok((await call('GET', '/staff/audit', owner)).body.some((a: any) => a.action === 'Zwei-Faktor-Anmeldung zurückgesetzt'));
});
