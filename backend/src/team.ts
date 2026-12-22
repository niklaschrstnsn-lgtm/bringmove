/* Mehrere Fahrer pro Transportunternehmen
 *
 * - Vertragspartner bleibt das Unternehmen (orders.driver_id = Firmenkonto): Angebote, Verdienst, Auszahlung, Bewertungen.
 * - Das Unternehmen lädt Fahrer per Einladungscode ein (Tabelle company_invites). Eingeladene registrieren sich als Fahrer,
 *   lösen den Code ein (POST /api/company/join) und durchlaufen die normale Fahrerprüfung.
 *   Danach: drivers.account_type = 'employee', drivers.company_id = Firmenkonto.
 * - Bestätigte Fahrten weist das Unternehmen einem Fahrer zu (orders.assigned_driver_id). Ohne Zuweisung fährt das Firmenkonto selbst.
 * - Der zugewiesene Fahrer erledigt Abholung, Übergabe, Chat und Standort; Kunden sehen, wer kommt.
 * - Pro Zeitfenster kann das Unternehmen so viele Fahrten annehmen, wie es einsatzbereite Fahrer hat (teamCapacity).
 */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, tx, type Row } from './db.ts';
import { fail, str, shortName } from './domain.ts';
import { requireAuth } from './auth.ts';
import { notify } from './messaging.ts';

const RIDE = `('confirmed','at_pickup','in_transit','at_dropoff')`;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Wer fährt diesen Auftrag tatsächlich? */
export const rideDriverId = (o: Row): string | null => o.assigned_driver_id ?? o.driver_id ?? null;
/** Darf uid die Fahrt ausführen bzw. sehen (Firmenkonto oder zugewiesener Fahrer)? */
export const canDrive = (o: Row, uid: string) => !!uid && (o.driver_id === uid || o.assigned_driver_id === uid);

export const employerOf = (uid: string): string | null => (one(`SELECT company_id FROM drivers WHERE user_id = ? AND account_type = 'employee'`, uid)?.company_id as string | undefined) ?? null;
export const isEmployee = (uid: string) => !!employerOf(uid);

/** Einsatzbereite Teamfahrer (geprüft, Selfie ok, Konto aktiv) */
function activeMembers(companyId: string) {
  return all(`SELECT d.user_id FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.company_id = ? AND d.account_type = 'employee'
    AND d.verification = 'verified' AND d.selfie_status = 'ok' AND u.deleted_at IS NULL AND u.blocked_at IS NULL`, companyId).map(r => r.user_id as string);
}
/** Wie viele Fahrten gleichzeitig (selbes Zeitfenster)? Einzelfahrer 1, Unternehmen 1 + einsatzbereite Teamfahrer */
export function teamCapacity(uid: string) {
  const d = one('SELECT account_type FROM drivers WHERE user_id = ?', uid);
  return d?.account_type === 'company' ? 1 + activeMembers(uid).length : 1;
}
/** Ist ein bestimmter Fahrer (Firmenkonto selbst oder Teamfahrer) in diesem Zeitfenster schon eingeteilt? */
function personBusy(companyId: string, person: string, date: string, slot: string, exceptOrder: string) {
  const where = person === companyId ? `driver_id = ? AND assigned_driver_id IS NULL` : `assigned_driver_id = ?`;
  return !!one(`SELECT 1 FROM orders WHERE ${where} AND status IN ${RIDE} AND win_date = ? AND win_slot = ? AND id != ?`, person, date, slot, exceptOrder);
}

function code() { let c = ''; for (let i = 0; i < 8; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; }
const nameOf = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : '–'; };
const fullName = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? `${u.first_name} ${u.last_name}` : '–'; };
const companyNameOf = (cid: string) => (one('SELECT name FROM companies WHERE user_id = ?', cid)?.name as string | undefined) ?? 'dein Unternehmen';

function requireCompany(uid: string) {
  const d = one('SELECT account_type, verification FROM drivers WHERE user_id = ?', uid);
  if (d?.account_type !== 'company') fail(403, 'not_company', 'Nur für Transportunternehmen.');
  return d!;
}

