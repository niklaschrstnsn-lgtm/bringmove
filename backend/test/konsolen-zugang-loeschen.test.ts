/* Konsolen-Zugänge (Inhaber, Administration, Support, Nur lesen) lassen sich nicht über „Konto löschen“ in der App löschen.
 * Anlass 22.12.2026: Der Inhaber hat sein gleichnamiges App-Konto gelöscht und damit den einzigen Inhaber-Zugang anonymisiert. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { one } = await import('../src/db.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');

const app = await buildApp();
createTestAccounts();
const PW = 'Sicher!Passwort1';
createStaff({ email: 'inhaber@test.de', password: PW, firstName: 'In', lastName: 'Haber', role: 'owner' });
createStaff({ email: 'support@test.de', password: PW, firstName: 'Su', lastName: 'Port', role: 'support' });
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload });
  return { status: r.statusCode, body: r.json() };
};
const tokenVia = async (url: string, email: string, password: string) => {
  const r = await call('POST', url, undefined, { email, password });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
};

test('Inhaber und Support können ihren Zugang nicht über die App löschen – das Konto bleibt unverändert', async () => {
  for (const email of ['inhaber@test.de', 'support@test.de']) {
    const token = await tokenVia('/staff/login', email, PW);
    const r = await call('DELETE', '/me', token);
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'staff_account');
    assert.match(r.body.message, /Konsole unter „Team“/);
    const u = one('SELECT email, deleted_at FROM users WHERE email = ?', email);
    assert.ok(u, 'E-Mail-Adresse bleibt erhalten');
    assert.equal(u!.deleted_at, null);
  }
  // Anmeldung in der Konsole geht danach weiter
  await tokenVia('/staff/login', 'inhaber@test.de', PW);
});

test('Kundenkonten lassen sich weiterhin löschen', async () => {
  const kunde = TEST_ACCOUNTS[0];
  const token = await tokenVia('/auth/login', kunde.email, TEST_PASSWORD);
  const r = await call('DELETE', '/me', token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(one('SELECT 1 FROM users WHERE email = ?', kunde.email), undefined);
});
