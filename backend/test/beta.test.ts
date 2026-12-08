/* Geschlossene Testphase: Registrierung nur mit Einladungscode (BETA_CODE) */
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
const call = async (method: string, url: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload }); return { status: r.statusCode, body: r.json() }; };
const person = (email: string, extra: object = {}) => ({ role: 'customer', firstName: 'Test', lastName: 'Person', email, password: 'Sicheres-Passwort-1', acceptTerms: true, ...extra });

test('ohne BETA_CODE ist die Registrierung offen', async () => {
  config.betaCode = '';
  assert.equal((await call('GET', '/meta')).body.beta, false);
  assert.equal((await call('POST', '/auth/register', person('offen@example.org'))).status, 200);
});

test('mit BETA_CODE nur mit dem richtigen Code (Groß-/Kleinschreibung egal)', async () => {
  config.betaCode = 'Darmstadt26';
  assert.equal((await call('GET', '/meta')).body.beta, true);
  const ohne = await call('POST', '/auth/register', person('ohne@example.org'));
  assert.equal(ohne.status, 403); assert.equal(ohne.body.error, 'beta_code');
  assert.equal((await call('POST', '/auth/register', person('falsch@example.org', { betaCode: 'falsch' }))).status, 403);
  assert.equal((await call('POST', '/auth/register', person('richtig@example.org', { betaCode: ' darmstadt26 ' }))).status, 200);
  config.betaCode = '';
});
