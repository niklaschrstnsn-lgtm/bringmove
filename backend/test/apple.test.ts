/* „Mit Apple anmelden“: Signaturprüfung mit simuliertem Apple-Schlüssel (fetch gemockt), Anmelden, Registrieren, Verknüpfen, Ablehnungen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync, sign } from 'node:crypto';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { resetAppleKeys } = await import('../src/apple.ts');
const app = await buildApp();
const call = async (method: string, url: string, payload?: any, token?: string) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };

const CLIENT = 'de.bringmove.web';
const apple = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...apple.publicKey.export({ format: 'jwk' }), kid: 'K1', alg: 'RS256', use: 'sig' };
let keyFetches = 0;
globalThis.fetch = (async (url: any) => {
  if (String(url) === 'https://appleid.apple.com/auth/keys') { keyFetches++; return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 }); }
  return new Response('nope', { status: 404 });
}) as any;
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (name: string, claims: object = {}, opts: { key?: any; kid?: string } = {}) => {
  const head = b64({ alg: 'RS256', kid: opts.kid ?? 'K1' });
  const body = b64({ iss: 'https://appleid.apple.com', aud: CLIENT, sub: 'a-' + name, email: `${name}@privaterelay.appleid.com`, email_verified: 'true', exp: Math.floor(Date.now() / 1000) + 600, ...claims });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), opts.key ?? apple.privateKey).toString('base64url')}`;
};

test('ohne APPLE_CLIENT_ID ist Apple aus', async () => {
  config.appleClientId = '';
  assert.equal((await call('GET', '/meta')).body.apple, null);
  assert.equal((await call('POST', '/auth/apple', { credential: token('aus') })).status, 404);
});

test('neues Apple-Konto: needsSignup, Registrierung mit Namen aus der App, danach Anmeldung', async () => {
  config.appleClientId = CLIENT;
  const meta = (await call('GET', '/meta')).body.apple;
  assert.equal(meta.clientId, CLIENT); assert.match(meta.redirectUri, /\/app\/login$/);
  const cred = token('neu');
  const first = await call('POST', '/auth/apple', { credential: cred, firstName: 'Ada', lastName: 'Apfel' });
  assert.equal(first.status, 200); assert.equal(first.body.needsSignup, true); assert.equal(first.body.email, 'neu@privaterelay.appleid.com'); assert.equal(first.body.firstName, 'Ada');
  const reg = await call('POST', '/auth/apple', { credential: cred, role: 'customer', acceptTerms: true, firstName: 'Ada', lastName: 'Apfel' });
  assert.equal(reg.status, 200); assert.ok(reg.body.token); assert.equal(reg.body.user.emailVerified, true); assert.equal(reg.body.user.firstName, 'Ada');
  const again = await call('POST', '/auth/apple', { credential: token('neu') });
  assert.equal(again.body.user.id, reg.body.user.id);
});

test('ohne Namen keine Registrierung; bestehendes Konto mit gleicher E-Mail wird verknüpft', async () => {
  config.appleClientId = CLIENT;
  assert.equal((await call('POST', '/auth/apple', { credential: token('ohnename'), role: 'customer', acceptTerms: true })).status, 400);
  const r = await call('POST', '/auth/register', { role: 'customer', firstName: 'Alt', lastName: 'Konto', email: 'alt@privaterelay.appleid.com', password: 'Sicheres-Passwort-1', acceptTerms: true });
  const a = await call('POST', '/auth/apple', { credential: token('alt') });
  assert.equal(a.body.user.id, r.body.user.id);
});

test('falsche Tokens werden abgelehnt', async () => {
  config.appleClientId = CLIENT;
  assert.equal((await call('POST', '/auth/apple', { credential: token('fremd', { aud: 'andere-app' }) })).status, 401);
  assert.equal((await call('POST', '/auth/apple', { credential: token('aussteller', { iss: 'https://evil.example' }) })).status, 401);
  assert.equal((await call('POST', '/auth/apple', { credential: token('unbestaetigt', { email_verified: 'false' }) })).status, 401);
  assert.equal((await call('POST', '/auth/apple', { credential: token('abgelaufen', { exp: 100 }) })).status, 401);
  assert.equal((await call('POST', '/auth/apple', { credential: token('gefaelscht', {}, { key: other.privateKey }) })).status, 401);
  // unbekannte Schlüssel-ID: einmal frisch laden, dann ablehnen
  resetAppleKeys(); keyFetches = 0;
  assert.equal((await call('POST', '/auth/apple', { credential: token('kid', {}, { kid: 'K9' }) })).status, 401);
  assert.equal(keyFetches, 2);
  assert.equal((await call('POST', '/auth/apple', { credential: 'kaputt-xxxxxxxxxxxxxxxxxxxxx' })).status, 401);
});

test('Konto löschen gibt die Apple-Verknüpfung frei', async () => {
  config.appleClientId = CLIENT;
  const reg = await call('POST', '/auth/apple', { credential: token('weg'), role: 'customer', acceptTerms: true, firstName: 'Wil', lastName: 'Weg' });
  assert.equal((await call('DELETE', '/me', undefined, reg.body.token)).status, 200);
  const again = await call('POST', '/auth/apple', { credential: token('weg') });
  assert.equal(again.body.needsSignup, true);
});
