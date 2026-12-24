/* Web-Push für die Web-App (bringmove.de/app) – ohne Fremdanbieter-Konto.
 * Standard „Web Push“: Verschlüsselung RFC 8291 (aes128gcm), Absender-Kennung VAPID RFC 8292 (ES256).
 * Der VAPID-Schlüssel wird aus JWT_SECRET abgeleitet (kein eigenes Geheimnis nötig) oder per WEB_PUSH_PRIVATE_KEY gesetzt.
 * Wird JWT_SECRET geändert, meldet die App ihr Abo beim nächsten Öffnen automatisch neu an.
 * Abos stehen in push_tokens (platform = 'webpush', token = JSON {endpoint, p256dh, auth}) – keine eigene Tabelle.
 * Gesendet wird nur an bekannte Push-Dienste der Browser (Schutz davor, dass der Server beliebige Adressen aufruft). */
import * as nc from 'node:crypto';
import { config } from './config.ts';
import { all, run, now } from './db.ts';
import { fail } from './domain.ts';

const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const unb64u = (s: string) => Buffer.from(s, 'base64url');

/** Push-Dienste von Chrome/Edge/Android (FCM), Firefox (Mozilla), Safari (Apple), Windows (WNS) */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export function allowedEndpoint(endpoint: string) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; }
}

let keys: { publicKey: string; key: nc.KeyObject } | null = null;
/** VAPID-Schlüsselpaar (P-256). Öffentlicher Teil geht an die App (applicationServerKey). */
export function vapid() {
  if (keys) return keys;
  const d = process.env.WEB_PUSH_PRIVATE_KEY ? unb64u(process.env.WEB_PUSH_PRIVATE_KEY) : nc.createHmac('sha256', config.jwtSecret).update('bringmove-webpush-v1').digest();
  const ecdh = nc.createECDH('prime256v1'); ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey();
  const key = nc.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  keys = { publicKey: b64u(pub), key };
  return keys;
}
export const webPushEnabled = () => config.pushEnabled;

/** Authorization-Kopf (VAPID): signiertes Token für den Push-Dienst der Adresse */
export function vapidHeader(endpoint: string, at = Math.floor(Date.now() / 1000)) {
  const { publicKey, key } = vapid();
  const enc = (o: object) => b64u(Buffer.from(JSON.stringify(o)));
  const data = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud: new URL(endpoint).origin, exp: at + 12 * 3600, sub: 'mailto:bringmove.de@gmail.com' })}`;
  const sig = nc.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${data}.${b64u(sig)}, k=${publicKey}`;
}

const hmac = (key: Uint8Array, data: Uint8Array) => nc.createHmac('sha256', key).update(data).digest();
/** HKDF mit einem Block (Länge ≤ 32) */
const hkdf = (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) => hmac(hmac(salt, ikm), Buffer.concat([info, Buffer.from([1])])).subarray(0, len);

/** Verschlüsselt die Nachricht für ein Abo (RFC 8291, ein Datensatz). salt/serverKeys nur für Tests. */
export function encrypt(payload: string, p256dh: string, auth: string, opts: { salt?: Uint8Array; ecdh?: nc.ECDH } = {}) {
  const ua = unb64u(p256dh), authSecret = unb64u(auth);
  const as = opts.ecdh ?? nc.createECDH('prime256v1'); if (!opts.ecdh) as.generateKeys();
  const asPub = as.getPublicKey();
  const shared = as.computeSecret(ua);
  const ikm = hkdf(authSecret, shared, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32);
  const salt = opts.salt ?? nc.randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = nc.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); Buffer.from(salt).copy(head, 0); head.writeUInt32BE(4096, 16); head.writeUInt8(asPub.length, 20);
  return Buffer.concat([head, asPub, body]);
}

type Sub = { endpoint: string; p256dh: string; auth: string };
/** Abo aus PushSubscription.toJSON() prüfen und speichern (höchstens 10 Geräte je Konto) */
export function saveSubscription(userId: string, s: any) {
  const endpoint = typeof s?.endpoint === 'string' ? s.endpoint : '', p256dh = s?.keys?.p256dh, auth = s?.keys?.auth;
  if (endpoint.length > 1000 || !allowedEndpoint(endpoint)) fail(400, 'invalid_endpoint', 'Dieser Browser wird für Mitteilungen nicht unterstützt.');
  if (typeof p256dh !== 'string' || unb64u(p256dh).length !== 65 || typeof auth !== 'string' || unb64u(auth).length !== 16) fail(400, 'invalid_keys', 'Ungültiges Abo.');
  removeSubscription(endpoint);
  run('INSERT INTO push_tokens (token, user_id, platform, created_at) VALUES (?,?,?,?)', JSON.stringify({ endpoint, p256dh, auth }), userId, 'webpush', now());
  const extra = all("SELECT token FROM push_tokens WHERE user_id = ? AND platform = 'webpush' ORDER BY created_at DESC", userId).slice(10);
  for (const r of extra) run('DELETE FROM push_tokens WHERE token = ?', r.token);
}
/** Abo entfernen (Abmelden, Gerät abgemeldet, Push-Dienst meldet „gibt es nicht mehr“) */
export function removeSubscription(endpoint: string, userId?: string) {
  for (const r of all("SELECT token, user_id FROM push_tokens WHERE platform = 'webpush'")) {
    try { if (JSON.parse(r.token as string).endpoint === endpoint && (!userId || r.user_id === userId)) run('DELETE FROM push_tokens WHERE token = ?', r.token); } catch { /* altes Format */ }
  }
}

/** Nachricht an alle Web-Abos eines Kontos (best effort, Fehler werden nur protokolliert) */
export async function sendWebPush(rows: { token: string }[], msg: { title: string; body: string; url: string; image?: string; tag?: string; important?: boolean; urgent?: boolean }) {
  const { urgent, ...content } = msg;
  const payload = JSON.stringify(content);
  await Promise.all(rows.map(async r => {
    let s: Sub; try { s = JSON.parse(r.token); } catch { return; }
    if (!allowedEndpoint(s.endpoint)) return;
    try {
      const res = await fetch(s.endpoint, {
        method: 'POST',
        headers: { Authorization: vapidHeader(s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: msg.important || urgent ? 'high' : 'normal' },
        body: encrypt(payload, s.p256dh, s.auth),
      });
      if (res.status === 404 || res.status === 410) removeSubscription(s.endpoint);
      else if (!res.ok && config.dev) console.warn(`Web-Push abgelehnt (${res.status})`);
    } catch { /* Push ist best effort */ }
  }));
}
