/* AGB-Zustimmung: Testkonten stimmen zum offiziellen Start (und bei neuer AGB-Fassung) nach – terms.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { one } = await import('../src/db.ts');
const app = await buildApp();
const call = async (method: string, url: string, payload?: any, token?: string) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: 'Bearer ' + token } : {} });
  return { status: r.statusCode, body: r.json() };
};
const register = async (email: string, role = 'customer') => (await call('POST', '/auth/register', { role, firstName: 'Test', lastName: 'Person', email, password: 'Sicheres-Passwort-1', acceptTerms: true, phone: '+4915112345678' })).body.token as string;

test('Testphase → offizieller Start: Konto muss den AGB zustimmen, bevor es bucht oder verkauft', async () => {
  config.termsLive = false;
  const tok = await register('test@example.org');
  assert.equal(one("SELECT terms_version v FROM users WHERE email = 'test@example.org'")!.v, 'testphase');
  assert.equal((await call('GET', '/me', undefined, tok)).body.termsRequired, false);
  assert.equal((await call('POST', '/me/terms', { accept: true }, tok)).body.error, 'terms_not_live');

  config.termsLive = true; // offizieller Start
  assert.equal((await call('GET', '/me', undefined, tok)).body.termsRequired, true);
  const order = await call('POST', '/orders', {}, tok);
  assert.equal(order.status, 403); assert.equal(order.body.error, 'terms_required');
  assert.equal((await call('POST', '/market/items', {}, tok)).body.error, 'terms_required');

  assert.equal((await call('POST', '/me/terms', {}, tok)).status, 400, 'Zustimmung muss ausdrücklich sein');
  const ok = await call('POST', '/me/terms', { accept: true }, tok);
  assert.equal(ok.status, 200); assert.equal(ok.body.termsRequired, false);
  assert.notEqual((await call('POST', '/orders', {}, tok)).body.error, 'terms_required');

  config.termsVersion = '2'; // neue AGB-Fassung
  assert.equal((await call('GET', '/me', undefined, tok)).body.termsRequired, true);
  config.termsVersion = '1';
});

test('Neue Konten nach dem Start haben der aktuellen Fassung schon zugestimmt', async () => {
  config.termsLive = true;
  const tok = await register('neu@example.org', 'driver');
  assert.equal((await call('GET', '/me', undefined, tok)).body.termsRequired, false);
  config.termsLive = false;
});
