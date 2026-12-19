/* Anmeldung mit Fingerabdruck (Passkeys) in der Konsole – mit einem simulierten Gerät (Software-Schlüssel, CBOR wie ein echter Authenticator) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

process.env.DB_PATH = ':memory:';
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD } = await import('./fixtures.ts');
const { createStaff } = await import('../src/staff.ts');
const { codeFor, stepAt } = await import('../src/totp.ts');
const { cborDecode } = await import('../src/passkeys.ts');
const { run, one } = await import('../src/db.ts');
const app = await buildApp();

const ORIGIN = 'http://localhost:4000';
const call = async (method: string, url: string, token?: string, payload?: any, origin = ORIGIN) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: { origin, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  return { status: r.statusCode, body: r.json() };
};
createStaff({ email: 'chef@pk.de', password: TEST_PASSWORD, firstName: 'Che', lastName: 'F', role: 'owner' });
createStaff({ email: 'admin@pk.de', password: TEST_PASSWORD, firstName: 'Ad', lastName: 'Min', role: 'admin' });
const login = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;

/* ---- kleines CBOR zum Bauen der Geräte-Antworten ---- */
function head(major: number, n: number) {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  if (n < 65536) { const b = Buffer.alloc(3); b[0] = (major << 5) | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = (major << 5) | 26; b.writeUInt32BE(n, 1); return b;
}
function cbor(v: any): Buffer {
  if (v === true) return Buffer.from([0xf5]); if (v === false) return Buffer.from([0xf4]); if (v === null) return Buffer.from([0xf6]);
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === 'string') { const b = Buffer.from(v); return Buffer.concat([head(3, b.length), b]); }
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(cbor)]);
  if (v instanceof Map) return Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
  throw new Error('cbor');
}
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest();
const b64 = (b: Buffer) => b.toString('base64url');

/** Simuliertes Handy mit Fingerabdruck-Sensor */
class Device {
  key = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  credId = randomBytes(16);
  userId = '';
  count = 0;
  counter: boolean;
  constructor(counter = false) { this.counter = counter; }
  create(opts: any, origin = ORIGIN, flags = 0x45) {
    const jwk = this.key.publicKey.export({ format: 'jwk' }) as any;
    const cose = cbor(new Map<any, any>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
    const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length);
    const authData = Buffer.concat([sha(opts.publicKey.rp.id), Buffer.from([flags]), Buffer.alloc(4), Buffer.alloc(16), len, this.credId, cose]);
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: opts.publicKey.challenge, origin, crossOrigin: false }));
    this.userId = Buffer.from(opts.publicKey.user.id, 'base64url').toString('utf8');
    return { challengeId: opts.challengeId, name: 'Testhandy', credential: { id: b64(this.credId), rawId: b64(this.credId), type: 'public-key',
      response: { clientDataJSON: b64(clientData), attestationObject: b64(cbor(new Map<any, any>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]))) } } };
  }
  get(opts: any, { origin = ORIGIN, flags = 0x05, key = this.key.privateKey as KeyObject, count = undefined as number | undefined } = {}) {
    if (this.counter) this.count++;
    const c = Buffer.alloc(4); c.writeUInt32BE(count ?? this.count);
    const authData = Buffer.concat([sha(opts.publicKey.rpId), Buffer.from([flags]), c]);
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: opts.publicKey.challenge, origin }));
    const signature = sign('sha256', Buffer.concat([authData, sha(clientData)]), key);
    return { challengeId: opts.challengeId, credential: { id: b64(this.credId), type: 'public-key',
      response: { clientDataJSON: b64(clientData), authenticatorData: b64(authData), signature: b64(signature), userHandle: b64(Buffer.from(this.userId)) } } };
  }
}
const setup = async (token: string, dev: Device, extra: Record<string, any> = {}) => {
  const o = await call('POST', '/staff/me/passkeys/options', token, { password: TEST_PASSWORD, ...extra });
  assert.equal(o.status, 200, JSON.stringify(o.body));
  return call('POST', '/staff/me/passkeys', token, dev.create(o.body));
};
const loginWith = async (dev: Device, opt: Parameters<Device['get']>[1] = {}, origin = ORIGIN) => {
  const o = (await call('POST', '/staff/passkey/options', undefined, {}, origin)).body;
  return call('POST', '/staff/passkey/login', undefined, dev.get(o, opt), origin);
};

test('CBOR-Leser: verschachtelt, negative Zahlen, Bytes; lehnt Abgeschnittenes ab', () => {
  const [v] = cborDecode(cbor(new Map<any, any>([[1, 2], [-3, Buffer.from([1, 2])], ['a', [true, null, 300, 70000]]])));
  assert.equal(v['1'], 2); assert.deepEqual([...v['-3']], [1, 2]); assert.deepEqual(v.a, [true, null, 300, 70000]);
  assert.throws(() => cborDecode(Buffer.from([0x5a, 0, 0, 0, 9, 1])));
});

