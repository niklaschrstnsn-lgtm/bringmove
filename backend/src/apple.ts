/* „Mit Apple anmelden“ (Web-App auf Apple-Geräten, Sign in with Apple JS).
 * Die App bekommt von Apple ein ID-Token (JWT, RS256) und schickt es an POST /api/auth/apple.
 * Wir prüfen die Signatur mit Apples öffentlichen Schlüsseln (appleid.apple.com/auth/keys),
 * Aussteller, Empfänger (unsere Services-ID), Ablauf und bestätigte E-Mail.
 * Ohne APPLE_CLIENT_ID ist die Funktion aus (die App blendet den Knopf dann aus).
 * Den Namen schickt Apple nur bei der allerersten Anmeldung an die App – nicht im Token. */
import { createPublicKey, verify } from 'node:crypto';
import { config } from './config.ts';
import { fail } from './domain.ts';

export type AppleUser = { sub: string; email: string };
export const appleEnabled = () => !!config.appleClientId;

const ISSUER = 'https://appleid.apple.com';
const KEYS_URL = 'https://appleid.apple.com/auth/keys';
let keyCache: { at: number; keys: Record<string, any>[] } | null = null;
/** Nur für Tests: Schlüssel-Speicher leeren */
export const resetAppleKeys = () => { keyCache = null; };

async function appleKeys(force = false): Promise<Record<string, any>[]> {
  if (!force && keyCache && Date.now() - keyCache.at < 3600_000) return keyCache.keys;
  let keys: Record<string, any>[];
  try {
    const r = await fetch(KEYS_URL);
    if (!r.ok) throw new Error('keys');
    keys = ((await r.json()) as { keys?: Record<string, any>[] }).keys ?? [];
  } catch { fail(502, 'apple_unreachable', 'Apple ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.'); }
  keyCache = { at: Date.now(), keys: keys! };
  return keys!;
}

const b64json = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
const bad = (): never => fail(401, 'apple_token', 'Anmeldung mit Apple fehlgeschlagen. Bitte versuche es erneut.');

export async function verifyAppleToken(credential: unknown): Promise<AppleUser> {
  if (!appleEnabled()) fail(404, 'apple_off', 'Die Anmeldung mit Apple ist nicht eingerichtet.');
  if (typeof credential !== 'string' || credential.length < 20 || credential.length > 5000) fail(400, 'apple_token', 'Anmeldung mit Apple fehlgeschlagen. Bitte versuche es erneut.');
  const parts = (credential as string).split('.');
  if (parts.length !== 3) bad();
  let head: Record<string, any>, t: Record<string, any>;
  try { head = b64json(parts[0]); t = b64json(parts[1]); } catch { return bad(); }
  if (head!.alg !== 'RS256' || typeof head!.kid !== 'string') bad();
  // Schlüssel suchen; unbekannte Schlüssel-ID → einmal frisch laden (Apple wechselt Schlüssel)
  let jwk = (await appleKeys()).find(k => k.kid === head.kid);
  if (!jwk) jwk = (await appleKeys(true)).find(k => k.kid === head.kid);
  if (!jwk || jwk.kty !== 'RSA') bad();
  let ok = false;
  try { ok = verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: { kty: 'RSA', n: jwk!.n, e: jwk!.e } as any, format: 'jwk' }), Buffer.from(parts[2], 'base64url')); } catch { ok = false; }
  if (!ok) bad();
  const valid = t!.iss === ISSUER && t!.aud === config.appleClientId && Number(t!.exp) * 1000 > Date.now()
    && (t!.email_verified === true || t!.email_verified === 'true') && typeof t!.sub === 'string' && t!.sub && typeof t!.email === 'string' && t!.email;
  if (!valid) bad();
  return { sub: String(t!.sub), email: String(t!.email).toLowerCase() };
}
