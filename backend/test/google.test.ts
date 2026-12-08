/* „Mit Google anmelden“: Token-Prüfung bei Google (fetch gemockt), Anmelden, Registrieren, Verknüpfen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const app = await buildApp();
const call = async (method: string, url: string, payload?: any, token?: string) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

const CLIENT = 'test-client.apps.googleusercontent.com';
const tokens: Record<string, any> = {};
globalThis.fetch = (async (url: any) => {
  const t = tokens[new URL(String(url)).searchParams.get('id_token')!];
  return t ? new Response(JSON.stringify(t), { status: 200 }) : new Response('{"error":"invalid_token"}', { status: 400 });
}) as any;
const google = (name: string, claims: object = {}) => {
  const cred = `cred-${name}-xxxxxxxxxxxxxxxxxxxx`;
  tokens[cred] = { aud: CLIENT, iss: 'https://accounts.google.com', sub: 'g-' + name, email: `${name}@gmail.com`, email_verified: 'true', given_name: 'Gina', family_name: 'Muster', exp: String(Math.floor(Date.now() / 1000) + 3600), ...claims };
  return cred;
};

test('ohne GOOGLE_CLIENT_ID ist Google aus', async () => {
  config.googleClientId = '';
  assert.equal((await call('GET', '/meta')).body.googleClientId, null);
  assert.equal((await call('POST', '/auth/google', { credential: google('aus') })).status, 404);
});

test('neues Google-Konto: erst needsSignup, dann Registrierung ohne Passwort, danach Anmeldung', async () => {
  config.googleClientId = CLIENT;
  assert.equal((await call('GET', '/meta')).body.googleClientId, CLIENT);
  const cred = google('neu');
  const first = await call('POST', '/auth/google', { credential: cred });
  assert.equal(first.status, 200); assert.equal(first.body.needsSignup, true); assert.equal(first.body.email, 'neu@gmail.com'); assert.equal(first.body.firstName, 'Gina');
  assert.equal((await call('POST', '/auth/google', { credential: cred, role: 'customer' })).status, 400); // AGB fehlen
  const reg = await call('POST', '/auth/google', { credential: cred, role: 'customer', acceptTerms: true });
  assert.equal(reg.status, 200); assert.ok(reg.body.token); assert.equal(reg.body.user.emailVerified, true);
  const again = await call('POST', '/auth/google', { credential: cred });
  assert.ok(again.body.token); assert.equal(again.body.user.id, reg.body.user.id);
});

test('bestehendes Konto mit gleicher E-Mail wird verknüpft', async () => {
  config.googleClientId = CLIENT;
  const r = await call('POST', '/auth/register', { role: 'customer', firstName: 'Alt', lastName: 'Konto', email: 'alt@gmail.com', password: 'Sicheres-Passwort-1', acceptTerms: true });
  const g = await call('POST', '/auth/google', { credential: google('alt') });
  assert.equal(g.body.user.id, r.body.user.id);
});

test('falsche Tokens werden abgelehnt', async () => {
  config.googleClientId = CLIENT;
  assert.equal((await call('POST', '/auth/google', { credential: google('fremd', { aud: 'andere-app' }) })).status, 401);
  assert.equal((await call('POST', '/auth/google', { credential: google('unbestaetigt', { email_verified: 'false' }) })).status, 401);
  assert.equal((await call('POST', '/auth/google', { credential: google('alt2', { exp: '100' }) })).status, 401);
  assert.equal((await call('POST', '/auth/google', { credential: 'kaputt-xxxxxxxxxxxxxxxxxxxxx' })).status, 401);
});

test('Testphase: neues Google-Konto braucht den Einladungscode', async () => {
  config.googleClientId = CLIENT; config.betaCode = 'Code1';
  const cred = google('beta');
  assert.equal((await call('POST', '/auth/google', { credential: cred, role: 'customer', acceptTerms: true })).status, 403);
  assert.equal((await call('POST', '/auth/google', { credential: cred, role: 'customer', acceptTerms: true, betaCode: 'code1' })).status, 200);
  config.betaCode = '';
});