test('Einrichten mit Passwort, danach Anmeldung nur mit Fingerabdruck', async () => {
  assert.equal((await call('POST', '/staff/me/passkeys/options', undefined, { password: TEST_PASSWORD })).status, 401);
  const t = await login('chef@pk.de');
  assert.equal((await call('POST', '/staff/me/passkeys/options', t, { password: 'falsch' })).body.error, 'wrong_password');
  const o = (await call('POST', '/staff/me/passkeys/options', t, { password: TEST_PASSWORD })).body;
  assert.equal(o.publicKey.rp.id, 'localhost');
  assert.equal(o.publicKey.authenticatorSelection.userVerification, 'required');
  const dev = new Device();
  const r = await call('POST', '/staff/me/passkeys', t, dev.create(o));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.passkeys.length, 1); assert.equal(r.body.passkeys[0].name, 'Testhandy');
  assert.equal((await call('GET', '/staff/me', t)).body.passkeys, 1);
  // dieselbe Einrichtung nicht zweimal
  assert.equal((await call('POST', '/staff/me/passkeys', t, dev.create(o))).body.error, 'passkey_expired');

  const ok = await loginWith(dev);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.staff.role, 'owner');
  assert.equal((await call('GET', '/staff/me', ok.body.token)).status, 200);
  const auditList = (await call('GET', '/staff/audit', t)).body;
  assert.ok(auditList.some((a: any) => a.action === 'Anmeldung mit Fingerabdruck'));
  assert.ok(auditList.some((a: any) => a.action === 'Fingerabdruck-Anmeldung eingerichtet'));
  assert.ok(one('SELECT last_used_at FROM staff_passkeys')!.last_used_at);
});

test('Abgelehnt: Wiederholung, fremde Seite, falscher Schlüssel, ohne Fingerabdruck, kopierter Schlüssel', async () => {
  const t = await login('admin@pk.de');
  const dev = new Device(true);
  assert.equal((await setup(t, dev)).status, 200);
  // Wiederholung derselben Antwort
  const o = (await call('POST', '/staff/passkey/options', undefined, {})).body;
  const answer = dev.get(o);
  assert.equal((await call('POST', '/staff/passkey/login', undefined, answer)).status, 200);
  assert.equal((await call('POST', '/staff/passkey/login', undefined, answer)).body.error, 'passkey_expired');
  // fremde Seite (Phishing): Herkunft im Gerät passt nicht
  assert.equal((await loginWith(dev, { origin: 'https://evil.example' })).body.error, 'passkey_origin');
  // fremder Schlüssel
  assert.equal((await loginWith(dev, { key: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey })).body.error, 'passkey_invalid');
  // nur „anwesend“, nicht bestätigt (kein Fingerabdruck/PIN)
  assert.equal((await loginWith(dev, { flags: 0x01 })).body.error, 'passkey_unverified');
  // Zähler läuft rückwärts → Kopie
  assert.equal((await loginWith(dev, { count: 1 })).body.error, 'passkey_cloned');
  // unbekanntes Gerät
  assert.equal((await loginWith(new Device())).body.error, 'passkey_unknown');
  // Einrichten ohne Fingerabdruck geht nicht
  const o2 = (await call('POST', '/staff/me/passkeys/options', t, { password: TEST_PASSWORD })).body;
  assert.equal((await call('POST', '/staff/me/passkeys', t, new Device().create(o2, ORIGIN, 0x41))).body.error, 'passkey_unverified');
});

test('Deaktiviert, entfernt oder vom Inhaber zurückgesetzt → keine Anmeldung mehr', async () => {
  createStaff({ email: 'sup@pk.de', password: TEST_PASSWORD, firstName: 'Su', lastName: 'P', role: 'support' });
  const t = await login('sup@pk.de');
  const dev = new Device(), dev2 = new Device();
  await setup(t, dev); const r2 = await setup(t, dev2);
  assert.equal(r2.body.passkeys.length, 2);
  // Gerät entfernen
  const del = await call('DELETE', `/staff/me/passkeys/${r2.body.passkeys[1].id}`, t);
  assert.equal(del.body.passkeys.length, 1);
  assert.equal((await loginWith(dev2)).body.error, 'passkey_unknown');
  // deaktiviert
  const uid = one(`SELECT id FROM users WHERE email = 'sup@pk.de'`)!.id;
  run('UPDATE staff SET active = 0 WHERE user_id = ?', uid);
  assert.equal((await loginWith(dev)).body.error, 'staff_inactive');
  run('UPDATE staff SET active = 1 WHERE user_id = ?', uid);
  assert.equal((await loginWith(dev)).status, 200);
  // Inhaber setzt zurück (Handy verloren): Fingerabdruck-Zugänge weg
  const owner = await login('chef@pk.de');
  run(`UPDATE users SET totp_secret = 'x', totp_enabled_at = 1 WHERE id = ?`, uid);
  assert.equal((await call('POST', `/staff/team/${uid}/2fa-reset`, owner)).status, 200);
  assert.equal((await loginWith(dev)).body.error, 'passkey_unknown');
});

test('Mit Zwei-Faktor-Anmeldung braucht das Einrichten zusätzlich den Code', async () => {
  createStaff({ email: 'tf@pk.de', password: TEST_PASSWORD, firstName: 'T', lastName: 'F', role: 'admin' });
  const t = await login('tf@pk.de');
  const s = (await call('POST', '/staff/me/2fa/setup', t, { password: TEST_PASSWORD })).body;
  assert.equal((await call('POST', '/staff/me/2fa/enable', t, { code: codeFor(s.secret, stepAt()) })).status, 200);
  run(`UPDATE users SET totp_last_step = ? WHERE email = 'tf@pk.de'`, stepAt() - 2);
  assert.equal((await call('POST', '/staff/me/passkeys/options', t, { password: TEST_PASSWORD })).body.error, 'code_required');
  const dev = new Device();
  assert.equal((await setup(t, dev, { code: codeFor(s.secret, stepAt()) })).status, 200);
  // Fingerabdruck ersetzt Passwort + Code
  assert.equal((await loginWith(dev)).status, 200);
});
