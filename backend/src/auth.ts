import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';
import { assertContactDone } from './terms.ts';

/* ---------- Passwörter (scrypt) ---------- */
export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString('base64url');
  return `scrypt$${salt}$${scryptSync(pw, salt, 32).toString('base64url')}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [, salt, hash] = stored.split('$');
  if (!salt || !hash) return false;
  const a = scryptSync(pw, salt, 32), b = Buffer.from(hash, 'base64url');
  return a.length === b.length && timingSafeEqual(a, b);
}
export const hashCode = (code: string) => createHmac('sha256', config.jwtSecret).update(code).digest('base64url');

/* ---------- Tokens (HS256-JWT) ---------- */
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function signToken(payload: { sub: string; sid: string; role: string }) {
  const body = { ...payload, iat: Math.floor(now() / 1000), exp: Math.floor(now() / 1000) + config.tokenTtlDays * 86400 };
  const data = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(body)}`;
  return `${data}.${createHmac('sha256', config.jwtSecret).update(data).digest('base64url')}`;
}
export function verifyToken(token: string): { sub: string; sid: string; role: string } | null {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const expect = createHmac('sha256', config.jwtSecret).update(`${h}.${p}`).digest();
  const got = Buffer.from(s, 'base64url');
  if (expect.length !== got.length || !timingSafeEqual(expect, got)) return null;
  try {
    const body = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (body.exp * 1000 < now()) return null;
    return body;
  } catch { return null; }
}

export function createSession(userId: string, role: string, device?: string) {
  const sid = randomBytes(12).toString('base64url');
  run('INSERT INTO sessions (id,user_id,device,created_at,last_seen_at) VALUES (?,?,?,?,?)', sid, userId, device || 'Unbekanntes Gerät', now(), now());
  return { token: signToken({ sub: userId, sid, role }), sid };
}

export type Auth = { userId: string; sid: string; role: 'customer' | 'driver' | 'admin' };
declare module 'fastify' { interface FastifyRequest { auth?: Auth } }

/** Liest und prüft den Bearer-Token; wirft 401, wenn ungültig oder Sitzung beendet */
export function requireAuth(req: FastifyRequest, role?: Auth['role']): Auth {
  if (req.auth) { if (role && req.auth.role !== role) fail(403, 'forbidden', 'Keine Berechtigung.'); return req.auth; }
  const h = req.headers.authorization || '';
  const t = verifyToken(h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!t) fail(401, 'unauthorized', 'Bitte melde dich an.');
  const s = one('SELECT s.revoked, u.deleted_at, u.blocked_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.user_id = ?', t!.sid, t!.sub);
  if (!s || s.revoked || s.deleted_at) fail(401, 'session_ended', 'Deine Sitzung wurde beendet. Bitte melde dich erneut an.');
  if (s!.blocked_at) fail(403, 'blocked', 'Dein Konto ist gesperrt. Bitte wende dich an bringmove.de@gmail.com.');
  assertContactDone(t!.sub, req.url); // Eingangssperre: erst E-Mail und Handynummer bestätigen
  run('UPDATE sessions SET last_seen_at = ? WHERE id = ?', now(), t!.sid);
  req.auth = { userId: t!.sub, sid: t!.sid, role: t!.role as Auth['role'] };
  if (role && req.auth.role !== role) fail(403, 'forbidden', 'Keine Berechtigung.');
  return req.auth;
}
export function requireAdmin(req: FastifyRequest) {
  const key = req.headers['x-admin-key'];
  if (config.adminKey && key === config.adminKey) return;
  if (config.devOpenAdmin && !config.adminKey) return; // nur lokal mit DEV_OPEN_ADMIN=true (bzw. in Tests) offen
  const a = requireAuth(req, 'admin');
  // Support-Konsole: Admin-Endpunkte nur für Inhaber und Administration (Support/Nur-lesen arbeiten über /api/staff)
  const st = one('SELECT staff_role, active FROM staff WHERE user_id = ?', a.userId);
  if (st && (!st.active || !['owner', 'admin'].includes(st.staff_role))) fail(403, 'forbidden', 'Dafür fehlt deiner Rolle die Berechtigung.');
}
