/* Warteliste / Interessentenliste der Website (bringmove.de, /fahrer und Startseite)
 *
 * Solange die Apps nicht in den Stores sind, können sich Fahrer und Kunden auf der Website
 * eintragen. Wir speichern nur, was für die Benachrichtigung zum Start nötig ist – keine IP-Adressen.
 * Kampagnen-Parameter (utm_*) werden nur gespeichert, wenn sie in der Landing-URL standen.
 */
import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { all, one, run, id, now } from './db.ts';
import { fail, str, isEmail, place, zipServiced } from './domain.ts';
import { requireAdmin } from './auth.ts';
import { recordSignup, recordConfirm } from './campaigns.ts';
import { createToken, consumeToken, readUnsubscribeToken, sendSafe, templates } from './email.ts';

/* Tabelle „waitlist“: siehe SCHEMA in db.ts */


/** Version des Einwilligungstexts im Formular – bei Textänderung erhöhen (Nachweis nach Art. 7 Abs. 1 DSGVO) */
export const CONSENT_VERSION = '2026-11-30';
export const VEHICLE_TYPES = ['Kleinwagen', 'Kombi', 'Van', 'Transporter'];
export type WaitlistRole = 'driver' | 'customer' | 'company' | 'market' | 'shop';
export const WAITLIST_ROLES: WaitlistRole[] = ['customer', 'driver', 'company', 'market', 'shop'];
/** Geschäfte vor Ort stehen in waitlist als 'company' mit Eintrag in waitlist_shops (so bleibt die bestehende Tabelle unverändert).
 *  Deshalb die Gruppe immer hierüber lesen, nie über waitlist.role allein. */
export const WAITLIST_ROLE = "CASE WHEN waitlist.id IN (SELECT waitlist_id FROM waitlist_shops) THEN 'shop' ELSE waitlist.role END";
const isRole = (v: unknown): v is WaitlistRole => WAITLIST_ROLES.includes(v as WaitlistRole);

/* ---- einfache Drosselung pro Client (nur im Speicher, gehasht, nicht persistiert) ---- */
const WINDOW = 10 * 60_000, LIMIT = 20;
const hits = new Map<string, number[]>();
function throttle(ip: string) {
  const key = createHash('sha256').update(ip).digest('base64url').slice(0, 16);
  const t = now(), list = (hits.get(key) ?? []).filter(x => t - x < WINDOW);
  if (list.length >= LIMIT) fail(429, 'rate_limited', 'Zu viele Versuche. Bitte versuche es in ein paar Minuten erneut.');
  list.push(t); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(x => t - x < WINDOW)) hits.delete(k);
}

/** nur für Tests */
export const resetThrottle = () => hits.clear();

const utmVal = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null;

/** Löschfristen laut Datenschutzerklärung: unbestätigt nach 30 Tagen, nach der Start-Benachrichtigung nach 6 Monaten */
export function cleanupWaitlist(t = now()) {
  const a = run('DELETE FROM waitlist WHERE confirmed_at IS NULL AND created_at < ?', t - 30 * 86_400_000).changes;
  const b = run('DELETE FROM waitlist WHERE notified_at IS NOT NULL AND notified_at < ?', t - 183 * 86_400_000).changes;
  return Number(a) + Number(b);
}

