import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Web-App unter /app/: Startseite, Rückfall auf index.html für App-Routen, Manifest, Sicherheits-Header
const dir = mkdtempSync(join(tmpdir(), 'bm-webapp-'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /><link rel="icon" href="/app/favicon.ico"/><title>BringMove</title></head><body><div id="root"></div><script src="/app/_expo/static/js/web/entry-abc.js" defer></script></body></html>');
mkdirSync(join(dir, '_expo/static/js/web'), { recursive: true });
writeFileSync(join(dir, '_expo/static/js/web/entry-abc.js'), 'console.log(1)');
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.ico']) writeFileSync(join(dir, f), 'bild ' + f);
writeFileSync(join(dir, 'sw.js'), 'self.addEventListener("push", () => {})');
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.WEBAPP_DIR = dir;
const { buildApp } = await import('../src/app.ts');
const app = await buildApp();

test('Web-App wird unter /app/ ausgeliefert, App-Routen fallen auf index.html zurück', async () => {
  let r = await app.inject({ url: '/app' }); assert.equal(r.statusCode, 302); assert.equal(r.headers.location, '/app/');
  r = await app.inject({ url: '/app/' }); assert.equal(r.statusCode, 200);
  assert.match(r.body, /rel="manifest" href="\/app\/manifest.webmanifest"/);
  assert.equal(r.headers['x-robots-tag'], 'noindex');
  assert.match(String(r.headers['content-security-policy']), /tile\.openstreetmap\.org/);
  // Fotos werden im Browser als data:/blob: eingelesen, bevor sie hochgeladen werden (Profilbild, Inserate)
  assert.match(String(r.headers['content-security-policy']), /connect-src 'self' blob: data:/);
  assert.match(String(r.headers['permissions-policy']), /geolocation=\(self\)/);
  r = await app.inject({ url: '/app/customer/order/o_123' }); assert.equal(r.statusCode, 200); assert.match(r.body, /id="root"/);
  r = await app.inject({ url: '/app/_expo/static/js/web/entry-abc.js' }); assert.equal(r.statusCode, 200); assert.match(String(r.headers['cache-control']), /immutable/);
  r = await app.inject({ url: '/app/manifest.webmanifest' }); assert.equal(r.json().start_url, '/app/');
  // Symbole mit Kennung aus dem Inhalt (neues Logo = neue Adresse), Dateien erreichbar; Android-Zuschnitt als eigenes Symbol
  assert.deepEqual(r.json().icons.map((i: any) => i.purpose), ['any', 'any', 'maskable']);
  for (const i of r.json().icons) { assert.match(i.src, /^\/app\/icon-[\w-]+\.png\?v=[a-f0-9]{10}$/); assert.equal((await app.inject({ url: i.src })).statusCode, 200); }
  const html = (await app.inject({ url: '/app/' })).body;
  assert.match(html, /apple-touch-icon\.png\?v=/); assert.match(html, /favicon\.ico\?v=/); assert.match(html, /viewport-fit=cover/); assert.match(html, /100dvh/);
  assert.equal((await app.inject({ url: '/api/gibtsnicht' })).statusCode, 404);
});

test('Alte App-Versionen: HTML nie zwischenspeichern, aktuelles JS-Paket in /api/meta', async () => {
  for (const url of ['/app/', '/app/customer/order/o_1', '/app/market']) {
    const r = await app.inject({ url }); assert.equal(r.statusCode, 200); assert.equal(r.headers['cache-control'], 'no-store', url);
  }
  const meta = (await app.inject({ url: '/api/meta' })).json();
  assert.equal(meta.webBundle, '/_expo/static/js/web/entry-abc.js');
  // Service Worker für Push-Mitteilungen: immer frisch, damit Änderungen sofort ankommen
  const sw = await app.inject({ url: '/app/sw.js' }); assert.equal(sw.statusCode, 200); assert.equal(sw.headers['cache-control'], 'no-store');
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

test('Mit Web-App führt der Passwort-Link in die App (/app/reset) und die Anmeldung klappt danach sofort', async () => {
  const { one } = await import('../src/db.ts');
  const email = 'app-link@example.de', post = (url: string, payload: object) => app.inject({ method: 'POST', url: '/api/auth/' + url, payload });
  await post('password/forgot', { email }); await new Promise(r => setTimeout(r, 50)); // Versand läuft im Hintergrund
  const m = one(`SELECT body_text FROM email_outbox WHERE to_email = ? AND template = 'passwordReset' ORDER BY id DESC LIMIT 1`, email)!;
  assert.ok(!/passwort-zuruecksetzen/.test(m.body_text), 'nicht mehr auf die Website');
  const url = String(m.body_text).match(/https?:\/\/\S+\/app\/reset\?token=([\w.%-]+)/); assert.ok(url, 'Link zeigt auf die App');
  const r = await post('password/reset', { token: decodeURIComponent(url![1]), password: 'Neu!Passwort22' });
  assert.equal(r.statusCode, 200); assert.equal(r.json().email, email);
  assert.equal((await post('login', { email, password: 'Neu!Passwort22' })).statusCode, 200);
});

test('Groß geschriebenes /App leitet auf /app um (statt 404)', async () => {
  for (const [url, to] of [['/App', '/app'], ['/APP/', '/app/'], ['/App/customer/x?y=1', '/app/customer/x?y=1']]) {
    const r = await app.inject({ url }); assert.equal(r.statusCode, 301, url); assert.equal(r.headers.location, to);
  }
  assert.equal((await app.inject({ url: '/apple' })).statusCode, 404); // nur /app selbst, nicht andere Pfade
});

test('Preis-Richtwert für Kunden vor dem Veröffentlichen (ohne Anmeldung)', async () => {
  const base = (await app.inject({ method: 'POST', url: '/api/orders/estimate', payload: { size: 'M' } })).json();
  assert.equal(base.min, 18 * 100 + 200); assert.equal(base.max, 26 * 100 + 200); // Richtwert + 2 € Servicepauschale
  const more = (await app.inject({ method: 'POST', url: '/api/orders/estimate', payload: { size: 'M', helpers: 1, pickupFloor: 3, category: 'Möbel', assembly: 'both' } })).json();
  assert.equal(more.min - base.min, (15 + 6 + 30) * 100); // Helfer + 3 Stockwerke + Abbau und Aufbau
});
