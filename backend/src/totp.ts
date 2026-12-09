/* Zwei-Faktor-Anmeldung (TOTP, RFC 6238) für die Support-Konsole – kompatibel mit Google Authenticator,
 * Microsoft Authenticator, 1Password usw.: 6 Ziffern, 30 Sekunden, HMAC-SHA1. Ein Code gilt nur einmal. */
import { createHmac, randomBytes } from 'node:crypto';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf: Uint8Array) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += ALPHA[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += ALPHA[(value << (5 - bits)) & 31];
  return out;
}
export function unbase32(s: string) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, ''); const out: number[] = [];
  let bits = 0, value = 0;
  for (const c of clean) { value = (value << 5) | ALPHA.indexOf(c); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
export const newSecret = () => base32(randomBytes(20));
export const stepAt = (t = Date.now()) => Math.floor(t / 30_000);

export function codeFor(secret: string, step: number) {
  const msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
/** Prüft einen Code (±1 Zeitfenster Toleranz für ungenaue Uhren). Gibt das Zeitfenster zurück, oder null.
 *  `after`: zuletzt benutztes Zeitfenster – gleiche oder ältere Codes gelten nicht noch einmal. */
export function verifyCode(secret: string, code: unknown, after = -1, t = Date.now()): number | null {
  const c = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const now = stepAt(t);
  for (const s of [now, now - 1, now + 1]) if (s > after && codeFor(secret, s) === c) return s;
  return null;
}
export const otpauthUrl = (secret: string, account: string) =>
  `otpauth://totp/${encodeURIComponent('BringMove Konsole:' + account)}?secret=${secret}&issuer=${encodeURIComponent('BringMove Konsole')}&digits=6&period=30`;
