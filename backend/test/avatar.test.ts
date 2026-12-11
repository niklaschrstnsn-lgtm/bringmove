import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const app = await buildApp();

async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json() as { id: string; url: string };
}
const PW = 'Sicher!Passwort1';
const register = async (role: string, email: string, extra: object = {}) =>
  (await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: 'Kim', lastName: 'Test', ...extra })).body.token as string;

test('Kunde setzt, wechselt und entfernt sein Profilbild', async () => {
  const t = await register('customer', 'kunde-bild@example.de');
  assert.equal((await call('GET', '/me', t)).body.avatarUrl, null);
  const up = await upload(t);
  const r = await call('POST', '/me/avatar', t, { uploadId: up.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.avatarUrl, up.url);
  assert.equal((await call('GET', '/me', t)).body.avatarUrl, up.url);
  const up2 = await upload(t);
  assert.equal((await call('POST', '/me/avatar', t, { uploadId: up2.id })).body.avatarUrl, up2.url);
  const d = await call('DELETE', '/me/avatar', t);
  assert.equal(d.status, 200); assert.equal(d.body.avatarUrl, null);
});

test('Fremde Fotos werden abgelehnt, Fahrer dürfen ein Profilbild setzen', async () => {
  const a = await register('customer', 'a-bild@example.de');
  const b = await register('customer', 'b-bild@example.de');
  const fremd = await upload(b);
  assert.equal((await call('POST', '/me/avatar', a, { uploadId: fremd.id })).body.error, 'upload');
  assert.equal((await call('POST', '/me/avatar', a, {})).status, 400);
  assert.equal((await call('POST', '/me/avatar', undefined, { uploadId: fremd.id })).status, 401);
  const f = await register('driver', 'fahrer-bild@example.de', { phone: '0151 2345678' });
  const fu = await upload(f);
  const r = await call('POST', '/me/avatar', f, { uploadId: fu.id });
  assert.equal(r.status, 200); assert.equal(r.body.avatarUrl, fu.url);
});

test('Beim Löschen des Kontos wird das Profilbild entfernt', async () => {
  const t = await register('customer', 'weg-bild@example.de');
  const up = await upload(t);
  await call('POST', '/me/avatar', t, { uploadId: up.id });
  const { one } = await import('../src/db.ts');
  const uid = one('SELECT id FROM users WHERE email = ?', 'weg-bild@example.de')!.id;
  const del = await call('DELETE', '/me', t);
  assert.equal(del.status, 200, JSON.stringify(del.body));
  assert.equal(one('SELECT avatar_upload FROM users WHERE id = ?', uid)!.avatar_upload, null);
});
