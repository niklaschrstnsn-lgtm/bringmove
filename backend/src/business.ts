/* Gewerbliche Verkäufer auf dem Marktplatz (Masterplan Abschnitt F, erste Stufe)
 *
 * Wer gewerblich verkauft, legt ein Händlerprofil mit den Pflichtangaben an (Firma, Rechtsform, Anschrift,
 * Kontakt, Vertretungsberechtigte Person, Register/USt-IdNr., Widerrufsbelehrung). Das Team prüft es in der
 * Konsole. Erst nach der Freigabe erscheinen neue Inserate als „Händler“ mit Impressum und Widerrufsbelehrung.
 * Echte Prüfungen (Handelsregister, VIES, KYB beim Zahlungsanbieter) kommen erst mit den Anbindungen am Ende.
 * Rechtliche Texte (Hinweis Privatverkauf, Pflichtangaben) sind Platzhalter [RECHT] – siehe LEGAL_CHECKLIST. */
import type { FastifyInstance } from 'fastify';
import { one, all, run, now, type Row } from './db.ts';
import { fail, str, isEmail, normPhone, zipCityProblem } from './domain.ts';
import { requireAuth } from './auth.ts';
import { notify } from './messaging.ts';
import { requireStaff, audit } from './staff.ts';
import { LEGAL_FORMS, companyRow } from './company.ts';
import { config } from './config.ts';

type Body = Record<string, any>;
const NO_REGISTER = ['Einzelunternehmen', 'GbR'];
export const BUSINESS_STATUS: Record<string, string> = { pending: 'In Prüfung', approved: 'Freigegeben', rejected: 'Abgelehnt' };

const row = (uid: string) => one('SELECT * FROM business_sellers WHERE user_id = ?', uid);
/** freigegebener Händler? (nur dann werden neue Inserate gewerblich) */
export const isApprovedBusiness = (uid: string) => row(uid)?.status === 'approved';

/** Öffentliche Pflichtangaben (Impressum) eines Händlers */
export function businessPublic(uid: string) {
  const b = row(uid); if (!b) return null;
  return {
    name: b.company_name, legalForm: b.legal_form, street: b.street, zip: b.zip, city: b.city, email: b.email, phone: b.phone,
    representative: b.representative, registerCourt: b.register_court, registerNo: b.register_no, vatId: b.vat_id, smallBusiness: !!b.small_business,
    withdrawal: b.withdrawal, terms: b.terms,
  };
}
/** Eigenes Profil inkl. Status */
function businessOwn(uid: string) {
  const b = row(uid);
  if (!b) {
    // Transportunternehmen: Firmendaten als Vorschlag übernehmen
    const c = companyRow(uid);
    return { status: null, draft: c ? { name: c.name, legalForm: c.legal_form, street: c.street, zip: c.zip, city: c.city, vatId: c.vat_id, registerNo: c.register_no, registerCourt: c.register_court } : null };
  }
  return { status: b.status, statusLabel: BUSINESS_STATUS[b.status], rejectReason: b.reject_reason, submittedAt: b.submitted_at, reviewedAt: b.reviewed_at, profile: businessPublic(uid) };
}

