/* node:crypto – die von BringMove genutzten Funktionen, synchron mit @noble */
import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { gcm } from '@noble/ciphers/aes.js';

const bytes = (x: any, enc?: string): Uint8Array => typeof x === 'string' ? Buffer.from(x, (enc as any) ?? 'utf8') : x instanceof Uint8Array ? x : Buffer.from(x);
const out = (u: Uint8Array, enc?: string) => (enc ? Buffer.from(u).toString(enc as any) : Buffer.from(u));
/** Ganzzahl in [min, max) ohne Verzerrung (Verwerfungsverfahren), wie node:crypto randomInt */
export function randomInt(min: number, max: number) { const range = max - min, limit = Math.floor(0x100000000 / range) * range, a = new Uint32Array(1); do globalThis.crypto.getRandomValues(a); while (a[0] >= limit); return min + (a[0] % range); }
export function randomBytes(n: number) { const a = new Uint8Array(n); globalThis.crypto.getRandomValues(a); return Buffer.from(a); }
export function createHash(_alg: 'sha256') { let data = new Uint8Array(0); const h = { update(x: any) { data = Buffer.concat([data, bytes(x)]); return h; }, digest: (enc?: string) => out(sha256(data), enc) }; return h; }
export function createHmac(_alg: 'sha256', key: any) { let data = new Uint8Array(0); const h = { update(x: any) { data = Buffer.concat([data, bytes(x)]); return h; }, digest: (enc?: string) => out(hmac(sha256, bytes(key), data), enc) }; return h; }
export function scryptSync(pw: any, salt: any, len: number) { return Buffer.from(scrypt(bytes(pw), bytes(salt), { N: 16384, r: 8, p: 1, dkLen: len })); }
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export function createCipheriv(_alg: string, key: Uint8Array, iv: Uint8Array) {
  let data = new Uint8Array(0); let tag = new Uint8Array(0);
  return {
    update(x: any, enc?: string) { data = Buffer.concat([data, bytes(x, enc)]); return Buffer.alloc(0); },
    final() { const r = gcm(key, iv).encrypt(data); tag = r.slice(r.length - 16); return Buffer.from(r.slice(0, r.length - 16)); },
    getAuthTag: () => Buffer.from(tag),
  };
}
export function createDecipheriv(_alg: string, key: Uint8Array, iv: Uint8Array) {
  let data = new Uint8Array(0); let tag = new Uint8Array(0);
  return {
    setAuthTag(t: Uint8Array) { tag = t; },
    update(x: any) { data = Buffer.concat([data, bytes(x)]); return Buffer.alloc(0); },
    final() { return Buffer.from(gcm(key, iv).decrypt(Buffer.concat([data, tag]))); },
  };
}
/* Web-Push (webpush.ts) gibt es in der Demo nicht – PUSH_ENABLED ist dort aus */
const noDemo = (): never => { throw new Error('In der Demo nicht verfügbar'); };
export const createECDH = noDemo, createPrivateKey = noDemo, sign = noDemo;
/* Fingerabdruck-Anmeldung der Konsole (passkeys.ts) gibt es in der Demo ebenfalls nicht */
export const createPublicKey = noDemo, verify = noDemo;
