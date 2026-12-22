/* Transportunternehmen
 *
 * Ein Unternehmen ist technisch ein Fahrerkonto (users.role = 'driver', drivers.account_type = 'company')
 * mit zusätzlichen Firmendaten in der Tabelle `companies`. Dadurch funktionieren Marktplatz, Angebote,
 * Fahrten und Auszahlung unverändert; nur Registrierung, Prüfung und Auszahlungskonto unterscheiden sich.
 * Die angemeldete Person ist die Ansprechpartnerin des Unternehmens und fährt zunächst selbst.
 */
import type { FastifyInstance } from 'fastify';
import { one, all, run, now } from './db.ts';
import { fail, str, num } from './domain.ts';
import { requireAuth } from './auth.ts';
import { recordConfirmations } from './trade.ts';
import { addDocument } from './documents.ts';

export const LEGAL_FORMS = ['Einzelunternehmen', 'GbR', 'e.K.', 'OHG', 'KG', 'GmbH', 'UG (haftungsbeschränkt)', 'GmbH & Co. KG', 'AG'] as const;
/** Rechtsformen ohne Handelsregistereintrag */
const NO_REGISTER = ['Einzelunternehmen', 'GbR'];

type Body = Record<string, any>;

export function legalForm(b: Body): string {
  const v = str(b, 'legalForm', { max: 40 });
  if (!(LEGAL_FORMS as readonly string[]).includes(v)) fail(400, 'validation', 'Bitte wähle die Rechtsform deines Unternehmens.');
  return v;
}

export const isCompany = (uid: string) => one(`SELECT account_type FROM drivers WHERE user_id = ?`, uid)?.account_type === 'company';
export const companyRow = (uid: string) => one('SELECT * FROM companies WHERE user_id = ?', uid);

/** Öffentlich sichtbarer Firmenname (für Kunden), sonst null */
export const companyName = (uid: string): string | null => (one('SELECT name FROM companies WHERE user_id = ?', uid)?.name as string | undefined) ?? null;

export function companyOut(uid: string) {
  const c = companyRow(uid);
  if (!c) return null;
  return {
    name: c.name, legalForm: c.legal_form, street: c.street, zip: c.zip, city: c.city,
    vatId: c.vat_id, taxNo: c.tax_no, registerNo: c.register_no, registerCourt: c.register_court,
    fleetSize: c.fleet_size, heavyVehicles: !!c.heavy_vehicles, licenseNo: c.license_no,
    insuranceConfirmed: !!c.insurance_confirmed, tradeLicenseUploaded: !!c.trade_license_upload, submitted: !!c.submitted_at,
  };
}

/** Für die Prüfung durch das Team (Konsole): alle Firmendaten, Ansprechpartner, Prüfstatus und Nachweise.
 *  Liefert null, wenn die user_id kein Unternehmenskonto ist. Nur hinter Admin-/Staff-Rechten verwenden. */
export function companyReviewData(uid: string) {
  const c = companyRow(uid);
  if (!c) return null;
  const u = one('SELECT id, email, email_verified, first_name, last_name, phone, phone_verified, birth_date, created_at FROM users WHERE id = ?', uid)!;
  const d = one('SELECT verification, reject_reason, vehicle_type, vehicle_plate, vehicle_area FROM drivers WHERE user_id = ?', uid)!;
  const up = (id: string | null) => {
    const f = id ? one('SELECT id, file, mime, created_at FROM uploads WHERE id = ? AND user_id = ?', id, uid) : null;
    // nie ein öffentlicher Link: Prüfunterlagen nur über /api/staff/files (Recht documents.read)
    return f ? { id: f.id, url: `/api/staff/files/${f.id}`, mime: f.mime, uploadedAt: f.created_at } : null;
  };
  return {
    userId: uid,
    company: { ...companyOut(uid)!, createdAt: c.created_at, submittedAt: c.submitted_at },
    tradeLicense: up(c.trade_license_upload),
    contact: { firstName: u.first_name, lastName: u.last_name, email: u.email, emailVerified: !!u.email_verified, phone: u.phone, phoneVerified: !!u.phone_verified, birthDate: u.birth_date, registeredAt: u.created_at },
    verification: { status: d.verification, rejectReason: d.reject_reason },
    vehicle: { type: d.vehicle_type, plate: d.vehicle_plate, area: d.vehicle_area },
  };
}
/** Alle Unternehmenskonten (für Listen in der Konsole), neueste zuerst */
export const listCompanyIds = (verification?: string): string[] =>
  all(`SELECT c.user_id FROM companies c JOIN drivers d ON d.user_id = c.user_id ${verification ? 'WHERE d.verification = ?' : ''} ORDER BY c.created_at DESC`, ...(verification ? [verification] : [])).map(r => r.user_id as string);