function parse(b: Body) {
  const legalForm = str(b, 'legalForm', { max: 40 });
  if (!(LEGAL_FORMS as readonly string[]).includes(legalForm)) fail(400, 'validation', 'Bitte wähle die Rechtsform.');
  const email = str(b, 'email', { max: 120 }).toLowerCase(); if (!isEmail(email)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse für Kundenanfragen an.');
  const phone = normPhone(str(b, 'phone', { max: 40 })); if (phone.replace(/\D/g, '').length < 8) fail(400, 'validation', 'Bitte gib eine Telefonnummer an.');
  const street = str(b, 'street', { max: 120 }); if (street.length < 5 || !/\d/.test(street)) fail(400, 'validation', 'Anschrift: Bitte Straße und Hausnummer angeben.');
  const zip = str(b, 'zip', { max: 5 }); if (!/^\d{5}$/.test(zip)) fail(400, 'validation', 'Bitte gib eine gültige PLZ an.');
  const wrong = zipCityProblem(zip, str(b, 'city', { min: 2, max: 80 })); if (wrong) fail(400, 'zip_city', wrong);
  const registerNo = str(b, 'registerNo', { optional: true, max: 40 }), registerCourt = str(b, 'registerCourt', { optional: true, max: 80 });
  if (!NO_REGISTER.includes(legalForm) && (!registerNo || !registerCourt)) fail(400, 'validation', 'Bitte gib Registergericht und Registernummer an.');
  const vatId = str(b, 'vatId', { optional: true, max: 20 }).toUpperCase().replace(/\s/g, ''), small = !!b.smallBusiness;
  if (vatId && !/^DE\d{9}$/.test(vatId)) fail(400, 'validation', 'Die USt-IdNr. hat das Format DE123456789.');
  if (!vatId && !small) fail(400, 'validation', 'Bitte gib deine USt-IdNr. an – oder bestätige, dass du Kleinunternehmer bist (§ 19 UStG).');
  const withdrawal = str(b, 'withdrawal', { max: 6000 }); if (withdrawal.length < 80) fail(400, 'validation', 'Bitte füge deine vollständige Widerrufsbelehrung ein.');
  if (!b.confirm) fail(400, 'confirm', 'Bitte bestätige, dass die Angaben stimmen und du gewerblich verkaufst.');
  return {
    company_name: str(b, 'name', { min: 2, max: 120 }), legal_form: legalForm, street, zip, city: str(b, 'city', { min: 2, max: 80 }), email, phone,
    representative: str(b, 'representative', { min: 3, max: 120 }), register_no: registerNo || null, register_court: registerCourt || null,
    vat_id: vatId || null, small_business: small ? 1 : 0, withdrawal, terms: str(b, 'terms', { optional: true, max: 10000 }) || null,
  };
}

function staffOut(b: Row) {
  const u = one('SELECT first_name, last_name, email FROM users WHERE id = ?', b.user_id)!;
  return { userId: b.user_id, account: `${u.first_name} ${u.last_name} · ${u.email}`, status: b.status, statusLabel: BUSINESS_STATUS[b.status], submittedAt: b.submitted_at, reviewedAt: b.reviewed_at, reviewedBy: b.reviewed_by, rejectReason: b.reject_reason,
    items: one('SELECT COUNT(*) n FROM items WHERE seller_id = ? AND deleted_at IS NULL', b.user_id)!.n, profile: businessPublic(b.user_id) };
}

/** Freigabe durch das Team – oder in der Demo sofort beim Speichern (config.autoApproveBusiness) */
function approveBusiness(uid: string, by: string) {
  run(`UPDATE business_sellers SET status = 'approved', reviewed_at = ?, reviewed_by = ? WHERE user_id = ?`, now(), by, uid);
  // bestehende aktive Inserate werden ab jetzt als gewerblich gekennzeichnet
  run(`UPDATE items SET is_business = 1 WHERE seller_id = ? AND deleted_at IS NULL AND status IN ('active','review','reserved')`, uid);
  notify(uid, { type: 'market', important: true, title: 'Händlerprofil freigegeben', body: 'Deine Inserate erscheinen jetzt als „Händler“ mit Impressum und Widerrufsbelehrung.', link: { screen: 'market/business' } });
}

export function registerBusinessRoutes(app: FastifyInstance) {
  app.get('/api/market/business', async req => businessOwn(requireAuth(req).userId));
  app.put('/api/market/business', async req => {
    const a = requireAuth(req); const f = parse((req.body ?? {}) as Body);
    const old = row(a.userId), keys = Object.keys(f) as (keyof typeof f)[];
    // Jede Änderung wird erneut geprüft (Pflichtangaben sind rechtlich relevant)
    if (old) run(`UPDATE business_sellers SET ${keys.map(k => `${k} = ?`).join(', ')}, status = 'pending', submitted_at = ?, reject_reason = NULL WHERE user_id = ?`, ...keys.map(k => f[k]), now(), a.userId);
    else run(`INSERT INTO business_sellers (user_id, ${keys.join(', ')}, status, submitted_at, created_at) VALUES (?, ${keys.map(() => '?').join(', ')}, 'pending', ?, ?)`, a.userId, ...keys.map(k => f[k]), now(), now());
    if (config.autoApproveBusiness) approveBusiness(a.userId, 'automatisch (Demo)');
    return businessOwn(a.userId);
  });

  app.get('/api/staff/market/businesses', async req => {
    requireStaff(req, 'market.read');
    const st = String(((req.query ?? {}) as Record<string, string>).status || 'pending');
    return all(`SELECT * FROM business_sellers ${st === 'all' ? '' : 'WHERE status = ?'} ORDER BY submitted_at DESC LIMIT 200`, ...(st === 'all' ? [] : [st])).map(staffOut);
  });
  app.post('/api/staff/market/businesses/:uid/:action', async req => {
    const s = requireStaff(req, 'market.business');
    const { uid, action } = req.params as { uid: string; action: string };
    const b = row(uid) ?? fail(404, 'not_found', 'Händlerprofil nicht gefunden.');
    if (b!.status !== 'pending') fail(409, 'state', 'Dieses Profil wurde schon entschieden.');
    if (action === 'approve') {
      approveBusiness(uid, s.label);
      audit(s, 'Händlerprofil freigegeben', uid, b!.company_name);
    } else if (action === 'reject') {
      const reason = str((req.body ?? {}) as Body, 'reason', { min: 5, max: 500 });
      run(`UPDATE business_sellers SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, reject_reason = ? WHERE user_id = ?`, now(), s.label, reason, uid);
      notify(uid, { type: 'market', important: true, title: 'Händlerprofil abgelehnt', body: reason, link: { screen: 'market/business' } });
      audit(s, 'Händlerprofil abgelehnt', uid, reason);
    } else fail(404, 'not_found', 'Unbekannte Aktion.');
    return staffOut(row(uid)!);
  });
}
/** für Datenauskunft */
export const businessExport = (uid: string) => row(uid) ?? null;
