/* Melden & Moderation (DSA-Meldeweg, Eigentümer 21.12.2026): Nutzer und Aufträge melden, Warteschlange für das Team.
 * Alle Meldungen stehen in `reports`: status (open/dismissed/actioned), reporter_id, target_type (user/order/item), target_id, reason,
 * details (= Beschreibung), triage (red/yellow/green), created_at. Konten sperrt das Team im Nutzerprofil der Konsole, Aufträge hier (blockOrder).
 * Inserate melden: market.ts. Chat melden: app.ts (/api/threads/:thread/report). */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now } from './db.ts';
import { fail, str } from './domain.ts';
import { requireAuth, type Auth } from './auth.ts';
import { throttle } from './ratelimit.ts';
import { notify } from './messaging.ts';
import { REPORT_REASONS } from './market.ts';
import { getOrder, orderView, blockOrder } from './orders.ts';
import { requireStaff, audit } from './staff.ts';

/** Gründe für Nutzer und Aufträge (App: components/Legal.tsx). Ältere Gründe aus dem Marktplatz bleiben gültig. */
export const PLATFORM_REASONS: Record<string, string> = {
  no_trade: 'Verdacht auf gewerbliche Nutzung ohne Gewerbe', fraud: 'Missbrauch / Betrug', illegal: 'Unzulässiger Inhalt',
  rules: 'Verstoß gegen Plattformregeln', other: 'Sonstiges',
};
export const reportLabel = (r: string) => PLATFORM_REASONS[r] ?? REPORT_REASONS[r] ?? r;
/** Dringlichkeit (Ampel): Vorschlag nach Grund, das Team kann sie ändern (reports.triage). Rot = zuerst prüfen. Nur Reihenfolge für das
 *  Team – der Gemeldete wird dadurch weder informiert noch eingeschränkt. */
export type Triage = 'red' | 'yellow' | 'green';
const RED = ['fraud', 'illegal', 'prohibited'], YELLOW = ['no_trade', 'rules', 'offensive', 'contact'];
export const triageOf = (r: Record<string, any>): Triage => r.triage ?? (RED.includes(r.reason) ? 'red' : YELLOW.includes(r.reason) ? 'yellow' : 'green');
const RANK: Record<Triage, number> = { red: 0, yellow: 1, green: 2 };
/** Gruppen der Warteschlange: dringendste Meldung zuerst */
export const byTriage = (a: { triage: Triage }, b: { triage: Triage }) => RANK[a.triage] - RANK[b.triage];
export const worstTriage = (rows: Record<string, any>[]): Triage => rows.map(triageOf).sort((a, b) => RANK[a] - RANK[b])[0] ?? 'green';
export const isReportReason = (r: string) => Object.hasOwn(PLATFORM_REASONS, r) || Object.hasOwn(REPORT_REASONS, r);

