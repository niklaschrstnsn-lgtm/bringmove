/* Support-Konsole: Mitarbeiter-Anmeldung, Rollen & Rechte, Tickets, interne Notizen, Support-Chat, Prüfungen, Audit-Protokoll.
 * Mitarbeiter sind Konten mit users.role = 'admin' und einem Eintrag in `staff` (Rolle). Kunden- und Fahrerkonten haben hier nie Zugriff.
 * Oberfläche: backend/console/ (ausgeliefert unter /console/). */
import { setTestFlag, testOut } from './testorders.ts';
import { isShopAccount, phoneOf } from './shopaccount.ts';
import { groupTodo } from './grouptodo.ts';
import { openHandover, answerHandover } from './supportbot.ts';
import { endSharingOf } from './location.ts';
import { hitsFor, recordHit, clearHits, throttle } from './ratelimit.ts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, tx, id, now } from './db.ts';
import { fail, str, isEmail, strongPassword, maskPhone, HttpError, MAX_CODE_ATTEMPTS, berlinDate, place } from './domain.ts';
import { hashPassword, verifyPassword, createSession, requireAuth } from './auth.ts';
import { notify, postMessage } from './messaging.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { companyReviewData, listCompanyIds } from './company.ts';
import { assertTradeReady, tradeOut } from './trade.ts';
import { duplicateHints, finishIdentity, identityRequestOut, requestIdentity } from './watch.ts';
import { decideTrade, privateLimitList, privateLimitOut } from './privatelimit.ts';
import { reviewSelfie } from './documents.ts';
import { filePath, privateName } from './files.ts';
import { newSecret, verifyCode, otpauthUrl } from './totp.ts';
import { registrationOptions, finishRegistration, loginOptions, finishLogin, listPasskeys } from './passkeys.ts';
import { confirmationsOf } from './trade.ts';
import { driverChecks } from './kyc.ts';
import { hintsOf } from './hints.ts';
import { refreshProvider, yearTotals, yearReport } from './psttg.ts';
import { encrypt, decrypt } from './payouts.ts';
import { driverModes, MODE_LABEL } from './modes.ts';
import { listPayments } from './payments.ts';
import { refundTransport, orderMoney, refundStats } from './refunds.ts';
import { unlockCode } from './orders.ts';
import { itemsOut } from './items.ts';
import { needOut } from './vehicleneed.ts';
import { expressOut } from './express.ts';
import { recipientOut } from './recipients.ts';
import { detailsOut } from './details.ts';
import { cancelReasonsOf, cancelReasonStats } from './cancelreasons.ts';
import { carryAgreed } from './carry.ts';
import { createToken, consumeToken, sendSafe, templates, deviceLabel } from './email.ts';
import { driversOnline, openChecks, suspendedDrivers } from './checks.ts';

export type StaffRole = 'owner' | 'admin' | 'support' | 'viewer';
export const STAFF_ROLES: StaffRole[] = ['owner', 'admin', 'support', 'viewer'];
export const ROLE_LABEL: Record<StaffRole, string> = { owner: 'Inhaber', admin: 'Administration', support: 'Support', viewer: 'Nur lesen' };

/** Rechte je Rolle – jede Rolle hat alle Rechte der Rollen darunter */
const PERMS: Record<StaffRole, string[]> = {
  viewer: ['tickets.read', 'chats.read', 'users.read', 'orders.read', 'drivers.read', 'market.read'],
  support: ['tickets.write', 'chats.write', 'notes.write', 'reviews.moderate', 'market.moderate', 'orders.manage'],
  admin: ['drivers.verify', 'identity.verify', 'documents.read', 'payouts.manage', 'audit.read', 'contact.read', 'stats.read', 'users.block', 'snippets.manage', 'market.business'],
  owner: ['staff.manage', 'system.manage'],
};
export function permissionsOf(role: StaffRole) {
  const order = STAFF_ROLES.slice().reverse(); // viewer → owner
  return order.slice(0, order.indexOf(role) + 1).flatMap(r => PERMS[r]);
}

export type Staff = { userId: string | null; role: StaffRole; label: string };
declare module 'fastify' { interface FastifyRequest { staff?: Staff } }

/** Rolle eines Admin-Kontos. Ältere Admin-Konten ohne Eintrag gelten als 'admin'. Deaktiviert → null. */
export function staffRoleOf(userId: string): StaffRole | null {
  const s = one('SELECT staff_role, active FROM staff WHERE user_id = ?', userId);
  if (!s) return one(`SELECT 1 FROM users WHERE id = ? AND role = 'admin' AND deleted_at IS NULL`, userId) ? 'admin' : null;
  return s.active ? s.staff_role : null;
}

export function requireStaff(req: FastifyRequest, perm?: string): Staff {
  if (!req.staff) {
    const key = req.headers['x-admin-key'];
    if (config.adminKey && key === config.adminKey) req.staff = { userId: null, role: 'owner', label: 'Admin-Schlüssel' };
    else {
      const a = requireAuth(req, 'admin');
      const role = staffRoleOf(a.userId) ?? fail(403, 'staff_inactive', 'Dein Mitarbeiterzugang ist deaktiviert.');
      const u = one('SELECT first_name, last_name FROM users WHERE id = ?', a.userId)!;
      req.staff = { userId: a.userId, role: role as StaffRole, label: `${u.first_name} ${u.last_name}` };
    }
  }
  if (perm && !permissionsOf(req.staff.role).includes(perm)) fail(403, 'forbidden', 'Dafür fehlt deiner Rolle die Berechtigung.');
  return req.staff;
}

export function audit(actor: Staff | null, action: string, target?: string | null, detail?: string | null) {
  run('INSERT INTO audit_log (actor_id, actor_label, action, target, detail, created_at) VALUES (?,?,?,?,?,?)',
    actor?.userId ?? null, actor?.label ?? 'System', action, target ?? null, detail ? detail.slice(0, 500) : null, now());
}