/** Team-Übersicht für das Firmenkonto */
export function teamOut(companyId: string) {
  requireCompany(companyId);
  const members = all(`SELECT d.user_id, d.verification, d.selfie_status, d.vehicle_plate, u.first_name, u.last_name, u.phone, u.created_at
    FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.company_id = ? AND d.account_type = 'employee' AND u.deleted_at IS NULL ORDER BY u.first_name`, companyId)
    .map(m => ({
      id: m.user_id, name: `${m.first_name} ${m.last_name}`, plate: m.vehicle_plate,
      status: m.verification === 'verified' ? (m.selfie_status === 'ok' ? 'ready' : 'selfie') : m.verification === 'incomplete' ? 'documents' : m.verification,
      ridesDone: one(`SELECT COUNT(*) n FROM orders WHERE assigned_driver_id = ? AND status = 'delivered'`, m.user_id)!.n,
      ridesPlanned: one(`SELECT COUNT(*) n FROM orders WHERE assigned_driver_id = ? AND status IN ${RIDE}`, m.user_id)!.n,
    }));
  const invites = all('SELECT code, name, created_at FROM company_invites WHERE company_id = ? AND used_at IS NULL AND revoked_at IS NULL ORDER BY created_at DESC', companyId)
    .map(i => ({ code: i.code, name: i.name, createdAt: i.created_at }));
  const rides = all(`SELECT id, title, status, win_date, win_slot, pickup_district, drop_district, assigned_driver_id FROM orders WHERE driver_id = ? AND status IN ${RIDE} ORDER BY win_date, win_slot`, companyId)
    .map(o => ({ id: o.id, title: o.title, status: o.status, date: o.win_date, slot: o.win_slot, from: o.pickup_district, to: o.drop_district,
      assignedTo: o.assigned_driver_id ? { id: o.assigned_driver_id, name: fullName(o.assigned_driver_id) } : null }));
  return { company: companyNameOf(companyId), capacity: teamCapacity(companyId), members, invites, rides, self: { id: companyId, name: fullName(companyId) } };
}

export function createInvite(companyId: string, b: Record<string, any>) {
  requireCompany(companyId);
  const name = str(b, 'name', { min: 2, max: 80 });
  if ((one('SELECT COUNT(*) n FROM company_invites WHERE company_id = ? AND used_at IS NULL AND revoked_at IS NULL', companyId)!.n as number) >= 20)
    fail(429, 'too_many_invites', 'Du hast schon 20 offene Einladungen. Zieh alte zurück, bevor du neue erstellst.');
  let c = code(); while (one('SELECT 1 FROM company_invites WHERE code = ?', c)) c = code();
  run('INSERT INTO company_invites (id, company_id, code, name, created_at) VALUES (?,?,?,?,?)', id('inv'), companyId, c, name, now());
  return { code: c, name, company: companyNameOf(companyId) };
}
export function revokeInvite(companyId: string, c: string) {
  requireCompany(companyId);
  run('UPDATE company_invites SET revoked_at = ? WHERE company_id = ? AND code = ? AND used_at IS NULL', now(), companyId, c);
  return { ok: true };
}

