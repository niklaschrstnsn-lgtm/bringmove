/* SMS-Versand über Brevo (Fetch gemockt) und Schutz vor SMS-Missbrauch */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { all } = await import('../src/db.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any, ip = '10.0.0.1') => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, remoteAddress: ip, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
let n = 0;
const account = async () => (await call('POST', '/auth/register', undefined, { role: 'customer', firstName: 'Test', lastName: 'Person', email: `sms${++n}@example.org`, password: 'Sicheres-Passwort-1', acceptTerms: true })).body.token as string;

const sent: any[] = [];
let answer = 201;
const realFetch = globalThis.fetch;
function useBrevo() {
  config.sms.provider = 'brevo'; config.email.brevoKey = 'test-key';
  globalThis.fetch = (async (url: any, init: any) => { sent.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) }); return new Response('{"messageId":1}', { status: answer }); }) as any;
}
function useDev() { config.sms.provider = ''; config.email.brevoKey = ''; globalThis.fetch = realFetch; }

test('Entwicklung: ohne SMS-Dienst steht der Code in der Antwort', async () => {
  useDev();
  const t = await account();
  const r = await call('POST', '/me/phone/send-code', t, { phone: '0151 11112222' });
  assert.equal(r.status, 200); assert.match(r.body.devCode, /^\d{6}$/);
});

test('Brevo: Bestätigungs-SMS geht raus, Code nicht in der Antwort', async () => {
  useBrevo();
  const t = await account();
  const r = await call('POST', '/me/phone/send-code', t, { phone: '0151 33334444' });
  assert.equal(r.status, 200); assert.equal(r.body.devCode, undefined);
  const s = sent.at(-1);
  assert.equal(s.url, 'https://api.brevo.com/v3/transactionalSMS/sms');
  assert.equal(s.headers['api-key'], 'test-key');
  assert.equal(s.body.recipient, '4915133334444'); assert.equal(s.body.sender, 'BringMove'); assert.equal(s.body.type, 'transactional');
  const code = s.body.content.match(/\d{6}/)[0];
  const v = await call('POST', '/me/phone/verify', t, { code });
  assert.equal(v.status, 200); assert.equal(v.body.phoneVerified, true);
  assert.equal(all("SELECT status FROM sms_outbox ORDER BY id DESC LIMIT 1")[0].status, 'sent');
  useDev();
});

test('Brevo lehnt ab: verständlicher Fehler, kein gültiger Code', async () => {
  useBrevo(); answer = 400;
  const t = await account();
  const r = await call('POST', '/me/phone/send-code', t, { phone: '0151 55556666' });
  assert.equal(r.status, 502); assert.equal(r.body.code ?? r.body.error, 'sms_failed');
  assert.equal((await call('POST', '/me/phone/verify', t, { code: '123456' })).status, 400);
  answer = 201; useDev();
});

test('Missbrauchsschutz: nur deutsche Nummern, Limit pro Nummer', async () => {
  useBrevo();
  const t = await account();
  assert.equal((await call('POST', '/me/phone/send-code', t, { phone: '+44 7700 900123' })).status, 400, 'Ausland gesperrt');
  const phone = '0151 77778888';
  for (let i = 0; i < 4; i++) {
    const u = await account();
    assert.equal((await call('POST', '/me/phone/send-code', u, { phone }, `10.1.0.${i}`)).status, 200);
  }
  const u = await account();
  const r = await call('POST', '/me/phone/send-code', u, { phone }, '10.1.0.9');
  assert.equal(r.status, 429, 'fünfter Code an dieselbe Nummer in einer Stunde');
  useDev();
});
