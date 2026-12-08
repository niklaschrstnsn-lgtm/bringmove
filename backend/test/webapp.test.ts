import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Web-App unter /app/: Startseite, Rückfall auf index.html für App-Routen, Manifest, Sicherheits-Header
const dir = mkdtempSync(join(tmpdir(), 'bm-webapp-'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><title>BringMove</title></head><body><div id="root"></div></body></html>');
mkdirSync(join(dir, '_expo/static/js/web'), { recursive: true });
writeFileSync(join(dir, '_expo/static/js/web/entry-abc.js'), 'console.log(1)');
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.WEBAPP_DIR = dir;
const { buildApp } = await import('../src/app.ts');
const app = await buildApp();

test('Web-App wird unter /app/ ausgeliefert, App-Routen fallen auf index.html zurück', async () => {
  let r = await app.inject({ url: '/app' }); assert.equal(r.statusCode, 302); assert.equal(r.headers.location, '/app/');
  r = await app.inject({ url: '/app/' }); assert.equal(r.statusCode, 200);
  assert.match(r.body, /rel="manifest" href="\/app\/manifest.webmanifest"/);
  assert.match(String(r.headers['content-security-policy']), /tile\.openstreetmap\.org/);
  assert.match(String(r.headers['permissions-policy']), /geolocation=\(self\)/);
  r = await app.inject({ url: '/app/customer/order/o_123' }); assert.equal(r.statusCode, 200); assert.match(r.body, /id="root"/);
  r = await app.inject({ url: '/app/_expo/static/js/web/entry-abc.js' }); assert.equal(r.statusCode, 200); assert.match(String(r.headers['cache-control']), /immutable/);
  r = await app.inject({ url: '/app/manifest.webmanifest' }); assert.equal(r.json().start_url, '/app/');
  assert.equal((await app.inject({ url: '/api/gibtsnicht' })).statusCode, 404);
});

test('Mit Web-App führt der Bestätigungslink in die App (/app/email-confirm)', async () => {
  const { one } = await import('../src/db.ts');
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { role: 'customer', email: 'app-link@example.de', password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'App', lastName: 'Link' } });
  assert.equal(r.statusCode, 200);
  const m = one(`SELECT body_text FROM email_outbox WHERE to_email = ? AND template = 'verifyEmail' ORDER BY id DESC LIMIT 1`, 'app-link@example.de')!;
  const url = String(m.body_text).match(/https?:\/\/\S+\/app\/email-confirm\?token=([\w.%-]+)/);
  assert.ok(url, 'Link zeigt auf die App');
  const v = await app.inject({ method: 'POST', url: '/api/auth/email/verify', payload: { token: decodeURIComponent(url![1]) } });
  assert.equal(v.statusCode, 200);
});