/** Legt ein Mitarbeiterkonto an (auch für das CLI-Skript und die Demo-Daten) */
export function createStaff(p: { email: string; password: string; firstName: string; lastName: string; role: StaffRole }) {
  const email = p.email.trim().toLowerCase();
  if (!isEmail(email)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse ein.');
  if (!STAFF_ROLES.includes(p.role)) fail(400, 'validation', 'Unbekannte Rolle.');
  strongPassword(p.password);
  if (one('SELECT 1 FROM users WHERE email = ?', email)) fail(409, 'email_taken', 'Zu dieser E-Mail gibt es bereits ein Konto.');
  const uid = id('u');
  tx(() => {
    run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone_verified, identity_status, email_verified, created_at) VALUES (?,'admin',?,?,?,?,0,'verified',1,?)`,
      uid, email, hashPassword(p.password), p.firstName.trim(), p.lastName.trim(), now());
    run('INSERT INTO staff (user_id, staff_role, active, created_at) VALUES (?,?,1,?)', uid, p.role, now());
  });
  return uid;
}

/* ---------- Schutz vor Passwort-Raten: 5 Fehlversuche → 15 Minuten gesperrt ---------- */
// (in der DB, siehe ratelimit.ts – gilt auch nach einem Neustart)
function checkLock(key: string) {
  if (hitsFor('stafflogin:' + key, 15 * 60_000) >= 5) fail(429, 'locked', 'Zu viele Fehlversuche. Bitte versuche es in 15 Minuten erneut.');
}
const failedAttempt = (key: string) => recordHit('stafflogin:' + key);

export const CASE_STEPS = ['Neu', 'In Prüfung', 'Rückfrage offen', 'Antwort erhalten', 'Abgeschlossen'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const DOC_LABEL: Record<string, string> = { id_front: 'Ausweis Vorderseite', id_back: 'Ausweis Rückseite', license_front: 'Führerschein Vorderseite', license_back: 'Führerschein Rückseite', selfie: 'Selfie', trade_license: 'Gewerbenachweis / Registerauszug' };
/** Prüfunterlagen (Ausweis, Selfie, Gewerbenachweis) sind nie öffentlich – nur über /api/staff/files mit Berechtigung */
// Altbestand: vor der privaten Ablage eingereichte Unterlagen liegen noch im öffentlichen Ordner – diese Sperre schützt sie.
// Sicherheitsnetz: gibt es eine private Datei gleichen Namens, ist auch der öffentliche Pfad gesperrt.
export const isPrivateUpload = (file: string) => !!one('SELECT 1 FROM driver_documents d JOIN uploads u ON u.id = d.upload_id WHERE u.file IN (?, ?)', file, privateName(file))
  || !!one('SELECT 1 FROM uploads WHERE file = ?', privateName(file));

const ORDER_STATUS: Record<string, string> = { open: 'Offen', confirmed: 'Bestätigt', at_pickup: 'Am Abholort', in_transit: 'Unterwegs', at_dropoff: 'Am Lieferort', delivered: 'Zugestellt', cancelled: 'Storniert', expired: 'Abgelaufen' };

export function registerStaffRoutes(app: FastifyInstance) {
  // Prüfunterlagen nicht über den öffentlichen Upload-Ordner ausliefern
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/uploads/')) return;
    const file = decodeURIComponent(req.url.slice(9).split('?')[0]);
    if (isPrivateUpload(file)) return reply.status(404).send({ error: 'not_found', message: 'Nicht gefunden.' });
  });
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;
  const P = (req: any) => (req.params ?? {}) as Record<string, string>;
  const Q = (req: any) => (req.query ?? {}) as Record<string, string>;
  const name = (uid?: string | null) => { if (!uid) return null; const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? `${u.first_name} ${u.last_name}` : '–'; };
  const staffOut = (uid: string) => {
    const u = one('SELECT id, email, first_name, last_name, created_at FROM users WHERE id = ?', uid)!;
    const role = staffRoleOf(uid);
    const s = one('SELECT active FROM staff WHERE user_id = ?', uid);
    const tf = one('SELECT totp_enabled_at FROM users WHERE id = ?', uid);
    return { id: u.id, email: u.email, name: `${u.first_name} ${u.last_name}`, role: role ?? one('SELECT staff_role FROM staff WHERE user_id = ?', uid)?.staff_role, roleLabel: role ? ROLE_LABEL[role] : 'Deaktiviert', active: s ? !!s.active : true, createdAt: u.created_at, twoFactor: !!tf?.totp_enabled_at, passkeys: one('SELECT COUNT(*) n FROM staff_passkeys WHERE user_id = ?', uid)!.n as number };
  };

  /** Hinweis-Mail nach jeder erfolgreichen Konsolen-Anmeldung – im Hintergrund, ein Fehler beim Versand bricht das Login nie ab */
  const loginNotice = (u: Record<string, any>, method: string, req: FastifyRequest) =>
    void sendSafe(u.email, 'staffLoginNotice', templates.staffLoginNotice(u.first_name, method, deviceLabel(req.headers['user-agent'])));

  /* ===== Anmeldung ===== */
  app.post('/api/staff/login', async req => {
    const b = B(req); const email = String(b.email ?? '').trim().toLowerCase();
    checkLock(email);
    const u = one(`SELECT * FROM users WHERE email = ? AND deleted_at IS NULL`, email);
    if (!u || u.role !== 'admin' || !verifyPassword(String(b.password ?? ''), u.password_hash)) { failedAttempt(email); fail(401, 'invalid_login', 'E-Mail oder Passwort ist falsch.'); }
    const role = staffRoleOf(u!.id) ?? fail(403, 'staff_inactive', 'Dein Mitarbeiterzugang ist deaktiviert.');
    // Zwei-Faktor: nach richtigem Passwort zusätzlich der Code aus der Authenticator-App
    if (u!.totp_enabled_at) {
      if (b.code === undefined || b.code === '') fail(401, 'code_required', 'Bitte gib den 6-stelligen Code aus deiner Authenticator-App ein.');
      const step = verifyCode(decrypt(u!.totp_secret), b.code, u!.totp_last_step ?? -1);
      if (step === null) { failedAttempt(email); fail(401, 'invalid_code', 'Der Code stimmt nicht oder wurde schon benutzt. Nimm den aktuellen Code aus der App.'); }
      run('UPDATE users SET totp_last_step = ? WHERE id = ?', step, u!.id);
    }
    clearHits('stafflogin:' + email);
    const s = createSession(u!.id, 'admin', 'Support-Konsole');
    audit({ userId: u!.id, role: role as StaffRole, label: `${u!.first_name} ${u!.last_name}` }, 'Anmeldung', null, null);
    loginNotice(u!, u!.totp_enabled_at ? 'Passwort und Code aus der Authenticator-App' : 'Passwort', req);
    return { token: s.token, staff: { ...staffOut(u!.id), permissions: permissionsOf(role as StaffRole) } };
  });
  app.get('/api/staff/me', async req => {
    const s = requireStaff(req);
    return s.userId ? { ...staffOut(s.userId), permissions: permissionsOf(s.role) } : { id: null, name: s.label, role: s.role, roleLabel: ROLE_LABEL[s.role], permissions: permissionsOf(s.role) };
  });
  /** Eigenes Passwort ändern – beendet alle anderen Sitzungen dieses Zugangs */
  app.post('/api/staff/me/password', async req => {
    const s = requireStaff(req);
    if (!s.userId) fail(400, 'no_account', 'Mit dem Admin-Schlüssel gibt es kein Passwort zu ändern.');
    const b = B(req); const u = one('SELECT password_hash FROM users WHERE id = ?', s.userId)!;
    if (!verifyPassword(String(b.current ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Das aktuelle Passwort stimmt nicht.');
    const pw = String(b.password ?? '');
    strongPassword(pw);
    if (verifyPassword(pw, u.password_hash)) fail(400, 'same_password', 'Das neue Passwort muss sich vom alten unterscheiden.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), s.userId);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?', s.userId, req.auth!.sid);
    audit(s, 'Passwort geändert', null, null);
    return { ok: true };
  });
  /* Zwei-Faktor-Anmeldung einrichten / abschalten (eigener Zugang) */
  const ownUser = (req: FastifyRequest) => { const s = requireStaff(req); if (!s.userId) fail(400, 'no_account', 'Mit dem Admin-Schlüssel gibt es keine Zwei-Faktor-Anmeldung.'); return { s, u: one('SELECT * FROM users WHERE id = ?', s.userId)! }; };
  app.post('/api/staff/me/2fa/setup', async req => {
    const { u } = ownUser(req);
    if (!verifyPassword(String(B(req).password ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Das Passwort stimmt nicht.');
    if (u.totp_enabled_at) fail(409, 'enabled', 'Die Zwei-Faktor-Anmeldung ist schon eingeschaltet.');
    const secret = newSecret();
    run('UPDATE users SET totp_pending = ? WHERE id = ?', encrypt(secret), u.id);
    return { secret, url: otpauthUrl(secret, u.email) };
  });
  app.post('/api/staff/me/2fa/enable', async req => {
    const { s, u } = ownUser(req);
    if (!u.totp_pending) fail(409, 'state', 'Bitte starte die Einrichtung zuerst.');
    const secret = decrypt(u.totp_pending), step = verifyCode(secret, B(req).code);
    if (step === null) fail(400, 'invalid_code', 'Der Code stimmt nicht. Prüfe, ob die Uhrzeit deines Handys stimmt, und nimm den aktuellen Code.');
    run('UPDATE users SET totp_secret = ?, totp_pending = NULL, totp_enabled_at = ?, totp_last_step = ? WHERE id = ?', u.totp_pending, now(), step, u.id);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?', u.id, req.auth!.sid);
    audit(s, 'Zwei-Faktor-Anmeldung eingeschaltet', null, null);
    return { ok: true };
  });
  app.post('/api/staff/me/2fa/disable', async req => {
    const { s, u } = ownUser(req); const b = B(req);
    if (!u.totp_enabled_at) return { ok: true };
    if (!verifyPassword(String(b.password ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Das Passwort stimmt nicht.');
    if (verifyCode(decrypt(u.totp_secret), b.code, u.totp_last_step ?? -1) === null) fail(400, 'invalid_code', 'Der Code stimmt nicht.');
    run('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?', u.id);
    audit(s, 'Zwei-Faktor-Anmeldung ausgeschaltet', null, null);
    return { ok: true };
  });

  /* ===== Anmeldung mit Fingerabdruck (Passkeys, passkeys.ts) ===== */
  // Einrichten nur angemeldet, mit Passwort (und Code, falls Zwei-Faktor an) – ein Passkey ersetzt später Passwort + Code
  app.post('/api/staff/me/passkeys/options', async req => {
    const { u } = ownUser(req); const b = B(req);
    if (!verifyPassword(String(b.password ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Das Passwort stimmt nicht.');
    if (u.totp_enabled_at) {
      const step = verifyCode(decrypt(u.totp_secret), b.code, u.totp_last_step ?? -1);
      if (step === null) fail(400, b.code ? 'invalid_code' : 'code_required', b.code ? 'Der Code stimmt nicht.' : 'Bitte gib auch den Code aus deiner Authenticator-App ein.');
      run('UPDATE users SET totp_last_step = ? WHERE id = ?', step, u.id);
    }
    if (listPasskeys(u.id).length >= 10) fail(409, 'passkey_limit', 'Du hast schon 10 Geräte eingerichtet. Entferne zuerst ein altes.');
    return registrationOptions(req, u as any);
  });
  app.post('/api/staff/me/passkeys', async req => {
    const { s, u } = ownUser(req);
    const r = finishRegistration(req, u.id, B(req));
    audit(s, 'Fingerabdruck-Anmeldung eingerichtet', null, r.name);
    return { ok: true, passkeys: listPasskeys(u.id) };
  });
  app.get('/api/staff/me/passkeys', async req => listPasskeys(ownUser(req).u.id));
  app.delete('/api/staff/me/passkeys/:pid', async req => {
    const { s, u } = ownUser(req);
    const pk = one('SELECT name FROM staff_passkeys WHERE id = ? AND user_id = ?', P(req).pid, u.id) ?? fail(404, 'not_found', 'Dieses Gerät ist nicht (mehr) eingerichtet.');
    run('DELETE FROM staff_passkeys WHERE id = ?', P(req).pid);
    audit(s, 'Fingerabdruck-Anmeldung entfernt', null, pk!.name);
    return { ok: true, passkeys: listPasskeys(u.id) };
  });
  app.post('/api/staff/passkey/options', async req => {
    throttle('passkeyip:' + req.ip, 60, 15 * 60_000);
    return loginOptions(req);
  });
  app.post('/api/staff/passkey/login', async req => {
    if (hitsFor('passkeyfail:' + req.ip, 15 * 60_000) >= 10) fail(429, 'locked', 'Zu viele Fehlversuche. Bitte versuche es in 15 Minuten erneut.');
    let uid = '';
    try { uid = finishLogin(req, B(req)); } catch (e) { recordHit('passkeyfail:' + req.ip); throw e; }
    const u = one('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', uid);
    if (!u || u.role !== 'admin') fail(401, 'invalid_login', 'Dieser Zugang ist nicht (mehr) aktiv.');
    const role = staffRoleOf(uid) ?? fail(403, 'staff_inactive', 'Dein Mitarbeiterzugang ist deaktiviert.');
    clearHits('stafflogin:' + u!.email);
    const ses = createSession(uid, 'admin', 'Support-Konsole (Fingerabdruck)');
    audit({ userId: uid, role: role as StaffRole, label: `${u!.first_name} ${u!.last_name}` }, 'Anmeldung mit Fingerabdruck', null, null);
    loginNotice(u!, 'Fingerabdruck / Displaysperre', req);
    return { token: ses.token, staff: { ...staffOut(uid), permissions: permissionsOf(role as StaffRole) } };
  });
  app.post('/api/staff/logout', async req => { const s = requireStaff(req); if (s.userId) run('UPDATE sessions SET revoked = 1 WHERE id = ?', req.auth!.sid); return { ok: true }; });

  /* ===== Passwort vergessen (Konsole) – Link per E-Mail, nur für aktive Konsolen-Zugänge =====
     Die Zwei-Faktor-Anmeldung bleibt bestehen: Wer nur das Postfach hat, kommt ohne Code aus der Authenticator-App nicht hinein. */
  app.post('/api/staff/password/forgot', async req => {
    const email = str(B(req), 'email', { max: 160 }).toLowerCase();
    if (!isEmail(email)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse ein.');
    throttle('staffforgot-ip:' + req.ip, 10, 15 * 60_000);
    throttle('staffforgot:' + email, 3, 15 * 60_000);
    const u = one(`SELECT id, email, first_name, last_name, role FROM users WHERE email = ? AND deleted_at IS NULL`, email);
    const role = u && u.role === 'admin' ? staffRoleOf(u.id) : null;
    if (u && role) {
      audit({ userId: u.id, role, label: `${u.first_name} ${u.last_name}` }, 'Passwort-Link angefordert', null, null);
      // nicht abwarten: gleiche Antwortzeit, ob es den Zugang gibt oder nicht
      void sendSafe(u.email, 'staffPasswordReset', templates.staffPasswordReset(u.first_name, createToken('staff_password_reset', { userId: u.id })));
    }
    // gleiche Antwort, ob es den Zugang gibt oder nicht
    return { ok: true };
  });
  app.post('/api/staff/password/reset', async req => {
    const b = B(req);
    throttle('staffreset-ip:' + req.ip, 20, 15 * 60_000);
    // Passwort zuerst prüfen: ein zu schwaches Passwort soll den Link nicht verbrauchen
    const pw = str(b, 'password', { max: 200 }); strongPassword(pw);
    const t = consumeToken('staff_password_reset', b.token);
    const u = one('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', t.user_id);
    const role = u && u.role === 'admin' ? staffRoleOf(u.id) : null;
    if (!u || !role) fail(400, 'invalid_token', 'Dieser Konsolen-Zugang ist nicht (mehr) aktiv.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u!.id);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', u!.id);
    clearHits('stafflogin:' + u!.email);
    audit({ userId: u!.id, role: role as StaffRole, label: `${u!.first_name} ${u!.last_name}` }, 'Passwort über E-Mail zurückgesetzt', null, null);
    void sendSafe(u!.email, 'staffPasswordChanged', templates.staffPasswordChanged(u!.first_name));
    return { ok: true, twoFactor: !!u!.totp_enabled_at };
  });

  /* ===== Übersicht ===== */
  app.get('/api/staff/overview', async req => {
    const s = requireStaff(req, 'tickets.read'); const perms = permissionsOf(s.role);
    const n = (sql: string, ...p: any[]) => one(sql, ...p)!.n as number, checks = openChecks();
    return {
      tickets: {
        open: n('SELECT COUNT(*) n FROM cases WHERE step < 4'),
        new: n('SELECT COUNT(*) n FROM cases WHERE step = 0'),
        answered: n('SELECT COUNT(*) n FROM cases WHERE step = 3'),
        unassigned: n('SELECT COUNT(*) n FROM cases WHERE step < 4 AND assignee_id IS NULL'),
        urgent: n(`SELECT COUNT(*) n FROM cases WHERE step < 4 AND priority IN ('high','urgent')`),
        mine: s.userId ? n('SELECT COUNT(*) n FROM cases WHERE step < 4 AND assignee_id = ?', s.userId) : 0,
      },
      chats: { unanswered: supportThreads(s.userId).filter(t => t.waiting).length },
      drivers: { pending: checks.drivers, suspended: suspendedDrivers(), online: driversOnline() },
      identity: { pending: checks.identities },
      selfies: { pending: checks.selfies }, trade: { pending: checks.trade },
      companies: { pending: listCompanyIds('pending').length, total: listCompanyIds().length },
      orders: {
        open: n(`SELECT COUNT(*) n FROM orders WHERE status = 'open'`),
        active: n(`SELECT COUNT(*) n FROM orders WHERE status IN ('confirmed','at_pickup','in_transit','at_dropoff')`),
        deliveredToday: n(`SELECT COUNT(*) n FROM orders WHERE status = 'delivered' AND delivered_at > ?`, now() - 86400_000),
      },
      payouts: perms.includes('payouts.manage') ? { requested: n(`SELECT COUNT(*) n FROM payouts WHERE status = 'requested'`) } : null,
      market: { review: n(`SELECT COUNT(*) n FROM items WHERE status = 'review' AND deleted_at IS NULL`), reports: n(`SELECT COUNT(*) n FROM reports WHERE status = 'open' AND target_type = 'item'`),
        groups: groupTodo(), orderReports: n(`SELECT COUNT(DISTINCT target_id) n FROM reports WHERE status = 'open' AND target_type = 'order'`), userReports: n(`SELECT COUNT(DISTINCT target_id) n FROM reports WHERE status = 'open' AND target_type = 'user'`), disputes: n(`SELECT COUNT(*) n FROM purchases WHERE status = 'disputed'`), businesses: n(`SELECT COUNT(*) n FROM business_sellers WHERE status = 'pending'`), active: n(`SELECT COUNT(*) n FROM items WHERE status = 'active' AND deleted_at IS NULL AND expires_at > ?`, now()) },
      users: { customers: n(`SELECT COUNT(*) n FROM users WHERE role = 'customer' AND id NOT IN (SELECT user_id FROM shop_accounts) AND deleted_at IS NULL`), drivers: n(`SELECT COUNT(*) n FROM users WHERE role = 'driver' AND deleted_at IS NULL`) },
    };
  });

  /* ===== Tickets (Support-Fälle aus der App) ===== */
  const ticketRow = (c: any) => ({
    id: c.id, type: c.type, category: c.category ?? 'Allgemein', step: c.step, status: CASE_STEPS[c.step] ?? '–', priority: c.priority, createdAt: c.created_at, updatedAt: c.updated_at,
    user: { id: c.user_id, name: name(c.user_id), role: one('SELECT role FROM users WHERE id = ?', c.user_id)?.role },
    orderId: c.order_id, assignee: c.assignee_id ? { id: c.assignee_id, name: name(c.assignee_id) } : null,
    preview: String(c.description).slice(0, 140),
  });
  app.get('/api/staff/tickets', async req => {
    const s = requireStaff(req, 'tickets.read'); const q = Q(req);
    const where: string[] = [], p: any[] = [];
    if (q.status === 'open' || !q.status) where.push('step < 4'); else if (q.status === 'closed') where.push('step = 4');
    if (q.assignee === 'me') { where.push('assignee_id = ?'); p.push(s.userId); } else if (q.assignee === 'none') where.push('assignee_id IS NULL');
    if (q.priority && PRIORITIES.includes(q.priority)) { where.push('priority = ?'); p.push(q.priority); }
    if (q.q) { where.push('(id LIKE ? OR description LIKE ? OR type LIKE ?)'); const l = `%${String(q.q).slice(0, 60)}%`; p.push(l, l, l); }
    const sql = `SELECT * FROM cases ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, CASE step WHEN 3 THEN 0 WHEN 0 THEN 1 ELSE 2 END, updated_at DESC LIMIT 200`;
    return all(sql, ...p).map(ticketRow);
  });
  app.get('/api/staff/tickets/:cid', async req => {
    const s = requireStaff(req, 'tickets.read');
    const c = one('SELECT * FROM cases WHERE id = ?', P(req).cid) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    const u = one('SELECT id, role, email, first_name, last_name, phone, created_at FROM users WHERE id = ?', c!.user_id)!;
    const contact = permissionsOf(s.role).includes('contact.read');
    const o = c!.order_id ? one('SELECT * FROM orders WHERE id = ?', c!.order_id) : null;
    return {
      ...ticketRow(c), description: c!.description, question: c!.question, answer: c!.answer,
      user: { id: u.id, role: u.role, name: `${u.first_name} ${u.last_name}`, email: u.email, phone: contact ? phoneOf(u) : maskPhone(phoneOf(u)), since: u.created_at },
      order: o ? orderSummary(o) : null,
      photos: all('SELECT u.file FROM case_photos p JOIN uploads u ON u.id = p.upload_id WHERE p.case_id = ?', c!.id).map(r => `${config.publicUrl}/uploads/${r.file}`),
      history: all('SELECT text, created_at at FROM case_events WHERE case_id = ? ORDER BY id', c!.id),
      notes: all('SELECT id, author_id, body, created_at FROM case_notes WHERE case_id = ? ORDER BY id', c!.id).map(n => ({ id: n.id, author: name(n.author_id) ?? 'Admin-Schlüssel', body: n.body, at: n.created_at })),
      otherTickets: all('SELECT id, type, step FROM cases WHERE user_id = ? AND id != ? ORDER BY created_at DESC LIMIT 10', c!.user_id, c!.id).map(x => ({ id: x.id, type: x.type, status: CASE_STEPS[x.step] })),
    };
  });
  app.patch('/api/staff/tickets/:cid', async req => {
    const s = requireStaff(req, 'tickets.write'); const cid = P(req).cid; const b = B(req);
    one('SELECT 1 FROM cases WHERE id = ?', cid) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    if (b.priority !== undefined) {
      if (!PRIORITIES.includes(b.priority)) fail(400, 'validation', 'Unbekannte Priorität.');
      run('UPDATE cases SET priority = ?, updated_at = ? WHERE id = ?', b.priority, now(), cid); audit(s, 'Ticket-Priorität geändert', cid, b.priority);
    }
    if (b.assigneeId !== undefined) {
      const aid = b.assigneeId === 'me' ? s.userId : b.assigneeId || null;
      if (aid && !staffRoleOf(aid)) fail(400, 'validation', 'Dieser Mitarbeiter ist nicht aktiv.');
      run('UPDATE cases SET assignee_id = ?, updated_at = ? WHERE id = ?', aid, now(), cid); audit(s, 'Ticket zugewiesen', cid, aid ? name(aid) : 'niemand');
    }
    return { ok: true };
  });
  app.post('/api/staff/tickets/:cid/notes', async req => {
    const s = requireStaff(req, 'notes.write'); const cid = P(req).cid;
    one('SELECT 1 FROM cases WHERE id = ?', cid) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    run('INSERT INTO case_notes (case_id, author_id, body, created_at) VALUES (?,?,?,?)', cid, s.userId, str(B(req), 'body', { max: 2000 }), now());
    audit(s, 'Interne Notiz', cid, null);
    return { ok: true };
  });
  app.post('/api/staff/tickets/:cid/:action', async req => {
    const s = requireStaff(req, 'tickets.write'); const { cid, action } = P(req); const b = B(req);
    const c = one('SELECT * FROM cases WHERE id = ?', cid) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    if (c!.step === 4 && action !== 'reopen') fail(409, 'state', 'Der Fall ist bereits abgeschlossen.');
    const ev = (t: string) => run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', cid, t, now());
    const assignIfFree = () => { if (!c!.assignee_id && s.userId) run('UPDATE cases SET assignee_id = ? WHERE id = ?', s.userId, cid); };
    if (action === 'review') { run('UPDATE cases SET step = 1, updated_at = ? WHERE id = ?', now(), cid); assignIfFree(); ev('Prüfung gestartet'); }
    else if (action === 'question') {
      const q = str(b, 'question', { min: 5, max: 500 });
      run('UPDATE cases SET step = 2, question = ?, answer = NULL, updated_at = ? WHERE id = ?', q, now(), cid); assignIfFree(); ev('Rückfrage vom Support');
      notify(c!.user_id, { type: 'case_question', title: `Rückfrage zu Fall ${cid}`, body: q, link: { screen: 'case', params: { id: cid } }, important: true });
    } else if (action === 'close') {
      const msg = str(b, 'message', { optional: true, max: 300 }) || 'Danke für deine Geduld.';
      run('UPDATE cases SET step = 4, updated_at = ? WHERE id = ?', now(), cid); ev('Fall abgeschlossen');
      notify(c!.user_id, { type: 'case_closed', title: `Fall ${cid} abgeschlossen`, body: msg, link: { screen: 'case', params: { id: cid } }, important: true });
    } else if (action === 'reopen') {
      if (c!.step !== 4) fail(409, 'state', 'Der Fall ist noch offen.');
      run('UPDATE cases SET step = 1, updated_at = ? WHERE id = ?', now(), cid); ev('Fall wieder geöffnet');
    } else fail(400, 'action', 'Unbekannte Aktion.');
    audit(s, `Ticket: ${action}`, cid, b.question || b.message || null);
    return { ok: true };
  });

  /* ===== Support-Chat ===== */
  const HO_RANK = (t: { handover: { priority: string } | null }) => (!t.handover ? 0 : t.handover.priority === 'urgent' ? 3 : t.handover.priority === 'high' ? 2 : 1);
  function supportThreads(staffId: string | null) {
    const rows = all(`SELECT m.thread, MAX(m.created_at) at FROM messages m WHERE m.thread LIKE 'support:%' AND m.sender_id IS NOT NULL GROUP BY m.thread ORDER BY at DESC LIMIT 200`);
    return rows.map(r => {
      const uid = r.thread.slice(8);
      const last = one('SELECT body, sender_id, created_at FROM messages WHERE thread = ? AND system = 0 ORDER BY created_at DESC LIMIT 1', r.thread)!;
      const read = staffId ? one('SELECT last_read_at FROM thread_reads WHERE user_id = ? AND thread = ?', staffId, r.thread)?.last_read_at ?? 0 : 0;
      const u = one('SELECT role FROM users WHERE id = ?', uid);
      // Assistent hat schon geantwortet und nichts übergeben → wartet nicht auf das Team
      const byBot = !!last.sender_id && !openHandover(uid) && !!one('SELECT 1 FROM messages WHERE thread = ? AND system = 2 AND created_at >= ?', r.thread, last.created_at);
      return { userId: uid, name: name(uid), role: u?.role, last: { body: String(last.body).slice(0, 140), fromUser: !!last.sender_id, at: last.created_at }, waiting: !!last.sender_id && !byBot, unread: !!last.sender_id && !byBot && last.created_at > read, byBot, handover: openHandover(uid), businessShop: !!one(`SELECT 1 FROM shops s JOIN shop_subscriptions p ON p.shop_id = s.id WHERE s.owner_id = ? AND p.plan = 'business'`, uid) };
    }).sort((x, y) => HO_RANK(y) - HO_RANK(x) || Number(y.waiting && y.businessShop) - Number(x.waiting && x.businessShop)); // Übergaben vom Assistenten zuerst, dringende ganz oben
  }
  app.get('/api/staff/chats', async req => supportThreads(requireStaff(req, 'chats.read').userId));
  app.get('/api/staff/chats/:uid', async req => {
    const s = requireStaff(req, 'chats.read'); const thread = `support:${P(req).uid}`;
    one('SELECT 1 FROM users WHERE id = ?', P(req).uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    if (s.userId) run('INSERT OR REPLACE INTO thread_reads (user_id, thread, last_read_at) VALUES (?,?,?)', s.userId, thread, now());
    return { user: { id: P(req).uid, name: name(P(req).uid) }, handover: openHandover(P(req).uid), messages: all('SELECT id, sender_id, body, system, created_at FROM messages WHERE thread = ? ORDER BY created_at, rowid', thread).map(m => ({ id: m.id, body: m.body, fromUser: !!m.sender_id, system: !!m.system, bot: m.system === 2, at: m.created_at })) };
  });
  app.post('/api/staff/chats/:uid', async req => {
    const s = requireStaff(req, 'chats.write'); const uid = P(req).uid;
    const u = one(`SELECT role FROM users WHERE id = ? AND deleted_at IS NULL`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    if (u!.role === 'admin') fail(400, 'validation', 'Mitarbeiterkonten haben keinen Support-Chat.');
    const body = str(B(req), 'body', { max: 1000 });
    postMessage(`support:${uid}`, null, body);
    answerHandover(uid); // Mitarbeiter hat übernommen
    notify(uid, { type: 'message', title: 'BringMove Support', body: body.slice(0, 120), link: { screen: 'chat', params: { thread: `support:${uid}` } } });
    if (s.userId) run('INSERT OR REPLACE INTO thread_reads (user_id, thread, last_read_at) VALUES (?,?,?)', s.userId, `support:${uid}`, now());
    audit(s, 'Support-Nachricht gesendet', uid, null);
    return { ok: true };
  });

  /* ===== Nutzer ===== */
  app.get('/api/staff/users', async req => {
    requireStaff(req, 'users.read'); const q = String(Q(req).q ?? '').trim().slice(0, 60);
    const role = ['customer', 'driver', 'shop'].includes(Q(req).role) ? Q(req).role : null;
    const l = `%${q}%`;
    return all(`SELECT u.id, u.role, u.email, u.first_name, u.last_name, u.identity_status, u.phone_verified, u.created_at, u.deleted_at, u.blocked_at, d.verification, sa.user_id shop_account
      FROM users u LEFT JOIN drivers d ON d.user_id = u.id LEFT JOIN shop_accounts sa ON sa.user_id = u.id WHERE u.role != 'admin' ${role === 'shop' ? 'AND sa.user_id IS NOT NULL' : role ? 'AND u.role = ? AND sa.user_id IS NULL' : ''} AND (? = '' OR u.email LIKE ? OR u.first_name || ' ' || u.last_name LIKE ? OR u.id = ?)
      ORDER BY u.created_at DESC LIMIT 100`, ...(role && role !== 'shop' ? [role] : []), q, l, l, q)
      .map(u => ({ id: u.id, role: u.role, shopAccount: !!u.shop_account, name: `${u.first_name} ${u.last_name}`, email: u.email, identity: u.identity_status, phoneVerified: !!u.phone_verified, driverVerification: u.verification ?? null, createdAt: u.created_at, deleted: !!u.deleted_at, blocked: !!u.blocked_at }));
  });
  /* Kuriere auf einen Blick: online zuerst, dann zuletzt aktiv. Nur Stand und Kennzahlen – keine Position, kein Standort. */
  app.get('/api/staff/couriers', async req => {
    requireStaff(req, 'users.read'); const q = String(Q(req).q ?? '').trim().slice(0, 60), l = `%${q}%`, onlyOnline = Q(req).online === '1';
    const ACTIVE_RIDE = `('confirmed','at_pickup','in_transit','at_dropoff')`;
    return all(`SELECT u.id, u.email, u.first_name, u.last_name, u.blocked_at, u.created_at, d.online, d.verification, d.account_type, d.courier_status, d.modes, d.base_zip, d.radius_km,
        (SELECT MAX(s.last_seen_at) FROM sessions s WHERE s.user_id = u.id) last_seen,
        (SELECT name FROM companies c WHERE c.user_id = COALESCE(d.company_id, u.id)) company,
        (SELECT COUNT(*) FROM orders o WHERE (o.driver_id = u.id OR o.assigned_driver_id = u.id) AND o.status IN ${ACTIVE_RIDE}) rides_now,
        (SELECT COUNT(*) FROM orders o WHERE o.driver_id = u.id AND o.status = 'delivered') delivered,
        (SELECT AVG(r.stars) FROM ratings r JOIN orders o ON o.id = r.order_id WHERE o.driver_id = u.id AND r.from_role = 'customer') stars,
        (SELECT COUNT(*) FROM ratings r JOIN orders o ON o.id = r.order_id WHERE o.driver_id = u.id AND r.from_role = 'customer') ratings
      FROM users u JOIN drivers d ON d.user_id = u.id
      WHERE u.role = 'driver' AND u.deleted_at IS NULL ${onlyOnline ? 'AND d.online = 1' : ''} AND (? = '' OR u.email LIKE ? OR u.first_name || ' ' || u.last_name LIKE ? OR u.id = ?)
      ORDER BY d.online DESC, last_seen DESC, u.created_at DESC LIMIT 200`, q, l, l, q)
      .map(u => ({ id: u.id, name: `${u.first_name} ${u.last_name}`, email: u.email, online: !!u.online, blocked: !!u.blocked_at, verification: u.verification,
        accountType: u.account_type, company: u.company ?? null, courierStatus: u.courier_status ?? null, modes: driverModes(u).map(m => MODE_LABEL[m] ?? m),
        area: u.base_zip ? `${place(u.base_zip)?.name ?? u.base_zip} · ${u.radius_km} km` : null, lastSeen: u.last_seen ?? null, ridesNow: u.rides_now, delivered: u.delivered,
        rating: u.ratings ? Math.round(u.stars * 10) / 10 : null, ratingCount: u.ratings, createdAt: u.created_at }));
  });
  app.get('/api/staff/users/:uid', async req => {
    const s = requireStaff(req, 'users.read'); const uid = P(req).uid;
    const u = one(`SELECT * FROM users WHERE id = ? AND role != 'admin'`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    const d = one('SELECT * FROM drivers WHERE user_id = ?', uid);
    const contact = permissionsOf(s.role).includes('contact.read');
    audit(s, 'Nutzerprofil angesehen', uid, null);
    return {
      id: u!.id, role: u!.role, shopAccount: isShopAccount(uid), name: `${u!.first_name} ${u!.last_name}`, email: u!.email, emailVerified: !!u!.email_verified, phone: contact ? phoneOf(u!) : maskPhone(phoneOf(u!)), phoneVerified: !!u!.phone_verified,
      identity: u!.identity_status, birthDate: contact ? u!.birth_date : null, createdAt: u!.created_at, deleted: !!u!.deleted_at,
      blocked: u!.blocked_at ? { at: u!.blocked_at, reason: u!.blocked_reason } : null,
      identityRequest: identityRequestOut(uid),
      driver: d ? { privateLimit: privateLimitOut(uid), duplicates: duplicateHints(uid), verification: d.verification, rejectReason: d.reject_reason, checks: driverChecks(d), selfieStatus: d.selfie_status, online: !!d.online, vehicle: { type: d.vehicle_type, plate: d.vehicle_plate, area: d.vehicle_area }, modes: driverModes(d).map(m => MODE_LABEL[m]).join(', '),
        rating: one(`SELECT ROUND(AVG(r.stars),1) avg, COUNT(*) n FROM ratings r JOIN orders o ON o.id = r.order_id WHERE o.driver_id = ? AND r.from_role = 'customer'`, uid) } : null,
      confirmations: d ? confirmationsOf(uid) : [], years: d && permissionsOf(s.role).includes('payouts.manage') ? (refreshProvider(uid), yearTotals(uid)) : [], hints: d ? hintsOf(uid) : [],
      company: companyPublic(uid, contact),
      orders: all('SELECT * FROM orders WHERE customer_id = ? OR driver_id = ? ORDER BY created_at DESC LIMIT 30', uid, uid).map(orderSummary),
      tickets: all('SELECT id, type, step, created_at FROM cases WHERE user_id = ? ORDER BY created_at DESC', uid).map(c => ({ id: c.id, type: c.type, status: CASE_STEPS[c.step], at: c.created_at })),
    };
  });

  /** Firmendaten für die Konsole – ohne öffentliche Datei-Links, Kontaktdaten nur mit Berechtigung */
  function companyPublic(uid: string, contact: boolean) {
    const c = companyReviewData(uid);
    if (!c) return null;
    return { ...c.company, tradeLicenseUploaded: !!c.tradeLicense, contact: { name: `${c.contact.firstName} ${c.contact.lastName}`, email: c.contact.email, phone: contact ? c.contact.phone : maskPhone(c.contact.phone) } };
  }

  /* ===== Prüfunterlagen (nur ab Administration) ===== */
  app.get('/api/staff/users/:uid/documents', async req => {
    const s = requireStaff(req, 'documents.read'); const uid = P(req).uid;
    one(`SELECT 1 FROM users WHERE id = ? AND role != 'admin'`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    audit(s, 'Prüfunterlagen angesehen', uid, null);
    return all(`SELECT d.kind, d.created_at, u.id, u.mime FROM driver_documents d JOIN uploads u ON u.id = d.upload_id WHERE d.user_id = ? ORDER BY d.created_at DESC, d.id DESC`, uid)
      .map(r => ({ kind: r.kind, label: DOC_LABEL[r.kind] ?? r.kind, file: `/api/staff/files/${r.id}`, mime: r.mime, uploadedAt: r.created_at }));
  });
  app.get('/api/staff/files/:upid', async (req, reply) => {
    requireStaff(req, 'documents.read');
    const u = one('SELECT file, mime FROM uploads WHERE id = ?', P(req).upid) ?? fail(404, 'not_found', 'Datei nicht gefunden.');
    let data: Buffer;
    try { data = readFileSync(filePath(u!.file)); } catch { fail(404, 'not_found', 'Datei nicht gefunden.'); }
    reply.header('content-type', u!.mime || 'application/octet-stream').header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').header('content-disposition', 'inline');
    return reply.send(data!);
  });

  /* ===== Prüfungen: Fahrer & Identität ===== */
  app.get('/api/staff/verifications', async req => {
    requireStaff(req, 'drivers.read');
    const companies = new Set(listCompanyIds());
    return {
      private: privateLimitList(), // Gewerbe hinzufügen + private Kuriere an der Grenze (privatelimit.ts)
      selfies: all(`SELECT u.id, u.first_name, u.last_name, d.last_selfie_at,
          (SELECT MAX(x.created_at) FROM driver_documents x WHERE x.user_id = u.id AND x.kind = 'selfie') submitted_at
        FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.selfie_status = 'checking' AND u.deleted_at IS NULL ORDER BY submitted_at`)
        .map(r => ({ id: r.id, name: `${r.first_name} ${r.last_name}`, company: companies.has(r.id) ? companyReviewData(r.id)!.company.name : null, submittedAt: r.submitted_at, lastOkAt: r.last_selfie_at })),
      drivers: all(`SELECT u.id, u.first_name, u.last_name, u.email, u.identity_status, u.created_at, d.verification, d.vehicle_type, d.vehicle_plate, d.vehicle_area, d.modes, d.selfie_status, d.user_id, d.account_type, d.trade_status, d.insurance_confirmed_at
        FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.deleted_at IS NULL AND d.verification IN ('pending','suspended','rejected') ORDER BY u.created_at`)
        .map(r => ({ id: r.id, name: `${r.first_name} ${r.last_name}`, company: companies.has(r.id) ? companyReviewData(r.id)!.company.name : null, email: r.email, identity: r.identity_status, verification: r.verification, selfie: r.selfie_status, vehicle: { type: r.vehicle_type, plate: r.vehicle_plate, area: r.vehicle_area }, modes: driverModes(r).map(m => MODE_LABEL[m]).join(', '), trade: tradeOut(r), duplicates: duplicateHints(r.id), since: r.created_at })),
      identities: all(`SELECT id, role, first_name, last_name, email, created_at FROM users WHERE identity_status = 'pending' AND deleted_at IS NULL ORDER BY created_at`)
        .map(r => ({ id: r.id, role: r.role, name: `${r.first_name} ${r.last_name}`, email: r.email, since: r.created_at })),
    };
  });
  app.post('/api/staff/drivers/:uid/:action', async req => {
    const s = requireStaff(req, 'drivers.verify'); const { uid, action } = P(req); const b = B(req);
    one('SELECT 1 FROM drivers WHERE user_id = ?', uid) ?? fail(404, 'not_found', 'Kurier nicht gefunden.');
    let detail: string | null = null;
    if (action === 'verify') assertTradeReady(uid);
    if (action === 'verify') { run(`UPDATE drivers SET verification = 'verified', verified_at = ?, reject_reason = NULL, case_id = NULL WHERE user_id = ?`, now(), uid); notify(uid, { type: 'verified', title: 'Prüfung erfolgreich', body: 'Willkommen bei BringMove! Du kannst jetzt online gehen.', important: true }); }
    else if (action === 'reject') { detail = str(b, 'reason', { min: 5, max: 200 }); run(`UPDATE drivers SET verification = 'rejected', reject_reason = ?, online = 0 WHERE user_id = ?`, detail, uid); notify(uid, { type: 'rejected', title: 'Kurierprüfung nicht bestätigt', body: detail, important: true }); }
    else if (action === 'suspend') { detail = str(b, 'caseId', { optional: true, max: 20 }) || null; run(`UPDATE drivers SET verification = 'suspended', case_id = ?, online = 0 WHERE user_id = ?`, detail, uid); notify(uid, { type: 'suspended', title: 'Kurierkonto vorübergehend gesperrt', body: 'Wegen einer offenen Klärung kannst du aktuell keine Aufträge annehmen.', important: true }); }
    else if (action === 'selfie-ok') reviewSelfie(uid, true);
    else if (action === 'selfie-reject') { detail = str(b, 'reason', { min: 5, max: 200 }); reviewSelfie(uid, false, detail); }
    else if (action === 'trade-ok') decideTrade(uid, true);
    else if (action === 'trade-reject') { detail = str(b, 'reason', { min: 5, max: 200 }); decideTrade(uid, false, detail); }
    else if (action === 'selfie-due') { run(`UPDATE drivers SET selfie_status = 'due', online = 0 WHERE user_id = ?`, uid); notify(uid, { type: 'selfie_due', title: 'Live-Selfie fällig', body: 'Bitte bestätige vor dem nächsten Online-Gehen kurz, dass du es bist.', important: true }); }
    else fail(400, 'action', 'Unbekannte Aktion.');
    audit(s, `Fahrer: ${action}`, uid, detail);
    return { ok: true };
  });
  app.post('/api/staff/users/:uid/identity', async req => {
    const s = requireStaff(req, 'identity.verify'); const uid = P(req).uid; const approve = B(req).approve !== false;
    one(`SELECT 1 FROM users WHERE id = ? AND role != 'admin'`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    run('UPDATE users SET identity_status = ? WHERE id = ?', approve ? 'verified' : 'rejected', uid);
    if (approve) finishIdentity(uid);
    notify(uid, approve ? { type: 'identity_ok', title: 'Identität bestätigt', body: 'Deine Identität ist bestätigt.', important: true } : { type: 'identity_rejected', title: 'Identität nicht bestätigt', body: 'Bitte melde dich beim Support.', important: true });
    audit(s, approve ? 'Identität bestätigt' : 'Identität abgelehnt', uid, null);
    return { ok: true };
  });

  /** Ausweis nur bei Auffälligkeit anfordern (watch.ts) */
  app.post('/api/staff/users/:uid/identity-request', async req => {
    const s = requireStaff(req, 'identity.verify'); const uid = P(req).uid;
    one(`SELECT 1 FROM users WHERE id = ? AND role != 'admin' AND deleted_at IS NULL`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    audit(s, 'Ausweis angefordert', uid, requestIdentity(uid, B(req)));
    return { ok: true };
  });

  /* ===== Moderation: Bewertungen ===== */
  app.get('/api/staff/reviews', async req => {
    requireStaff(req, 'tickets.read'); const f = Q(req).filter;
    const where = f === 'hidden' ? 'r.comment_hidden = 1' : f === 'low' ? 'r.stars <= 2' : "r.comment IS NOT NULL AND r.comment != ''";
    return all(`SELECT r.order_id, r.from_role, r.stars, r.comment, r.comment_hidden, r.created_at, o.title, o.customer_id, o.driver_id FROM ratings r JOIN orders o ON o.id = r.order_id WHERE ${where} ORDER BY r.created_at DESC LIMIT 200`)
      .map(r => ({ orderId: r.order_id, fromRole: r.from_role, stars: r.stars, comment: r.comment, hidden: !!r.comment_hidden, at: r.created_at, orderTitle: r.title,
        author: r.from_role === 'customer' ? { id: r.customer_id, name: name(r.customer_id) } : { id: r.driver_id, name: name(r.driver_id) },
        about: r.from_role === 'customer' ? { id: r.driver_id, name: name(r.driver_id) } : { id: r.customer_id, name: name(r.customer_id) } }));
  });
  app.post('/api/staff/reviews/:oid/:role/:action', async req => {
    const s = requireStaff(req, 'reviews.moderate'); const { oid, role, action } = P(req);
    if (!['customer', 'driver'].includes(role) || !['hide', 'show'].includes(action)) fail(400, 'action', 'Unbekannte Aktion.');
    one('SELECT 1 FROM ratings WHERE order_id = ? AND from_role = ?', oid, role) ?? fail(404, 'not_found', 'Bewertung nicht gefunden.');
    const reason = action === 'hide' ? str(B(req), 'reason', { min: 5, max: 200 }) : null;
    run('UPDATE ratings SET comment_hidden = ? WHERE order_id = ? AND from_role = ?', action === 'hide' ? 1 : 0, oid, role);
    audit(s, action === 'hide' ? 'Bewertungstext ausgeblendet' : 'Bewertungstext wieder sichtbar', oid, reason);
    return { ok: true };
  });

  /* ===== Moderation: Konto sperren ===== */
  app.post('/api/staff/users/:uid/block', async req => {
    const s = requireStaff(req, 'users.block'); const uid = P(req).uid; const b = B(req);
    const u = one(`SELECT id, blocked_at FROM users WHERE id = ? AND role != 'admin' AND deleted_at IS NULL`, uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    if (b.blocked === false) {
      run('UPDATE users SET blocked_at = NULL, blocked_reason = NULL WHERE id = ?', uid);
      audit(s, 'Konto entsperrt', uid, null);
      return { ok: true };
    }
    if (u!.blocked_at) fail(409, 'state', 'Das Konto ist bereits gesperrt.');
    const reason = str(b, 'reason', { min: 5, max: 300 });
    if (one(`SELECT 1 FROM orders WHERE (customer_id = ? OR driver_id = ?) AND status IN ('confirmed','at_pickup','in_transit','at_dropoff')`, uid, uid))
      fail(409, 'active_ride', 'Das Konto hat eine laufende Fahrt. Bitte zuerst die Fahrt klären (Ticket), dann sperren.');
    tx(() => {
      run('UPDATE users SET blocked_at = ?, blocked_reason = ? WHERE id = ?', now(), reason, uid);
      endSharingOf(uid, 'finished');
      run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', uid);
      run('UPDATE drivers SET online = 0 WHERE user_id = ?', uid);
      run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE driver_id = ? AND status = 'pending'`, now(), uid);
    });
    audit(s, 'Konto gesperrt', uid, reason);
    return { ok: true };
  });

  /* ===== Statistik ===== */
  app.get('/api/staff/stats', async req => {
    requireStaff(req, 'stats.read');
    const days = Math.min(90, Math.max(7, Number(Q(req).days) || 30));
    const since = now() - days * 86400_000;
    const n = (sql: string, ...p: any[]) => one(sql, ...p)!.n as number;
    const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);
    const series: Record<string, { date: string; created: number; delivered: number; cancelled: number; revenue: number; fee: number }> = {};
    for (let i = days - 1; i >= 0; i--) { const d = dayKey(now() - i * 86400_000); series[d] = { date: d, created: 0, delivered: 0, cancelled: 0, revenue: 0, fee: 0 }; }
    for (const o of all('SELECT created_at FROM orders WHERE created_at >= ?', since)) { const x = series[dayKey(o.created_at)]; if (x) x.created++; }
    // Umsatz und Provision nach Erstattungen (refunds.ts): Fahrerpreis abzüglich erstatteter Preisanteile, Provision netto
    for (const o of all(`SELECT id, delivered_at, price_cents, fee_cents, service_cents, driver_earning_cents FROM orders WHERE status = 'delivered' AND delivered_at >= ?`, since)) { const x = series[dayKey(o.delivered_at)]; if (x) { const m = orderMoney(o); x.delivered++; x.revenue += ((o.price_cents ?? 0) - m.pricePartCents) / 100; x.fee += m.feeNetCents / 100; } }
    for (const o of all(`SELECT cancelled_at FROM orders WHERE status = 'cancelled' AND cancelled_at >= ?`, since)) { const x = series[dayKey(o.cancelled_at)]; if (x) x.cancelled++; }
    const list = Object.values(series);
    const sum = (k: 'created' | 'delivered' | 'cancelled' | 'revenue' | 'fee') => Math.round(list.reduce((a, x) => a + x[k], 0) * 100) / 100;
    const delivered = sum('delivered'), cancelled = sum('cancelled');
    const rating = one(`SELECT ROUND(AVG(stars), 2) avg, COUNT(*) n FROM ratings WHERE from_role = 'customer' AND created_at >= ?`, since)!;
    const offers = one(`SELECT COUNT(*) n, COUNT(DISTINCT order_id) o FROM offers WHERE created_at >= ?`, since)!;
    return {
      days, series: list, cancelReasons: cancelReasonStats(since),
      totals: {
        created: sum('created'), delivered, cancelled, revenue: sum('revenue'), fee: sum('fee'),
        avgPrice: delivered ? Math.round(sum('revenue') / delivered * 100) / 100 : null,
        cancelRate: delivered + cancelled ? Math.round(cancelled / (delivered + cancelled) * 1000) / 10 : null,
        expired: n(`SELECT COUNT(*) n FROM orders WHERE status = 'expired' AND created_at >= ?`, since),
        offersPerOrder: offers.o ? Math.round(offers.n / offers.o * 10) / 10 : null,
        avgRating: rating.avg, ratings: rating.n,
        newCustomers: n(`SELECT COUNT(*) n FROM users WHERE role = 'customer' AND id NOT IN (SELECT user_id FROM shop_accounts) AND created_at >= ?`, since),
        newDrivers: n(`SELECT COUNT(*) n FROM users WHERE role = 'driver' AND created_at >= ?`, since),
        activeDrivers: n(`SELECT COUNT(DISTINCT driver_id) n FROM orders WHERE status = 'delivered' AND delivered_at >= ?`, since),
        tickets: n('SELECT COUNT(*) n FROM cases WHERE created_at >= ?', since),
        refunds: refundStats(since),
        claimsOpen: n(`SELECT COUNT(*) n FROM driver_claims WHERE status IN ('review','disputed','confirmed')`),
      },
    };
  });

  /* ===== Aufträge ===== */
  function orderSummary(o: any) {
    return { id: o.id, test: !!testOut(o), title: o.title, category: o.category, status: o.status, statusLabel: ORDER_STATUS[o.status] ?? o.status, priceCents: o.price_cents, serviceCents: o.service_cents ?? null, valueCents: o.value_cents,
      date: o.win_date, slot: o.win_slot, from: o.pickup_district, to: o.drop_district, customer: { id: o.customer_id, name: name(o.customer_id) }, driver: o.driver_id ? { id: o.driver_id, name: name(o.driver_id) } : null,
      createdAt: o.created_at, deliveredAt: o.delivered_at, cancelledBy: o.cancelled_by,
      // Nur ob ein Code gesperrt ist – die Codes selbst sieht die Konsole nie
      codeLock: { pickup: o.pickup_attempts >= MAX_CODE_ATTEMPTS, delivery: o.delivery_attempts >= MAX_CODE_ATTEMPTS } };
  }
  app.get('/api/staff/orders', async req => {
    requireStaff(req, 'orders.read'); const st = Q(req).status;
    const active = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
    const rows = st === 'active' ? all(`SELECT * FROM orders WHERE status IN (${active.map(() => '?').join(',')}) ORDER BY win_date, created_at DESC LIMIT 200`, ...active)
      : st && ORDER_STATUS[st] ? all('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 200', st)
      : all('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
    return rows.map(orderSummary);
  });
  /* Testauftrag markieren (testorders.ts): Kuriere ohne Testkonto sehen ihn danach nicht mehr und werden nicht benachrichtigt */
  app.post('/api/staff/orders/:oid/test', async req => {
    const s = requireStaff(req, 'orders.manage'); const o = one('SELECT id, customer_id FROM orders WHERE id = ?', P(req).oid) ?? fail(404, 'not_found', 'Auftrag nicht gefunden.');
    const on = (req.body as any)?.test === true;
    setTestFlag(o!.id, on, s.label);
    audit(s, on ? 'Als Testauftrag markiert' : 'Testauftrag-Markierung entfernt', o!.id, null);
    return { test: testOut(o!) };
  });
  app.get('/api/staff/orders/:oid', async req => {
    requireStaff(req, 'orders.read'); const o = one('SELECT * FROM orders WHERE id = ?', P(req).oid) ?? fail(404, 'not_found', 'Auftrag nicht gefunden.');
    return { ...orderSummary(o), notes: o!.notes, test: testOut(o!),
      // Mehrere Gegenstände: Liste mit Abhak-Stand (items.ts)
      items: itemsOut(o!),
      vehicleNeed: needOut(o!),
      express: expressOut(o!.id),
      recipient: recipientOut(o!.id),
      details: detailsOut(o!.id, { full: true }),
      cancelReasons: cancelReasonsOf(o!.id),
      carryAgreed: carryAgreed(o!),
      events: all('SELECT text, created_at at FROM order_events WHERE order_id = ? ORDER BY id', o!.id),
      offers: all('SELECT driver_id, price_cents, status, created_at FROM offers WHERE order_id = ? ORDER BY created_at', o!.id).map(f => ({ driver: name(f.driver_id), priceCents: f.price_cents, status: f.status, at: f.created_at })),
      tickets: all('SELECT id, type, step FROM cases WHERE order_id = ?', o!.id).map(c => ({ id: c.id, type: c.type, status: CASE_STEPS[c.step] })) };
  });

  /* Code-Sperre aufheben (3 Fehlversuche bei Abhol- oder Übergabe-Code). Recht orders.manage, nur persönliche Mitarbeiterkonten.
   * Jeder Versuch – erfolgreich oder abgelehnt – steht im Audit-Protokoll (Mitarbeiter, Zeit, Auftrag, Aktion, Ergebnis), nie der Code. */
  app.post('/api/staff/orders/:oid/unlock-code', async req => {
    const s = requireStaff(req); // Anmeldung; das Recht prüfen wir hier selbst, damit auch Ablehnungen protokolliert werden
    const oid = P(req).oid, b = B(req);
    const field = b.field === 'pickup' || b.field === 'delivery' ? b.field as 'pickup' | 'delivery' : null;
    const renew = b.newCode === true;
    const what = `Code: ${field === 'pickup' ? 'Abholcode' : field === 'delivery' ? 'Übergabe-Code' : 'ungültig'}; Art: ${renew ? 'neuer Code' : 'Fehlversuche zurückgesetzt'}`;
    const reject = (status: number, code: string, message: string): never => { audit(s, 'order.code_unlock', oid, `${what}; Ergebnis: abgelehnt (${code})`); return fail(status, code, message); };
    if (!s.userId) reject(403, 'personal_account_required', 'Das geht nur mit einem persönlichen Mitarbeiterkonto, nicht mit dem Admin-Schlüssel.');
    if (!permissionsOf(s.role).includes('orders.manage')) reject(403, 'forbidden', 'Dafür fehlt deiner Rolle die Berechtigung.');
    if (!field) reject(400, 'validation', 'Bitte gib an, welcher Code entsperrt werden soll (Abholung oder Übergabe).');
    if (b.newCode !== undefined && typeof b.newCode !== 'boolean') reject(400, 'validation', 'Bitte gib an, ob ein neuer Code erzeugt werden soll.');
    let o: any;
    // Erfolgs-Audit in derselben Transaktion wie die Entsperrung (scheitert es, bleibt die Sperre bestehen)
    try { o = unlockCode(oid, field!, renew, () => audit(s, 'order.code_unlock', oid, `${what}; Ergebnis: erfolgreich`)); }
    catch (e) { if (e instanceof HttpError) reject(e.status, e.code, e.message); throw e; }
    return { ok: true, field, newCode: renew, order: orderSummary(o) };
  });

  /* ===== Kundenzahlungen (payments.ts) ===== */
  app.get('/api/staff/payments', async req => { requireStaff(req, 'payouts.manage'); return listPayments(Q(req).status || undefined); });
  // Erstattung (voll oder teilweise) über refunds.ts: Verantwortung standardmäßig „ungeklärt“, Fahrerverdienst bleibt dann unverändert
  app.post('/api/staff/payments/:oid/refund', async req => {
    const s = requireStaff(req, 'payouts.manage');
    const r = refundTransport(s, P(req).oid, B(req));
    return { ok: true, refund: r };
  });

  /** Jahressummen je Anbieter (PStTG) – nur Übersicht, keine automatische Meldung */
  app.get('/api/staff/provider-years', async req => {
    const s = requireStaff(req, 'payouts.manage'), year = Number(Q(req).year) || Number(berlinDate().slice(0, 4));
    audit(s, 'Jahressummen je Anbieter angesehen', String(year), null);
    return yearReport(year);
  });

  /* ===== Audit-Protokoll ===== */
  app.get('/api/staff/audit', async req => {
    requireStaff(req, 'audit.read');
    return all('SELECT id, actor_label, action, target, detail, created_at FROM audit_log ORDER BY id DESC LIMIT 300').map(r => ({ id: r.id, actor: r.actor_label, action: r.action, target: r.target, detail: r.detail, at: r.created_at }));
  });

  /* ===== Team (nur Inhaber) ===== */
  app.get('/api/staff/team', async req => {
    requireStaff(req, 'tickets.read');
    return all(`SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL ORDER BY created_at`).map(r => ({ ...staffOut(r.id), openTickets: one('SELECT COUNT(*) n FROM cases WHERE assignee_id = ? AND step < 4', r.id)!.n }));
  });
  app.post('/api/staff/team', async req => {
    const s = requireStaff(req, 'staff.manage'); const b = B(req);
    const role = b.role as StaffRole;
    if (role === 'owner' && s.role !== 'owner') fail(403, 'forbidden', 'Nur Inhaber können Inhaber anlegen.');
    const uid = createStaff({ email: str(b, 'email', { max: 120 }), password: str(b, 'password', { max: 200 }), firstName: str(b, 'firstName', { max: 60 }), lastName: str(b, 'lastName', { max: 60 }), role });
    audit(s, 'Mitarbeiter angelegt', uid, `${b.email} (${ROLE_LABEL[role]})`);
    return staffOut(uid);
  });
  app.patch('/api/staff/team/:uid', async req => {
    const s = requireStaff(req, 'staff.manage'); const uid = P(req).uid; const b = B(req);
    one(`SELECT 1 FROM users WHERE id = ? AND role = 'admin'`, uid) ?? fail(404, 'not_found', 'Mitarbeiter nicht gefunden.');
    if (uid === s.userId) fail(400, 'validation', 'Deine eigene Rolle kann nur ein anderer Inhaber ändern.');
    const cur = one('SELECT * FROM staff WHERE user_id = ?', uid);
    const role: StaffRole = b.role ?? cur?.staff_role ?? 'admin';
    if (!STAFF_ROLES.includes(role)) fail(400, 'validation', 'Unbekannte Rolle.');
    const active = b.active === undefined ? (cur ? !!cur.active : true) : !!b.active;
    const owners = one(`SELECT COUNT(*) n FROM staff WHERE staff_role = 'owner' AND active = 1 AND user_id != ?`, uid)!.n;
    if (cur?.staff_role === 'owner' && cur.active && (role !== 'owner' || !active) && owners === 0) fail(409, 'last_owner', 'Es muss mindestens ein aktiver Inhaber bleiben.');
    tx(() => {
      run('INSERT OR REPLACE INTO staff (user_id, staff_role, active, created_at) VALUES (?,?,?,?)', uid, role, active ? 1 : 0, cur?.created_at ?? now());
      if (!active) { run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', uid); run('UPDATE cases SET assignee_id = NULL WHERE assignee_id = ? AND step < 4', uid); }
    });
    audit(s, active ? 'Mitarbeiterrolle geändert' : 'Mitarbeiterzugang entzogen', uid, ROLE_LABEL[role]);
    return staffOut(uid);
  });
  /** Handy verloren: Inhaber setzt die Zwei-Faktor-Anmeldung eines anderen Zugangs zurück (beendet dessen Sitzungen) */
  app.post('/api/staff/team/:uid/2fa-reset', async req => {
    const s = requireStaff(req, 'staff.manage'); const uid = P(req).uid;
    one(`SELECT 1 FROM users WHERE id = ? AND role = 'admin'`, uid) ?? fail(404, 'not_found', 'Mitarbeiter nicht gefunden.');
    if (uid === s.userId) fail(400, 'validation', 'Deine eigene Zwei-Faktor-Anmeldung schaltest du unter „Mein Zugang“ ab.');
    run('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?', uid);
    run('DELETE FROM staff_passkeys WHERE user_id = ?', uid); // Handy verloren: auch die Fingerabdruck-Zugänge
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', uid);
    audit(s, 'Zwei-Faktor-Anmeldung zurückgesetzt', uid, 'inkl. Fingerabdruck-Zugänge');
    return staffOut(uid);
  });
}