/** Bei der Registrierung: Firmenkonto anlegen (innerhalb der Registrierungs-Transaktion aufrufen) */
export function createCompany(uid: string, b: Body) {
  run('INSERT INTO companies (user_id, name, legal_form, created_at) VALUES (?,?,?,?)', uid, str(b, 'companyName', { min: 2, max: 100 }), legalForm(b), now());
}

/** Firmendaten prüfen und speichern (Schritt 1 der Unternehmensprüfung) */
export function saveCompanyDetails(uid: string, b: Body) {
  const c = companyRow(uid) ?? fail(404, 'not_found', 'Kein Unternehmenskonto.');
  const d = one('SELECT verification FROM drivers WHERE user_id = ?', uid)!;
  if (!['incomplete', 'rejected'].includes(d.verification)) fail(409, 'state', 'Deine Unternehmensdaten wurden bereits geprüft. Änderungen bitte über den Support.');
  const form = legalForm(b);
  const zip = str(b, 'zip', { max: 5 });
  if (!/^\d{5}$/.test(zip)) fail(400, 'validation', 'Bitte gib eine gültige Postleitzahl ein.');
  const vat = str(b, 'vatId', { optional: true, max: 14 }).replace(/\s/g, '').toUpperCase() || null;
  const taxNo = str(b, 'taxNo', { optional: true, max: 20 }) || null;
  if (vat && !/^DE\d{9}$/.test(vat)) fail(400, 'validation', 'Die USt-IdNr. hat das Format DE123456789.');
  if (!vat && !taxNo) fail(400, 'validation', 'Bitte gib die USt-IdNr. oder die Steuernummer an.');
  const needsRegister = !NO_REGISTER.includes(form);
  const registerNo = str(b, 'registerNo', { optional: true, max: 30 }) || null;
  const registerCourt = str(b, 'registerCourt', { optional: true, max: 60 }) || null;
  if (needsRegister && (!registerNo || !registerCourt)) fail(400, 'validation', 'Bitte gib Handelsregisternummer und Registergericht an.');
  const heavy = !!b.heavyVehicles;
  const licenseNo = str(b, 'licenseNo', { optional: true, max: 40 }) || null;
  // Gewerblicher Güterkraftverkehr mit Fahrzeugen über 3,5 t braucht eine Erlaubnis (§ 3 GüKG)
  if (heavy && !licenseNo) fail(400, 'validation', 'Für Fahrzeuge über 3,5 t brauchen wir die Nummer deiner Güterkraftverkehrserlaubnis oder EU-Lizenz.');
  if (b.insuranceConfirmed !== true) fail(400, 'validation', 'Bitte bestätige, dass eine Betriebshaftpflicht- und Güterschadenversicherung besteht.');
  const upload = str(b, 'tradeLicensePhotoId', { max: 40 });
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', upload, uid) ?? fail(400, 'photos', 'Bitte lade die Gewerbeanmeldung oder den Handelsregisterauszug hoch.');
  addDocument(uid, upload, 'trade_license');
  run(`UPDATE companies SET name = ?, legal_form = ?, street = ?, zip = ?, city = ?, vat_id = ?, tax_no = ?, register_no = ?, register_court = ?,
       fleet_size = ?, heavy_vehicles = ?, license_no = ?, insurance_confirmed = 1, trade_license_upload = ?, submitted_at = ? WHERE user_id = ?`,
    str(b, 'name', { optional: true, min: 2, max: 100 }) || c!.name, form, str(b, 'street', { min: 3, max: 120 }), zip, str(b, 'city', { min: 2, max: 60 }),
    vat, taxNo, needsRegister ? registerNo : null, needsRegister ? registerCourt : null,
    num(b, 'fleetSize', 1, 500), heavy ? 1 : 0, heavy ? licenseNo : null, upload, now(), uid);
  recordConfirmations(uid, ['company_insurance'], 'commercial');
}

export function registerCompanyRoutes(app: FastifyInstance) {
  const B = (req: any) => (req.body ?? {}) as Body;
  app.get('/api/company', async req => companyOut(requireAuth(req, 'driver').userId) ?? fail(404, 'not_found', 'Kein Unternehmenskonto.'));
  app.put('/api/company', async req => { const a = requireAuth(req, 'driver'); saveCompanyDetails(a.userId, B(req)); return companyOut(a.userId); });
}
