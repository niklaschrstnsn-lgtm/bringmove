/* Eingangssperre: Ohne bestätigte E-Mail-Adresse und Handynummer kommt niemand in die App; einzelne Konten brauchen keine Nummer – terms.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, { DB_PATH: ':memory:', UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'bm-up-')), CONTACT_GATE: 'on', PHONE_EXEMPT_EMAILS: 'Ohne-Nummer@example.org, zweites@example.org' });
const { buildApp } = await import('../src/app.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: 'Bearer ' + token } : {} });
  return { status: r.statusCode, body: r.json() };
};
const register = (email: string, extra: object = {}) => call('POST', '/auth/register', undefined, { role: 'customer', firstName: 'Test', lastName: 'Person', email, password: 'Sicheres-Passwort-1', acceptTerms: true, ...extra });
const mail = async (token: string) => { const r = await call('POST', '/me/email/send-verification', token); return call('POST', '/auth/email/verify', undefined, { token: r.body.devToken }); };
const sms = async (token: string) => { const r = await call('POST', '/me/phone/send-code', token, {}); return call('POST', '/me/phone/verify', token, { code: r.body.devCode }); };

test('Kunde und Kurier: erst nach E-Mail-Link und SMS-Code geht die App auf', async () => {
  assert.equal((await register('ohne@example.org')).body.error, 'phone', 'Handynummer ist Pflicht');
  for (const [i, role] of ['customer', 'driver'].entries()) {
    const { token, user } = (await register(`${role}@example.org`, { role, phone: `0151 1000000${i}` })).body;
    assert.deepEqual(user.contactOpen, { email: true, phone: true });
    for (const url of ['/orders', '/threads', '/notifications', '/orders?scope=active']) assert.equal((await call('GET', url, token)).body.error, 'contact_required', url);
    assert.equal((await call('POST', '/orders', token, {})).body.error, 'contact_required');
    assert.equal((await call('GET', '/me/export', token)).status, 200, 'Datenauskunft geht immer');
    assert.equal((await mail(token)).status, 200);
    assert.deepEqual((await call('GET', '/me', token)).body.contactOpen, { email: false, phone: true });
    assert.equal((await call('GET', '/threads', token)).status, 403, 'E-Mail allein reicht nicht');
    assert.equal((await sms(token)).body.contactOpen, null);
    assert.equal((await call('GET', '/threads', token)).status, 200);
  }
});

test('Neue E-Mail-Adresse oder Nummer: wieder gesperrt, bis sie bestätigt ist; vertippte Adresse lässt sich vorher ändern', async () => {
  const { token } = (await register('vertipt@example.org', { phone: '0151 20000000' })).body;
  assert.equal((await call('PATCH', '/me', token, { email: 'vertippt@example.org' })).status, 200);
  await mail(token); await sms(token);
  assert.equal((await call('GET', '/threads', token)).status, 200);
  await call('PATCH', '/me', token, { phone: '0151 20000001' });
  assert.deepEqual((await call('GET', '/me', token)).body.contactOpen, { email: false, phone: true });
  assert.equal((await call('GET', '/threads', token)).status, 403);
});

test('Ausnahme PHONE_EXEMPT_EMAILS: keine Handynummer nötig, die E-Mail-Adresse muss trotzdem bestätigt sein', async () => {
  const { token, user } = (await register('ohne-nummer@example.org')).body;
  assert.deepEqual(user.contactOpen, { email: true, phone: false });
  assert.equal((await call('GET', '/threads', token)).status, 403, 'nur die Adresse anzugeben reicht nicht');
  await mail(token);
  const me = (await call('GET', '/me', token)).body;
  assert.equal(me.contactOpen, null); assert.deepEqual(me.registration, { steps: 2, done: 2 });
  assert.equal((await call('GET', '/threads', token)).status, 200);
  const o = (await call('POST', '/orders', token, {})).body.error;
  assert.ok(!['registration_incomplete', 'phone_required', 'contact_required'].includes(o), o);
});

test('Im Live-Betrieb lässt sich die Sperre nicht abschalten', () => {
  const src = `const { config } = await import(${JSON.stringify(new URL('../src/config.ts', import.meta.url).href)}); console.log('gate=' + config.contactGate);`;
  const out = (env: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { env: { PATH: process.env.PATH, NODE_ENV: env, CONTACT_GATE: 'off', CONTACT_CHECK: 'off', JWT_SECRET: 'x'.repeat(40), ADMIN_KEY: 'y'.repeat(40) } as any, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  assert.match(out('development'), /gate=false/); assert.match(out('production'), /gate=true/);
});
