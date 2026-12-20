/* Anmeldung mit Fingerabdruck / Gesichtserkennung (Passkeys, WebAuthn Level 2) für die Support-Konsole.
   Ohne Zusatzpaket: kleine CBOR-Lesefunktion, Schlüssel als JWK, Signatur mit node:crypto.
   Geprüft werden Herkunft (Origin), Challenge (einmalig, 5 Min.), RP-ID-Hash, „Nutzer anwesend“ + „Nutzer bestätigt“
   (Fingerabdruck/PIN auf dem Gerät) und die Signatur. Bescheinigungen der Hersteller (Attestation) werden nicht verlangt („none“). */
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, now } from './db.ts';
import { fail } from './domain.ts';

const CHALLENGE_MS = 5 * 60_000;
const ALGS = [-7, -257]; // ES256, RS256
const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const fromB64u = (s: unknown, what: string) => {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*={0,2}$/.test(s) || s.length > 20000) fail(400, 'passkey_invalid', `Ungültige Antwort des Geräts (${what}).`);
  return Buffer.from(s as string, 'base64url');
};
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest();

/* ---------- CBOR (nur was WebAuthn braucht: Zahlen, Bytes, Text, Listen, Maps, true/false/null) ---------- */
export function cborDecode(buf: Uint8Array, start = 0, depth = 0): [any, number] {
  if (depth > 8) throw new Error('zu tief verschachtelt');
  let pos = start;
  const need = (n: number) => { if (pos + n > buf.length) throw new Error('unvollständig'); };
  need(1);
  const ib = buf[pos++], major = ib >> 5, ai = ib & 31;
  const len = (): number => {
    if (ai < 24) return ai;
    if (ai === 24) { need(1); return buf[pos++]; }
    if (ai === 25) { need(2); const v = (buf[pos] << 8) | buf[pos + 1]; pos += 2; return v; }
    if (ai === 26) { need(4); const v = buf[pos] * 2 ** 24 + ((buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3]); pos += 4; return v; }
    if (ai === 27) { need(8); let v = 0; for (let i = 0; i < 8; i++) v = v * 256 + buf[pos + i]; pos += 8; if (!Number.isSafeInteger(v)) throw new Error('Zahl zu groß'); return v; }
    throw new Error('nicht unterstützte Länge');
  };
  switch (major) {
    case 0: return [len(), pos];
    case 1: return [-1 - len(), pos];
    case 2: case 3: { const n = len(); need(n); const b = buf.subarray(pos, pos + n); pos += n; return [major === 2 ? Buffer.from(b) : Buffer.from(b).toString('utf8'), pos]; }
    case 4: { const n = len(); if (n > 1000) throw new Error('zu lang'); const a: any[] = []; for (let i = 0; i < n; i++) { const [v, p] = cborDecode(buf, pos, depth + 1); a.push(v); pos = p; } return [a, pos]; }
    case 5: { const n = len(); if (n > 1000) throw new Error('zu lang'); const o: Record<string, any> = Object.create(null); for (let i = 0; i < n; i++) { const [k, p1] = cborDecode(buf, pos, depth + 1); const [v, p2] = cborDecode(buf, p1, depth + 1); o[String(k)] = v; pos = p2; } return [o, pos]; }
    case 7: if (ai === 20) return [false, pos]; if (ai === 21) return [true, pos]; if (ai === 22) return [null, pos]; throw new Error('nicht unterstützter Wert');
    default: throw new Error('nicht unterstützter Typ');
  }
}

/* ---------- Authenticator-Daten ---------- */
export function parseAuthData(ad: Buffer) {
  if (ad.length < 37) fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.');
  const flags = ad[32];
  const out: { rpIdHash: Buffer; up: boolean; uv: boolean; signCount: number; credId?: Buffer; cose?: Record<string, any> } = {
    rpIdHash: ad.subarray(0, 32), up: !!(flags & 0x01), uv: !!(flags & 0x04), signCount: ad.readUInt32BE(33),
  };
  if (flags & 0x40) {
    if (ad.length < 55) fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.');
    const n = ad.readUInt16BE(53);
    if (ad.length < 55 + n) fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.');
    out.credId = ad.subarray(55, 55 + n);
    try { out.cose = cborDecode(ad, 55 + n)[0]; } catch { fail(400, 'passkey_invalid', 'Der Schlüssel des Geräts ist nicht lesbar.'); }
  }
  return out;
}

