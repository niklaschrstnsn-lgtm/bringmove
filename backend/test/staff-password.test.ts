/* Konsole: „Passwort vergessen“ per E-Mail-Link und Hinweis-Mail nach jeder Anmeldung */
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD, createTestAccounts, TEST_ACCOUNTS } = await import('./fixtures.ts');
const { createStaff } = await import('../src/staff.ts');
const { deviceLabel } = await import('../src/email.ts');
const { run, one, all } = await import('../src/db.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any, ua?: string) => {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (ua) headers['user-agent'] = ua;
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  return { status: r.statusCode, body: r.json() };
};
const NEW_PW = 'Neues!Passwort2';
createStaff({ email: 'inhaber@pw.de', password: TEST_PASSWORD, firstName: 'In', lastName: 'Haber', role: 'owner' });
createStaff({ email: 'support@pw.de', password: TEST_PASSWORD, firstName: 'Sup', lastName: 'Port', role: 'support' });
createStaff({ email: 'zweifa@pw.de', password: TEST_PASSWORD, firstName: 'Zwei', lastName: 'Fa', role: 'support' });
createStaff({ email: 'weg@pw.de', password: TEST_PASSWORD, firstName: 'Ex', lastName: 'Kollege', role: 'support' });
createTestAccounts();
const login = (email: string, password = TEST_PASSWORD, ua?: string) => call('POST', '/staff/login', undefined, { email, password }, ua);
const mails = (to: string, template: string) => all('SELECT * FROM email_outbox WHERE to_email = ? AND template = ? ORDER BY id', to, template);
const lastToken = (to: string) => {
  const m = mails(to, 'staffPasswordReset').at(-1);
  const hit = m && /neues-passwort\?token=([^\s)\]>"]+)/.exec(String(m.body_text));
  return hit ? decodeURIComponent(hit[1]) : '';
};
// Der Versand läuft im Hintergrund (nicht abgewartet) – kurz warten, bis der Eintrag im Postausgang steht
const settle = () => new Promise(r => setTimeout(r, 20));

