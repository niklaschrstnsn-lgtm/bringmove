/* Web-Push für die Web-App: Verschlüsselung (RFC 8291), VAPID (RFC 8292), Abo speichern, nur bekannte Push-Dienste – webpush.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as nc from 'node:crypto';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { all } = await import('../src/db.ts');
const WP = await import('../src/webpush.ts');
const app = await buildApp();
const call = async (method: string, url: string, payload?: any, token?: string) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: 'Bearer ' + token } : {} });
  return { status: r.statusCode, body: r.json() };
};
const register = async (email: string) => (await call('POST', '/auth/register', { role: 'customer', firstName: 'Test', lastName: 'Person', email, password: 'Sicheres-Passwort-1', acceptTerms: true, phone: '+4915112345678' })).body.token as string;

/** Ein Browser: eigenes Schlüsselpaar + Auth-Geheimnis, entschlüsselt unabhängig mit hkdfSync */
function browser() {
  const ecdh = nc.createECDH('prime256v1'); ecdh.generateKeys();
  const auth = nc.randomBytes(16);
  const sub = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') => ({ endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } });
  const decrypt = (msg: Buffer) => {
    const salt = msg.subarray(0, 16), rs = msg.readUInt32BE(16), idlen = msg[20], asPub = msg.subarray(21, 21 + idlen), data = msg.subarray(21 + idlen);
    assert.equal(rs, 4096); assert.equal(idlen, 65);
    const shared = ecdh.computeSecret(asPub);
    const ikm = Buffer.from(nc.hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPub]), 32));
    const cek = Buffer.from(nc.hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16));
    const nonce = Buffer.from(nc.hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12));
    const d = nc.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(data.subarray(data.length - 16));
    const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
    assert.equal(plain[plain.length - 1], 2, 'letzter Datensatz endet mit 0x02');
    return plain.subarray(0, plain.length - 1).toString();
  };
  return { sub, decrypt };
}

test('Verschlüsselung: Browser kann die Nachricht entschlüsseln, VAPID-Signatur ist mit dem öffentlichen Schlüssel prüfbar', () => {
  const b = browser(), s = b.sub();
  const msg = WP.encrypt(JSON.stringify({ title: 'Neues Angebot', body: '35 €' }), s.keys.p256dh, s.keys.auth);
  assert.deepEqual(JSON.parse(b.decrypt(msg)), { title: 'Neues Angebot', body: '35 €' });

  const h = WP.vapidHeader(s.endpoint, 1_700_000_000);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h)!;
  assert.ok(m, h);
  assert.equal(m[4], WP.vapid().publicKey);
  const claims = JSON.parse(Buffer.from(m[2], 'base64url').toString());
  assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.equal(claims.exp, 1_700_000_000 + 12 * 3600); assert.match(claims.sub, /^mailto:/);
  const pub = Buffer.from(m[4], 'base64url');
  const key = nc.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(nc.verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
});

test('Abo speichern: nur Push-Dienste der Browser, ein Eintrag je Gerät, Abmelden entfernt es', async () => {
  const tok = await register('push@example.org');
  const key = (await call('GET', '/meta')).body.webPush;
  assert.equal(Buffer.from(key, 'base64url').length, 65, 'öffentlicher VAPID-Schlüssel für die App');

  const b = browser();
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/fcm', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.de/x', 'https://fcm.googleapis.com:8443/x']) {
    assert.equal((await call('POST', '/me/web-push', { subscription: b.sub(bad) }, tok)).body.error, 'invalid_endpoint', bad);
  }
  assert.equal((await call('POST', '/me/web-push', { subscription: { ...b.sub(), keys: { p256dh: 'x', auth: 'y' } } }, tok)).body.error, 'invalid_keys');
  assert.equal((await call('POST', '/me/web-push', { subscription: b.sub() })).status, 401);

  assert.equal((await call('POST', '/me/web-push', { subscription: b.sub() }, tok)).status, 200);
  assert.equal((await call('POST', '/me/web-push', { subscription: b.sub() }, tok)).status, 200);
  assert.equal((await call('POST', '/me/web-push', { subscription: b.sub('https://web.push.apple.com/QABC') }, tok)).status, 200);
  assert.equal(all("SELECT 1 FROM push_tokens WHERE platform = 'webpush'").length, 2);

  // Senden: verschlüsselt an den Push-Dienst; „gibt es nicht mehr“ (410) entfernt das Abo
  const sent: { url: string; headers: any; body: Buffer }[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => { sent.push({ url, headers: init.headers, body: Buffer.from(init.body) }); return new Response(null, { status: url.includes('apple') ? 410 : 201 }); }) as any;
  try {
    await WP.sendWebPush(all("SELECT token FROM push_tokens WHERE platform = 'webpush'") as any, { title: 'Hallo', body: 'Test', url: 'https://bringmove.de/app/notifications', important: true });
  } finally { globalThis.fetch = orig; }
  assert.equal(sent.length, 2);
  const fcm = sent.find(s => s.url.includes('fcm'))!;
  assert.equal(fcm.headers['Content-Encoding'], 'aes128gcm'); assert.equal(fcm.headers.Urgency, 'high'); assert.match(fcm.headers.Authorization, /^vapid t=/);
  assert.equal(JSON.parse(b.decrypt(fcm.body)).url, 'https://bringmove.de/app/notifications');
  assert.equal(all("SELECT 1 FROM push_tokens WHERE platform = 'webpush'").length, 1, 'Apple-Abo nach 410 entfernt');

  assert.equal((await call('DELETE', '/me/web-push', { endpoint: b.sub().endpoint }, tok)).status, 200);
  assert.equal(all("SELECT 1 FROM push_tokens WHERE platform = 'webpush'").length, 0);
});