/** Fahrerkonto tritt mit Einladungscode einem Unternehmen bei */
export function joinCompany(uid: string, b: Record<string, any>) {
  const c = str(b, 'code', { min: 6, max: 12 }).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const inv = one('SELECT * FROM company_invites WHERE code = ? AND used_at IS NULL AND revoked_at IS NULL', c) ?? fail(404, 'invite_invalid', 'Dieser Einladungscode ist ungültig oder wurde schon benutzt.');
  const d = one('SELECT account_type, company_id FROM drivers WHERE user_id = ?', uid) ?? fail(403, 'forbidden', 'Nur Fahrerkonten können einem Unternehmen beitreten.');
  if (d!.account_type === 'company') fail(409, 'is_company', 'Ein Unternehmenskonto kann keinem anderen Unternehmen beitreten.');
  if (d!.account_type === 'employee') fail(409, 'already_member', 'Du fährst schon für ein Unternehmen.');
  if (one(`SELECT 1 FROM orders WHERE driver_id = ? AND status IN ${RIDE}`, uid)) fail(409, 'active_ride', 'Schließe zuerst deine laufenden Lieferfahrten ab.');
  tx(() => {
    run(`UPDATE drivers SET account_type = 'employee', company_id = ?, online = 0 WHERE user_id = ?`, inv!.company_id, uid);
    run('UPDATE company_invites SET used_by = ?, used_at = ? WHERE id = ?', uid, now(), inv!.id);
    // Eigene Angebote ruhen: Angebote gibt ab jetzt das Unternehmen ab
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE driver_id = ? AND status = 'pending'`, now(), uid);
    run('UPDATE listings SET active = 0 WHERE driver_id = ?', uid);
  });
  notify(inv!.company_id, { type: 'team_joined', title: 'Neuer Kurier im Team', body: `${fullName(uid)} hat deine Einladung angenommen. Nach der Prüfung kannst du Lieferfahrten zuweisen.`, link: { screen: 'driver/team' } });
  return { company: companyNameOf(inv!.company_id) };
}

/** Fahrer aus dem Team entfernen: geplante Fahrten gehen an das Firmenkonto zurück */
export function removeMember(companyId: string, member: string) {
  requireCompany(companyId);
  const d = one(`SELECT 1 FROM drivers WHERE user_id = ? AND company_id = ? AND account_type = 'employee'`, member, companyId) ?? fail(404, 'not_found', 'Kurier nicht im Team.');
  void d;
  if (one(`SELECT 1 FROM orders WHERE assigned_driver_id = ? AND status IN ('at_pickup','in_transit','at_dropoff')`, member)) fail(409, 'active_ride', 'Dieser Kurier ist gerade unterwegs. Entferne ihn nach der Lieferfahrt.');
  const planned = all(`SELECT id, title FROM orders WHERE assigned_driver_id = ? AND status = 'confirmed'`, member);
  tx(() => {
    run(`UPDATE orders SET assigned_driver_id = NULL WHERE assigned_driver_id = ? AND status = 'confirmed'`, member);
    run(`UPDATE drivers SET account_type = 'individual', company_id = NULL, online = 0 WHERE user_id = ?`, member);
  });
  notify(member, { type: 'team_removed', title: 'Nicht mehr im Team', body: `${companyNameOf(companyId)} hat dich aus dem Team genommen. Du kannst als selbstständiger Kurier weitermachen.`, important: true });
  return { ok: true, unassigned: planned.map(p => p.title) };
}

/** Bestätigte Fahrt einem Teamfahrer zuweisen (oder mit null/eigener ID: selbst fahren) */
export function assignRide(companyId: string, orderId: string, b: Record<string, any>) {
  requireCompany(companyId);
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || o.driver_id !== companyId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o!.status !== 'confirmed') fail(409, 'state', 'Zuweisen geht nur, solange die Lieferfahrt noch nicht begonnen hat.');
  const target = b.driverId && b.driverId !== companyId ? String(b.driverId) : null;
  if (target && !activeMembers(companyId).includes(target)) fail(400, 'member_not_ready', 'Dieser Kurier ist (noch) nicht einsatzbereit.');
  if (personBusy(companyId, target ?? companyId, o!.win_date, o!.win_slot, orderId)) fail(409, 'member_busy', 'Dieser Kurier hat zu diesem Zeitfenster schon eine Lieferfahrt.');
  const before = o!.assigned_driver_id as string | null;
  if (before === target) return { ok: true };
  run('UPDATE orders SET assigned_driver_id = ? WHERE id = ?', target, orderId);
  run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, target ? `Kurier eingeteilt: ${nameOf(target)}` : `Kurier eingeteilt: ${nameOf(companyId)}`, now());
  const when = `${o!.win_date.split('-').reverse().join('.')}, ${o!.win_slot} Uhr`;
  if (target) notify(target, { orderId, type: 'ride_assigned', title: 'Neue Lieferfahrt für dich', body: `${o!.title} · ${o!.pickup_district} → ${o!.drop_district} · ${when}`, link: { screen: 'driver/ride' }, important: true });
  if (before) notify(before, { orderId, type: 'ride_unassigned', title: 'Lieferfahrt abgegeben', body: `${o!.title} (${when}) fährt jetzt jemand anderes aus deinem Team.` });
  notify(o!.customer_id, { orderId, type: 'driver_assigned', title: 'Dein Kurier steht fest', body: `${nameOf(target ?? companyId)} von ${companyNameOf(companyId)} holt „${o!.title}“ ab.`, link: { screen: 'customer/order', params: { id: orderId } } });
  return { ok: true };
}

export function registerTeamRoutes(app: FastifyInstance) {
  app.get('/api/company/team', async req => teamOut(requireAuth(req, 'driver').userId));
  app.post('/api/company/team/invites', async req => createInvite(requireAuth(req, 'driver').userId, (req.body ?? {}) as any));
  app.delete('/api/company/team/invites/:code', async req => revokeInvite(requireAuth(req, 'driver').userId, (req.params as any).code));
  app.delete('/api/company/team/members/:uid', async req => removeMember(requireAuth(req, 'driver').userId, (req.params as any).uid));
  app.post('/api/company/join', async req => joinCompany(requireAuth(req, 'driver').userId, (req.body ?? {}) as any));
  app.post('/api/orders/:oid/assign', async req => assignRide(requireAuth(req, 'driver').userId, (req.params as any).oid, (req.body ?? {}) as any));
}