export function registerWaitlist(app: FastifyInstance) {
  app.post('/api/waitlist', async req => {
    const b = (req.body ?? {}) as Record<string, any>;
    // Honeypot: echte Nutzer sehen dieses Feld nicht. Bots erhalten eine scheinbar erfolgreiche Antwort.
    if (typeof b.website === 'string' && b.website.trim()) return { ok: true, inArea: false };
    throttle(req.ip);

    const role: WaitlistRole = isRole(b.role) ? b.role : fail(400, 'validation', 'Bitte wähle aus, wie du BringMove nutzen möchtest.');
    const email = str(b, 'email', { max: 160 }).toLowerCase();
    if (!isEmail(email)) fail(400, 'email', 'Bitte gib eine gültige E-Mail-Adresse ein.');
    const zip = str(b, 'zip', { max: 5 });
    if (!/^\d{5}$/.test(zip)) fail(400, 'zip', 'Bitte gib eine gültige fünfstellige PLZ ein.');
    const firstName = str(b, 'firstName', { optional: true, max: 60 });
    const firm = role === 'company' || role === 'shop';
    if ((role === 'driver' || firm) && firstName.length < 2) fail(400, 'first_name', firm ? 'Bitte gib den Vornamen der Ansprechperson ein.' : 'Bitte gib deinen Vornamen ein.');
    const companyName = firm ? str(b, 'companyName', { optional: true, max: 120 }) : '';
    if (firm && companyName.length < 2) fail(400, 'company_name', role === 'shop' ? 'Bitte gib den Namen deines Geschäfts ein.' : 'Bitte gib den Namen deines Unternehmens ein.');
    let vehicle: string | null = null;
    if (role === 'driver') {
      vehicle = str(b, 'vehicleType', { optional: true, max: 40 }) || null;
      if (vehicle && !VEHICLE_TYPES.includes(vehicle)) fail(400, 'vehicle', 'Bitte wähle einen Fahrzeugtyp aus der Liste.');
    }
    if (b.consent !== true) fail(400, 'consent', 'Bitte bestätige, dass wir dich zum Start per E-Mail informieren dürfen.');

    const u = (b.utm ?? {}) as Record<string, unknown>;
    const page = typeof b.page === 'string' && b.page.startsWith('/') ? b.page.slice(0, 120) : null;
    const inArea = zipServiced(zip) ? 1 : 0;
    const t = now();
    const stored = role === 'shop' ? 'company' : role;
    const existing = one('SELECT id, confirmed_at FROM waitlist WHERE role = ? AND email = ?', stored, email);
    let wid: string;
    if (existing) {
      wid = existing.id;
      // Doppelte Eintragung: aktualisieren, ohne zu verraten, dass die Adresse schon bekannt ist
      run(`UPDATE waitlist SET first_name = ?, company_name = ?, zip = ?, in_area = ?, vehicle_type = ?, consent_version = ?, consent_at = ?, updated_at = ? WHERE id = ?`,
        firstName || null, companyName || null, zip, inArea, vehicle, CONSENT_VERSION, t, t, existing.id);
    } else {
      wid = id('wl');
      run(`INSERT INTO waitlist (id, role, email, first_name, company_name, zip, in_area, vehicle_type, consent_version, consent_at,
             utm_source, utm_medium, utm_campaign, utm_content, utm_term, landing_path, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        wid, stored, email, firstName || null, companyName || null, zip, inArea, vehicle, CONSENT_VERSION, t,
        utmVal(u.source), utmVal(u.medium), utmVal(u.campaign), utmVal(u.content), utmVal(u.term), page, t, t);
      recordSignup(wid, role, u, !!inArea, t);
    }
    if (role === 'shop') run('INSERT OR IGNORE INTO waitlist_shops (waitlist_id) VALUES (?)', wid);
    else if (existing) run('DELETE FROM waitlist_shops WHERE waitlist_id = ?', wid);
    // Double-Opt-in: Wir schreiben erst nach Klick auf den Bestätigungslink. Bereits bestätigte Adressen bekommen keine neue Mail.
    if (!existing?.confirmed_at) {
      const token = createToken('waitlist_confirm', { ref: wid });
      await sendSafe(email, 'waitlistConfirm', templates.waitlistConfirm(role, firstName, token, wid));
    }
    return { ok: true, inArea: !!inArea, district: place(zip)?.name ?? null, confirmationRequired: true };
  });

  /** Klick auf den Bestätigungslink (Seite /warteliste-bestaetigen/) */
  app.post('/api/waitlist/confirm', async req => {
    const tk = consumeToken('waitlist_confirm', ((req.body ?? {}) as any).token);
    const row = one(`SELECT id, ${WAITLIST_ROLE} AS role FROM waitlist WHERE id = ?`, tk.ref) ?? fail(410, 'gone', 'Diese Anmeldung gibt es nicht mehr.');
    run('UPDATE waitlist SET confirmed_at = COALESCE(confirmed_at, ?), updated_at = ? WHERE id = ?', now(), now(), row!.id);
    recordConfirm(row!.id);
    return { ok: true, role: row!.role };
  });
  /** Abmelden (Seite /abmelden/) – löscht den Eintrag vollständig */
  app.post('/api/waitlist/unsubscribe', async req => {
    const wid = readUnsubscribeToken(((req.body ?? {}) as any).token);
    run('DELETE FROM waitlist WHERE id = ?', wid);
    run("UPDATE email_tokens SET used_at = ? WHERE purpose = 'waitlist_confirm' AND ref = ? AND used_at IS NULL", now(), wid);
    return { ok: true };
  });

  /* ---- Verwaltung (ADMIN_KEY) ---- */
  app.get('/api/admin/waitlist', async (req, reply) => {
    requireAdmin(req);
    const q = req.query as Record<string, string>;
    const where = [q.role ? `${WAITLIST_ROLE} = ?` : '', q.confirmed === '1' ? 'confirmed_at IS NOT NULL' : q.confirmed === '0' ? 'confirmed_at IS NULL' : ''].filter(Boolean);
    const rows = all(`SELECT waitlist.*, ${WAITLIST_ROLE} AS role FROM waitlist ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC`, ...(q.role ? [q.role] : []));
    if (q.format !== 'csv') {
      // Übersicht je Gruppe (unabhängig vom Filter): so viele Kunden, Fahrer, Unternehmen, Marktplatz-Interessenten
      const byRole: Record<string, { total: number; confirmed: number }> = Object.fromEntries(WAITLIST_ROLES.map(r => [r, { total: 0, confirmed: 0 }]));
      for (const r of all(`SELECT ${WAITLIST_ROLE} AS grp, COUNT(*) n, SUM(confirmed_at IS NOT NULL) c FROM waitlist GROUP BY grp`)) byRole[r.grp] = { total: Number(r.n), confirmed: Number(r.c ?? 0) };
      return { count: rows.length, items: rows, byRole };
    }
    const cols = ['id', 'role', 'email', 'first_name', 'company_name', 'zip', 'in_area', 'vehicle_type', 'consent_version', 'consent_at', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'landing_path', 'created_at', 'confirmed_at', 'notified_at'];
    const cell = (v: any) => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="bringmove-warteliste.csv"');
    return [cols.join(';'), ...rows.map(r => cols.map(c => cell(r[c])).join(';'))].join('\n');
  });
  /** Start-Benachrichtigung an alle bestätigten, noch nicht benachrichtigten Einträge einer Rolle.
   *  { role: WaitlistRole, dryRun?: true } – dryRun zählt nur. */
  app.post('/api/admin/waitlist/notify', async req => {
    requireAdmin(req);
    const b = (req.body ?? {}) as Record<string, any>;
    const role: WaitlistRole = isRole(b.role) ? b.role : fail(400, 'validation', 'role muss customer, driver, company, market oder shop sein.');
    // Bundesweite Warteliste: Start-Mail nur an Einträge aus Gebieten, die gerade freigeschaltet sind
    const open = all(`SELECT id, email, first_name, zip FROM waitlist WHERE ${WAITLIST_ROLE} = ? AND confirmed_at IS NOT NULL AND notified_at IS NULL`, role);
    const rows = open.filter(r => zipServiced(r.zip));
    const outside = open.length - rows.length;
    if (b.dryRun) return { ok: true, wouldSend: rows.length, outside };
    let sent = 0;
    for (const r of rows) {
      const status = await sendSafe(r.email, 'launch', templates.launch(role, r.first_name ?? '', r.id));
      if (!String(status).startsWith('error')) { run('UPDATE waitlist SET notified_at = ? WHERE id = ?', now(), r.id); sent++; }
    }
    return { ok: true, sent, failed: rows.length - sent, outside };
  });
  /** Löschung auf Anfrage (Art. 17 DSGVO) – per E-Mail-Adresse oder ID */
  app.delete('/api/admin/waitlist', async req => {
    requireAdmin(req);
    const b = (req.body ?? {}) as Record<string, any>;
    const r = b.id ? run('DELETE FROM waitlist WHERE id = ?', String(b.id)) : run('DELETE FROM waitlist WHERE email = ?', str(b, 'email', { max: 160 }));
    return { ok: true, deleted: Number(r.changes) };
  });
}