/** COSE-Schlüssel → JWK (nur ES256/P-256 und RS256) */
export function coseToJwk(cose: Record<string, any> | undefined): { jwk: Record<string, string>; alg: number } {
  const kty = cose?.['1'], alg = cose?.['3'];
  if (kty === 2 && alg === -7 && cose!['-1'] === 1 && Buffer.isBuffer(cose!['-2']) && Buffer.isBuffer(cose!['-3']) && cose!['-2'].length === 32 && cose!['-3'].length === 32)
    return { jwk: { kty: 'EC', crv: 'P-256', x: b64u(cose!['-2']), y: b64u(cose!['-3']) }, alg };
  if (kty === 3 && alg === -257 && Buffer.isBuffer(cose!['-1']) && Buffer.isBuffer(cose!['-2']) && cose!['-1'].length >= 256)
    return { jwk: { kty: 'RSA', n: b64u(cose!['-1']), e: b64u(cose!['-2']) }, alg };
  return fail(400, 'passkey_unsupported', 'Dieses Gerät nutzt ein Schlüsselverfahren, das wir nicht unterstützen.');
}

/* ---------- Herkunft ---------- */
/** RP-ID und erlaubte Herkunft: im Betrieb fest aus PUBLIC_URL (www. und ohne), in Entwicklung/Tests die Herkunft der Anfrage */
export function relyingParty(req: FastifyRequest): { rpId: string; origins: string[] } {
  if (!config.dev) {
    const u = new URL(config.publicUrl);
    const rpId = (config.webauthnRpId || u.hostname).replace(/^www\./, '');
    return { rpId, origins: [`https://${rpId}`, `https://www.${rpId}`] };
  }
  const origin = String(req.headers.origin ?? '');
  let host = '';
  try { host = new URL(origin).hostname; } catch { fail(400, 'passkey_origin', 'Die Anmeldung mit Fingerabdruck geht nur direkt im Browser.'); }
  return { rpId: host, origins: [origin] };
}