test('Gleiche Antwort für jede Adresse; Mail nur an aktive Konsolen-Zugänge', async () => {
  const forgot = (email: string) => call('POST', '/staff/password/forgot', undefined, { email });
  assert.equal((await forgot('kein-mail')).body.error, 'validation');
  const r1 = await forgot('inhaber@pw.de'), r2 = await forgot('gibtsnicht@pw.de'), r3 = await forgot(TEST_ACCOUNTS[0].email);
  assert.deepEqual([r1.status, r2.status, r3.status], [200, 200, 200]);
  assert.deepEqual(r1.body, r2.body); assert.deepEqual(r1.body, r3.body);
  await settle();
  assert.equal(mails('inhaber@pw.de', 'staffPasswordReset').length, 1);
  assert.equal(mails(TEST_ACCOUNTS[0].email, 'staffPasswordReset').length, 0, 'normale Kunden bekommen keinen Konsolen-Link');
  assert.equal(mails('gibtsnicht@pw.de', 'staffPasswordReset').length, 0);
  // deaktivierter Zugang: keine Mail
  run(`UPDATE staff SET active = 0 WHERE user_id = (SELECT id FROM users WHERE email = 'weg@pw.de')`);
  await forgot('weg@pw.de'); await settle();
  assert.equal(mails('weg@pw.de', 'staffPasswordReset').length, 0);
  // der Link zeigt auf die Konsole, nicht auf die App
  assert.match(String(mails('inhaber@pw.de', 'staffPasswordReset')[0].body_text), /\/console\/#\/neues-passwort\?token=/);
});

test('Neues Passwort: schwaches Passwort verbraucht den Link nicht, Link gilt nur einmal, Sitzungen enden', async () => {
  const old = (await login('support@pw.de')).body.token;
  assert.ok(old);
  await call('POST', '/staff/password/forgot', undefined, { email: 'support@pw.de' }); await settle();
  const token = lastToken('support@pw.de');
  assert.ok(token.length > 20);
  assert.equal((await call('POST', '/staff/password/reset', undefined, { token, password: 'kurz' })).status, 400);
  assert.equal((await call('POST', '/staff/password/reset', undefined, { token: 'x'.repeat(30), password: NEW_PW })).body.error, 'invalid_token');
  const ok = await call('POST', '/staff/password/reset', undefined, { token, password: NEW_PW });
  assert.equal(ok.status, 200); assert.equal(ok.body.twoFactor, false);
  assert.equal((await call('POST', '/staff/password/reset', undefined, { token, password: NEW_PW })).body.error, 'token_used');
  assert.equal((await call('GET', '/staff/me', old)).status, 401, 'alte Sitzung abgemeldet');
  assert.equal((await login('support@pw.de')).body.error, 'invalid_login', 'altes Passwort gilt nicht mehr');
  assert.equal((await login('support@pw.de', NEW_PW)).status, 200);
  await settle();
  assert.equal(mails('support@pw.de', 'staffPasswordChanged').length, 1);
  const owner = (await login('inhaber@pw.de')).body.token;
  const actions = (await call('GET', '/staff/audit', owner)).body.map((a: any) => a.action);
  assert.ok(actions.includes('Passwort-Link angefordert')); assert.ok(actions.includes('Passwort über E-Mail zurückgesetzt'));
});

test('Abgelaufener Link wird abgelehnt; ein neuer Link macht den alten ungültig', async () => {
  await call('POST', '/staff/password/forgot', undefined, { email: 'inhaber@pw.de' }); await settle();
  const first = lastToken('inhaber@pw.de');
  await call('POST', '/staff/password/forgot', undefined, { email: 'inhaber@pw.de' }); await settle();
  const second = lastToken('inhaber@pw.de');
  assert.notEqual(first, second);
  assert.equal((await call('POST', '/staff/password/reset', undefined, { token: first, password: NEW_PW })).body.error, 'token_used');
  run(`UPDATE email_tokens SET expires_at = 1 WHERE purpose = 'staff_password_reset' AND used_at IS NULL`);
  assert.equal((await call('POST', '/staff/password/reset', undefined, { token: second, password: NEW_PW })).body.error, 'token_expired');
  assert.equal((await login('inhaber@pw.de')).status, 200, 'Passwort unverändert');
});

test('Zwei-Faktor bleibt nach dem Zurücksetzen eingeschaltet', async () => {
  run(`UPDATE users SET totp_secret = 'x', totp_enabled_at = 1 WHERE email = 'zweifa@pw.de'`);
  await call('POST', '/staff/password/forgot', undefined, { email: 'zweifa@pw.de' }); await settle();
  const r = await call('POST', '/staff/password/reset', undefined, { token: lastToken('zweifa@pw.de'), password: NEW_PW });
  assert.equal(r.status, 200); assert.equal(r.body.twoFactor, true);
  assert.equal((await login('zweifa@pw.de', NEW_PW)).body.error, 'code_required', 'ohne Authenticator-Code kein Zugang');
});

test('Zu viele Anfragen für dieselbe Adresse werden gebremst', async () => {
  clearAllHits(); // alle Testanfragen kommen von derselben Adresse – Gerätezähler der vorigen Tests zurücksetzen
  const forgot = () => call('POST', '/staff/password/forgot', undefined, { email: 'viele@pw.de' });
  for (let i = 0; i < 3; i++) assert.equal((await forgot()).status, 200);
  assert.equal((await forgot()).status, 429);
  clearAllHits();
  for (let i = 0; i < 10; i++) await call('POST', '/staff/password/forgot', undefined, { email: `geraet${i}@pw.de` });
  assert.equal((await call('POST', '/staff/password/forgot', undefined, { email: 'noch-eine@pw.de' })).status, 429, 'höchstens 10 pro Gerät');
  clearAllHits();
});

test('Hinweis-Mail nach erfolgreicher Anmeldung, keine nach Fehlversuch', async () => {
  run(`DELETE FROM email_outbox WHERE template = 'staffLoginNotice'`);
  assert.equal((await login('inhaber@pw.de', 'Falsch!Passwort9')).status, 401);
  await settle();
  assert.equal(mails('inhaber@pw.de', 'staffLoginNotice').length, 0);
  const ua = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  assert.equal((await login('inhaber@pw.de', TEST_PASSWORD, ua)).status, 200);
  await settle();
  const m = mails('inhaber@pw.de', 'staffLoginNotice');
  assert.equal(m.length, 1);
  assert.equal(m[0].subject, 'Neue Anmeldung in der BringMove-Konsole');
  const text = String(m[0].body_text);
  assert.match(text, /Chrome auf Android/); assert.match(text, /Passwort/);
  assert.match(text, /\/console\/#\/passwort-vergessen/);
  assert.doesNotMatch(text, /127\.0\.0\.1|::1/, 'keine IP-Adresse in der Mail');
});

test('Geräteangabe: kurz, ohne Versionsnummern', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'), 'Safari auf iPhone/iPad');
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'), 'Edge auf Windows');
  assert.equal(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0'), 'Firefox auf Mac');
  assert.equal(deviceLabel(undefined), 'Unbekanntes Gerät');
});

test('Konsolen-Konten sind unabhängig vom App-Ablauf: altes Kunden-Passwort-Vergessen bleibt unverändert', async () => {
  const before = one('SELECT COUNT(*) n FROM email_outbox WHERE template = ?', 'passwordReset')!.n as number;
  assert.equal((await call('POST', '/auth/password/forgot', undefined, { email: TEST_ACCOUNTS[0].email })).status, 200);
  await settle();
  assert.equal(one('SELECT COUNT(*) n FROM email_outbox WHERE template = ?', 'passwordReset')!.n, before + 1);
});