function addReport(a: Auth, type: 'user' | 'order', target: string, b: Record<string, any>, context: string) {
  const reason = String(b.reason ?? ''); if (!isReportReason(reason)) fail(400, 'validation', 'Bitte wähle einen Grund.');
  throttle('userreport:' + a.userId, 10, 60 * 60_000, 'Zu viele Meldungen. Bitte versuche es später erneut.');
  if (one(`SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'`, a.userId, type, target)) return { ok: true, duplicate: true };
  const details = [str(b, 'details', { optional: true, max: 1000 }), context].filter(Boolean).join('\n\n');
  run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,?,?,?,?,?,'open',?)`, id('rp'), type, target, a.userId, reason, details, now());
  notify(a.userId, { type: 'message', title: 'Meldung eingegangen', body: `Danke! Unser Team prüft die Meldung (${reportLabel(reason)}).` });
  return { ok: true };
}

const nameOf = (uid: string | null) => { const u = uid ? one('SELECT first_name, last_name FROM users WHERE id = ?', uid) : null; return u ? `${u.first_name} ${u.last_name}` : '–'; };
/** Gemeldete Aufträge (offene Meldungen, gruppiert) */
function orderReports() {
  return all(`SELECT target_id, COUNT(*) n, MAX(created_at) last FROM reports WHERE target_type = 'order' AND status = 'open' GROUP BY target_id ORDER BY last DESC LIMIT 200`).map(r => {
    const o = one('SELECT id, title, status, customer_id, notes FROM orders WHERE id = ?', r.target_id);
    const rows = all(`SELECT id, reason, details, created_at, reporter_id, triage FROM reports WHERE target_type = 'order' AND target_id = ? AND status = 'open' ORDER BY created_at`, r.target_id);
    return { triage: worstTriage(rows), order: o ? { id: o.id, title: o.title, status: o.status, notes: o.notes || '', customer: { id: o.customer_id, name: nameOf(o.customer_id) }, canBlock: ['open', 'confirmed'].includes(o.status) } : { id: r.target_id, title: '–' },
      count: r.n, reports: rows
        .map(x => ({ id: x.id, triage: triageOf(x), reason: reportLabel(x.reason), details: x.details, at: x.created_at, by: nameOf(x.reporter_id) })) };
  }).sort(byTriage);
}
function closeOrderReports(orderId: string, status: 'dismissed' | 'actioned', note: string) {
  for (const r of all(`SELECT id, reporter_id FROM reports WHERE target_type = 'order' AND target_id = ? AND status = 'open'`, orderId)) {
    run('UPDATE reports SET status = ?, resolved_at = ?, note = ? WHERE id = ?', status, now(), note, r.id);
    if (r.reporter_id) notify(r.reporter_id, { type: 'message', title: 'Deine Meldung wurde geprüft', body: status === 'actioned' ? 'Danke! Wir haben Maßnahmen ergriffen.' : 'Danke! Wir haben den Auftrag geprüft und keinen Verstoß festgestellt.' });
  }
}

export function registerModerationRoutes(app: FastifyInstance) {
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;
  /** Nutzer melden – vom Profil oder aus einem Auftrag (dann nur Beteiligte) */
  app.post('/api/users/:uid/report', async req => {
    const a = requireAuth(req), target = String((req.params as any).uid), b = B(req);
    if (target === a.userId) fail(400, 'validation', 'Du kannst dich nicht selbst melden.');
    if (!one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL', target)) fail(404, 'not_found', 'Dieses Konto gibt es nicht mehr.');
    if (!b.orderId) return addReport(a, 'user', target, b, 'Meldung über das Profil');
    const o = getOrder(String(b.orderId)), party = [o.customer_id, o.driver_id, o.assigned_driver_id];
    if (!party.includes(a.userId) || !party.includes(target)) fail(403, 'forbidden', 'Zu diesem Auftrag kannst du diese Person nicht melden.');
    return addReport(a, 'user', target, b, `Auftrag: ${o.id} (${o.title})`);
  });
  /** Auftrag melden – wer ihn sehen darf (Kurier im Auftragsmarkt, Beteiligte), nicht der Auftraggeber selbst */
  app.post('/api/orders/:oid/report', async req => {
    const a = requireAuth(req), o = getOrder(String((req.params as any).oid));
    if (o.customer_id === a.userId) fail(400, 'validation', 'Deinen eigenen Auftrag kannst du nicht melden. Melde bei Bedarf den Kurier.');
    orderView(o, a); // 404, wenn der Auftrag für dieses Konto nicht sichtbar ist
    return addReport(a, 'order', o.id, B(req), `Auftrag: ${o.title}`);
  });
  app.post('/api/staff/reports/:rid/triage', async req => {
    const s = requireStaff(req, 'market.moderate'), rid = String((req.params as any).rid), t = String(B(req).triage ?? '');
    if (!Object.hasOwn(RANK, t)) fail(400, 'validation', 'Bitte wähle Rot, Gelb oder Grün.');
    if (!one(`SELECT 1 FROM reports WHERE id = ? AND status = 'open'`, rid)) fail(404, 'not_found', 'Offene Meldung nicht gefunden.');
    run('UPDATE reports SET triage = ? WHERE id = ?', t, rid);
    audit(s, 'Meldung eingestuft', rid, t);
    return { ok: true };
  });
  app.get('/api/staff/market/order-reports', async req => { requireStaff(req, 'market.read'); return orderReports(); });
  app.post('/api/staff/market/order-reports/:oid/close', async req => {
    const s = requireStaff(req, 'market.moderate'), oid = String((req.params as any).oid), b = B(req);
    const block = b.block === true, st = block || b.status === 'actioned' ? 'actioned' : 'dismissed';
    const note = str(b, 'note', block ? { min: 5, max: 300 } : { optional: true, max: 300 }) || (st === 'actioned' ? 'Maßnahme ergriffen' : 'Kein Verstoß');
    if (block) blockOrder(oid, note);
    closeOrderReports(oid, st, note);
    audit(s, block ? 'Gemeldeter Auftrag gesperrt' : st === 'actioned' ? 'Auftrags-Meldungen: Maßnahme' : 'Auftrags-Meldungen: kein Verstoß', oid, note);
    return { ok: true };
  });
}