/* ---------- Challenges (einmalig, in der DB) ---------- */
export function newChallenge(purpose: 'register' | 'login', rpId: string, userId: string | null) {
  run('DELETE FROM webauthn_challenges WHERE expires_at < ?', now());
  const challenge = b64u(randomBytes(32));
  const cid = b64u(randomBytes(12));
  run('INSERT INTO webauthn_challenges (id, user_id, purpose, challenge, rp_id, expires_at) VALUES (?,?,?,?,?,?)', cid, userId, purpose, challenge, rpId, now() + CHALLENGE_MS);
  return { cid, challenge };
}
function takeChallenge(cid: unknown, purpose: string, rpId: string, userId: string | null) {
  const c = typeof cid === 'string' ? one('SELECT * FROM webauthn_challenges WHERE id = ?', cid) : null;
  if (c) run('DELETE FROM webauthn_challenges WHERE id = ?', c.id);
  if (!c || c.purpose !== purpose || c.rp_id !== rpId || c.expires_at < now() || (userId && c.user_id !== userId))
    fail(400, 'passkey_expired', 'Die Anfrage ist abgelaufen. Bitte versuche es noch einmal.');
  return c!.challenge as string;
}
function checkClientData(raw: Buffer, type: string, challenge: string, origins: string[]) {
  let cd: any;
  try { cd = JSON.parse(raw.toString('utf8')); } catch { fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.'); }
  if (cd.type !== type || cd.challenge !== challenge) fail(400, 'passkey_invalid', 'Die Antwort des Geräts passt nicht zur Anfrage.');
  if (!origins.includes(cd.origin) || cd.crossOrigin === true) fail(400, 'passkey_origin', 'Die Anmeldung kam von einer fremden Seite.');
}

/* ---------- Einrichten ---------- */
export function registrationOptions(req: FastifyRequest, user: { id: string; email: string; first_name: string; last_name: string }) {
  const { rpId } = relyingParty(req);
  const { cid, challenge } = newChallenge('register', rpId, user.id);
  const existing = listPasskeys(user.id).map(p => ({ type: 'public-key', id: p.id }));
  return {
    challengeId: cid,
    publicKey: {
      challenge, rp: { id: rpId, name: 'BringMove Konsole' },
      user: { id: b64u(Buffer.from(user.id)), name: user.email, displayName: `${user.first_name} ${user.last_name}`.trim() || user.email },
      pubKeyCredParams: ALGS.map(alg => ({ type: 'public-key', alg })),
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      attestation: 'none', timeout: CHALLENGE_MS, excludeCredentials: existing,
    },
  };
}
export function finishRegistration(req: FastifyRequest, userId: string, body: Record<string, any>) {
  const { rpId, origins } = relyingParty(req);
  const challenge = takeChallenge(body.challengeId, 'register', rpId, userId);
  const cred = body.credential ?? {};
  const clientData = fromB64u(cred.response?.clientDataJSON, 'clientData');
  checkClientData(clientData, 'webauthn.create', challenge, origins);
  let att: any;
  try { att = cborDecode(fromB64u(cred.response?.attestationObject, 'attestation'))[0]; } catch { fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.'); }
  if (!Buffer.isBuffer(att?.authData)) fail(400, 'passkey_invalid', 'Ungültige Antwort des Geräts.');
  const ad = parseAuthData(att.authData);
  if (!ad.rpIdHash.equals(sha256(Buffer.from(rpId)))) fail(400, 'passkey_origin', 'Der Schlüssel gehört zu einer anderen Seite.');
  if (!ad.up || !ad.uv) fail(400, 'passkey_unverified', 'Bitte bestätige mit Fingerabdruck, Gesicht oder Geräte-PIN.');
  if (!ad.credId || !ad.cose) fail(400, 'passkey_invalid', 'Das Gerät hat keinen Schlüssel geliefert.');
  const credId = b64u(ad.credId!);
  if (typeof cred.id === 'string' && cred.id.replace(/=+$/, '') !== credId) fail(400, 'passkey_invalid', 'Die Antwort des Geräts ist widersprüchlich.');
  const { jwk, alg } = coseToJwk(ad.cose);
  try { createPublicKey({ key: jwk as any, format: 'jwk' }); } catch { fail(400, 'passkey_invalid', 'Der Schlüssel des Geräts ist ungültig.'); }
  if (one('SELECT 1 FROM staff_passkeys WHERE id = ?', credId)) fail(409, 'passkey_exists', 'Dieser Fingerabdruck-Zugang ist schon eingerichtet.');
  const name = String(body.name ?? '').trim().slice(0, 60) || 'Mein Gerät';
  run('INSERT INTO staff_passkeys (id, user_id, name, public_key, alg, sign_count, rp_id, created_at) VALUES (?,?,?,?,?,?,?,?)',
    credId, userId, name, JSON.stringify(jwk), alg, ad.signCount, rpId, now());
  return { id: credId, name };
}

/* ---------- Anmelden ---------- */
export function loginOptions(req: FastifyRequest) {
  const { rpId } = relyingParty(req);
  const { cid, challenge } = newChallenge('login', rpId, null);
  return { challengeId: cid, publicKey: { challenge, rpId, userVerification: 'required', timeout: CHALLENGE_MS, allowCredentials: [] } };
}
/** Prüft die Anmeldung und gibt die Nutzer-ID zurück (Rolle/Aktivität prüft der Aufrufer) */
export function finishLogin(req: FastifyRequest, body: Record<string, any>): string {
  const { rpId, origins } = relyingParty(req);
  const challenge = takeChallenge(body.challengeId, 'login', rpId, null);
  const cred = body.credential ?? {};
  const pk = typeof cred.id === 'string' ? one('SELECT * FROM staff_passkeys WHERE id = ?', cred.id.replace(/=+$/, '')) : null;
  if (!pk || pk.rp_id !== rpId) fail(401, 'passkey_unknown', 'Dieser Fingerabdruck-Zugang ist bei uns nicht (mehr) eingerichtet. Melde dich mit Passwort an und richte ihn unter „Mein Zugang“ neu ein.');
  const clientData = fromB64u(cred.response?.clientDataJSON, 'clientData');
  checkClientData(clientData, 'webauthn.get', challenge, origins);
  const authData = fromB64u(cred.response?.authenticatorData, 'authData');
  const ad = parseAuthData(authData);
  if (!ad.rpIdHash.equals(sha256(Buffer.from(rpId)))) fail(401, 'passkey_origin', 'Der Schlüssel gehört zu einer anderen Seite.');
  if (!ad.up || !ad.uv) fail(401, 'passkey_unverified', 'Bitte bestätige mit Fingerabdruck, Gesicht oder Geräte-PIN.');
  const handle = cred.response?.userHandle;
  if (handle && fromB64u(handle, 'userHandle').toString('utf8') !== pk!.user_id) fail(401, 'passkey_invalid', 'Die Antwort des Geräts passt nicht zum Zugang.');
  const sig = fromB64u(cred.response?.signature, 'signature');
  let ok = false;
  try { ok = verify('sha256', Buffer.concat([authData, sha256(clientData)]), createPublicKey({ key: JSON.parse(pk!.public_key), format: 'jwk' }), sig); } catch { ok = false; }
  if (!ok) fail(401, 'passkey_invalid', 'Die Bestätigung des Geräts ist ungültig.');
  // Zähler: bleibt bei synchronisierten Passkeys 0; steigt er nicht, wurde der Schlüssel womöglich kopiert
  if ((ad.signCount > 0 || pk!.sign_count > 0) && ad.signCount <= pk!.sign_count) fail(401, 'passkey_cloned', 'Dieser Fingerabdruck-Zugang wurde aus Sicherheitsgründen abgelehnt. Bitte melde dich mit Passwort an.');
  run('UPDATE staff_passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?', ad.signCount, now(), pk!.id);
  return pk!.user_id as string;
}

/* ---------- Verwalten ---------- */
export function listPasskeys(userId: string): { id: string; name: string; createdAt: number; lastUsedAt: number | null }[] {
  return all('SELECT id, name, created_at, last_used_at FROM staff_passkeys WHERE user_id = ? ORDER BY created_at', userId)
    .map(r => ({ id: r.id, name: r.name, createdAt: r.created_at, lastUsedAt: r.last_used_at ?? null }));
}
