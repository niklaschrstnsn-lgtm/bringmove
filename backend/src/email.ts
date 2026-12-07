/* E-Mail-Versand: Vorlagen, Einmal-Links und Endpunkte
 *
 * Versand: Ohne Anbieter-Konfiguration landen Mails im Postausgang (Tabelle email_outbox, GET /api/admin/emails)
 * und – im Entwicklungsmodus – in der Konsole. Für den Live-Betrieb EMAIL_PROVIDER=brevo + BREVO_API_KEY setzen.
 *
 * Links in den Mails zeigen auf Seiten der Website (WEBSITE_URL), die den Token an die API schicken:
 *   /e-mail-bestaetigen/?token=…        → POST /api/auth/email/verify
 *   /passwort-zuruecksetzen/?token=…    → POST /api/auth/password/reset
 *   /warteliste-bestaetigen/?token=…    → POST /api/waitlist/confirm
 *   /abmelden/?token=…                  → POST /api/waitlist/unsubscribe
 *
 * Tokens werden nur als HMAC gespeichert, sind zweckgebunden, laufen ab und gelten genau einmal.
 */
import type { FastifyInstance } from 'fastify';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { throttle as rlThrottle, clearAllHits } from './ratelimit.ts';
import { config } from './config.ts';
import { one, run, all, id, now } from './db.ts';
import { orderCustomerCents } from './pricing.ts';
import { fail, str, isEmail, strongPassword } from './domain.ts';
import { hashCode, hashPassword, requireAuth, requireAdmin } from './auth.ts';

/* ---------------- Einmal-Links ---------------- */
export type TokenPurpose = 'verify_email' | 'password_reset' | 'waitlist_confirm';
const TTL: Record<TokenPurpose, number> = { verify_email: 48 * 3600_000, password_reset: 60 * 60_000, waitlist_confirm: 7 * 24 * 3600_000 };

export function createToken(purpose: TokenPurpose, opts: { userId?: string | null; ref?: string | null } = {}) {
  const raw = randomBytes(32).toString('base64url');
  // ältere, unbenutzte Links desselben Zwecks werden ungültig
  if (opts.userId) run('UPDATE email_tokens SET used_at = ? WHERE purpose = ? AND user_id = ? AND used_at IS NULL', now(), purpose, opts.userId);
  if (opts.ref && !opts.userId) run('UPDATE email_tokens SET used_at = ? WHERE purpose = ? AND ref = ? AND used_at IS NULL', now(), purpose, opts.ref);
  run('INSERT INTO email_tokens (id, purpose, user_id, ref, token_hash, expires_at, created_at) VALUES (?,?,?,?,?,?,?)',
    id('et'), purpose, opts.userId ?? null, opts.ref ?? null, hashCode(raw), now() + TTL[purpose], now());
  return raw;
}
export function consumeToken(purpose: TokenPurpose, raw: unknown) {
  if (typeof raw !== 'string' || raw.length < 20 || raw.length > 100) fail(400, 'invalid_token', 'Der Link ist ungültig.');
  const row = one('SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ?', hashCode(raw as string), purpose);
  if (!row) fail(400, 'invalid_token', 'Der Link ist ungültig.');
  if (row!.used_at) fail(410, 'token_used', 'Dieser Link wurde bereits verwendet.');
  if (row!.expires_at < now()) fail(410, 'token_expired', 'Dieser Link ist abgelaufen. Bitte fordere einen neuen an.');
  run('UPDATE email_tokens SET used_at = ? WHERE id = ?', now(), row!.id);
  return row!;
}

/** Abmeldelink für die Warteliste: zustandslos signiert, läuft nicht ab (muss in jeder Info-Mail funktionieren) */
const unsubSig = (wid: string) => createHmac('sha256', config.jwtSecret).update('waitlist-unsub:' + wid).digest('base64url').slice(0, 32);
export const unsubscribeToken = (wid: string) => `${wid}.${unsubSig(wid)}`;
export function readUnsubscribeToken(raw: unknown) {
  const [wid, sig] = typeof raw === 'string' ? raw.split('.') : [];
  if (!wid || !sig) fail(400, 'invalid_token', 'Der Link ist ungültig.');
  const a = Buffer.from(sig), b = Buffer.from(unsubSig(wid));
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail(400, 'invalid_token', 'Der Link ist ungültig.');
  return wid;
}

/* ---------------- Vorlagen ---------------- */
const link = (path: string, token: string) => `${config.websiteUrl}${path}?token=${encodeURIComponent(token)}`;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

type Mail = {
  subject: string; heading: string; lines: string[];
  /** Kurzvorschau im Posteingang (unter dem Betreff) */
  preheader?: string;
  /** Übersicht als Tabelle, z. B. Auftrag, Zeitfenster, Preis */
  details?: [string, string][];
  /** Hervorgehobener Hinweis (z. B. Sicherheit) */
  note?: { tone: 'info' | 'warn'; text: string };
  button?: { label: string; url: string }; after?: string[]; marketing?: { unsubscribeUrl: string };
};

/* Farben wie in der App (app/src/lib/theme.ts) */
const B = { blue: '#1351E8', navy: '#0B1F5B', ink: '#1B2443', muted: '#4F5B7D', line: '#E3E8F3', soft: '#EDF2FE', bg: '#F5F8FE', orangeBg: '#FDEEE3', orange: '#9A4410' };
const FONT = "-apple-system,'Segoe UI',Roboto,Inter,Arial,sans-serif";

function render(m: Mail) {
  const p = (t: string) => `<p style="margin:0 0 14px;font:16px/1.6 ${FONT};color:${B.ink}">${esc(t)}</p>`;
  const logo = config.email.logoUrl || `${config.websiteUrl}/icon-192.png`;
  const year = new Date(now()).getFullYear();
  const footer = [config.email.footerAddress || 'BringMove · Darmstadt'];
  const links = [['Kontakt', `${config.websiteUrl}/kontakt/`], ['Datenschutz', `${config.websiteUrl}/datenschutz/`], ['Impressum', `${config.websiteUrl}/impressum/`]];
  const details = m.details?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:${B.bg};border:1px solid ${B.line};border-radius:14px">
${m.details.map(([k, v], i) => `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ''}font:14px/1.4 ${FONT};color:${B.muted};width:42%;vertical-align:top">${esc(k)}</td><td style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ''}font:600 14px/1.4 ${FONT};color:${B.navy};text-align:right;vertical-align:top">${esc(v)}</td></tr>`).join('\n')}
</table>` : '';
  const note = m.note ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:${m.note.tone === 'warn' ? B.orangeBg : B.soft};border-radius:12px;padding:14px 16px;font:14px/1.5 ${FONT};color:${m.note.tone === 'warn' ? B.orange : B.navy}">${esc(m.note.text)}</td></tr></table>` : '';
  const button = m.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 22px"><tr><td style="background:${B.blue};border-radius:99px"><a href="${esc(m.button.url)}" style="display:inline-block;padding:15px 28px;font:600 16px/1 ${FONT};color:#ffffff;text-decoration:none">${esc(m.button.label)} &rarr;</a></td></tr></table>
<p style="margin:0 0 16px;font:12px/1.5 ${FONT};color:${B.muted}">Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:<br><a href="${esc(m.button.url)}" style="color:${B.blue};word-break:break-all">${esc(m.button.url)}</a></p>` : '';
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:${B.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(m.preheader || m.lines[0] || '')}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B.bg}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px;vertical-align:middle"><img src="${esc(logo)}" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>
<td style="vertical-align:middle;font:800 22px/1 ${FONT};color:${B.navy};letter-spacing:-.4px">Bring<span style="color:${B.blue}">Move</span></td></tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:20px;border:1px solid ${B.line};overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:6px;background:${B.blue};border-radius:19px 19px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 30px 10px">
<h1 style="margin:0 0 18px;font:800 24px/1.25 ${FONT};color:${B.navy};letter-spacing:-.3px">${esc(m.heading)}</h1>
${m.lines.map(p).join('')}
${details}${note}${button}
${(m.after || []).map(t => `<p style="margin:0 0 14px;font:14px/1.55 ${FONT};color:${B.muted}">${esc(t)}</p>`).join('')}
</td></tr></table></td></tr>
<tr><td style="padding:22px 8px 8px;text-align:center;font:12px/1.6 ${FONT};color:${B.muted}">
${links.map(([l, u]) => `<a href="${esc(u)}" style="color:${B.muted};text-decoration:underline">${l}</a>`).join(' &nbsp;·&nbsp; ')}<br>
${footer.map(esc).join('<br>')} · © ${year}<br>
Du erhältst diese E-Mail, weil sie zu deinem BringMove-Konto oder deiner Anmeldung gehört.${m.marketing ? `<br><a href="${esc(m.marketing.unsubscribeUrl)}" style="color:${B.muted}">Vom Verteiler abmelden</a>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [m.heading, '', ...m.lines, ...(m.details?.length ? ['', ...m.details.map(([k, v]) => `${k}: ${v}`)] : []), ...(m.note ? ['', m.note.text] : []),
    ...(m.button ? ['', `${m.button.label}: ${m.button.url}`] : []), ...(m.after?.length ? ['', ...m.after] : []), '', '—', ...footer, ...(m.marketing ? [`Abmelden: ${m.marketing.unsubscribeUrl}`] : [])].join('\n');
  return { subject: m.subject, html, text };
}
export const renderMail = render;

export const templates = {
  verifyEmail: (name: string, token: string): Mail => ({
    subject: 'Bitte bestätige deine E-Mail-Adresse',
    heading: `Hallo ${name}, fast geschafft!`,
    lines: ['Bitte bestätige kurz, dass diese E-Mail-Adresse zu deinem BringMove-Konto gehört.'],
    button: { label: 'E-Mail-Adresse bestätigen', url: link('/e-mail-bestaetigen/', token) },
    after: ['Der Link ist 48 Stunden gültig. Wenn du kein Konto bei BringMove angelegt hast, kannst du diese E-Mail ignorieren.'],
  }),
  passwordReset: (name: string, token: string): Mail => ({
    subject: 'Dein Link zum Zurücksetzen des Passworts',
    heading: `Hallo ${name}`,
    lines: ['Du hast angefragt, dein Passwort für BringMove zurückzusetzen. Über den Button legst du ein neues fest.'],
    button: { label: 'Neues Passwort festlegen', url: link('/passwort-zuruecksetzen/', token) },
    after: ['Der Link ist 60 Minuten gültig und funktioniert nur einmal. Wenn du das nicht warst, ignoriere diese E-Mail – dein Passwort bleibt unverändert.'],
  }),
  passwordChanged: (name: string): Mail => ({
    subject: 'Dein Passwort wurde geändert',
    heading: `Hallo ${name}`,
    lines: ['Das Passwort für dein BringMove-Konto wurde gerade geändert. Aus Sicherheitsgründen wurdest du auf deinen anderen Geräten abgemeldet.', 'Warst du das nicht? Dann setze dein Passwort sofort über „Passwort vergessen“ in der App zurück und melde dich beim Support.'],
  }),
  emailChangedNotice: (name: string, newEmail: string): Mail => ({
    subject: 'Deine E-Mail-Adresse wurde geändert',
    heading: `Hallo ${name}`,
    lines: [`Die E-Mail-Adresse deines BringMove-Kontos wurde auf ${newEmail} geändert.`, 'Warst du das nicht? Dann melde dich bitte umgehend beim Support in der App.'],
  }),
  waitlistConfirm: (role: 'driver' | 'customer' | 'company', name: string, token: string, wid: string): Mail => ({
    subject: role === 'driver' ? 'Bitte bestätige deine Anmeldung als Fahrer' : role === 'company' ? 'Bitte bestätige die Anmeldung deines Unternehmens' : 'Bitte bestätige deine Anmeldung',
    heading: name ? `Hallo ${name}, nur noch ein Klick` : 'Nur noch ein Klick',
    lines: [role === 'driver'
      ? 'Danke für dein Interesse, als Fahrer bei BringMove mitzumachen. Bitte bestätige deine Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald die Fahrer-Registrierung in der App startet.'
      : role === 'company'
        ? 'Danke für das Interesse deines Unternehmens an BringMove. Bitte bestätige die Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald sich Transportunternehmen in der App registrieren können.'
        : 'Danke für dein Interesse an BringMove. Bitte bestätige deine Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald du die App in deiner Region nutzen kannst.'],
    button: { label: 'Anmeldung bestätigen', url: link('/warteliste-bestaetigen/', token) },
    after: ['Ohne Bestätigung schreiben wir dir nicht. Wenn du dich nicht angemeldet hast, ignoriere diese E-Mail einfach.'],
    marketing: { unsubscribeUrl: link('/abmelden/', unsubscribeToken(wid)) },
  }),
  launch: (role: 'driver' | 'customer' | 'company', name: string, wid: string): Mail => ({
    subject: role === 'driver' ? 'Die Fahrer-Registrierung bei BringMove ist offen' : role === 'company' ? 'Transportunternehmen können sich jetzt bei BringMove registrieren' : 'BringMove ist da',
    heading: name ? `Hallo ${name}, es geht los!` : 'Es geht los!',
    lines: [role === 'driver'
      ? 'Die BringMove-App ist verfügbar. Lade sie herunter, registriere dich als Fahrer und übernimm nach der Prüfung deine ersten Aufträge in Darmstadt und Umgebung.'
      : role === 'company'
        ? 'Die BringMove-App ist verfügbar. Registriere dein Unternehmen in der App „Als Transportunternehmen“ und übernimm nach der Prüfung deiner Firmendaten Aufträge in Darmstadt und Umgebung.'
        : 'Die BringMove-App ist verfügbar. Lade sie herunter und lass dir deinen nächsten Einkauf von einem Fahrer aus der Region bringen.'],
    button: { label: 'Zur App', url: `${config.websiteUrl}/${role === 'customer' ? '#app' : 'fahrer/#anmelden'}` },
    marketing: { unsubscribeUrl: link('/abmelden/', unsubscribeToken(wid)) },
  }),
};

/* ---------------- E-Mails zu App-Ereignissen ----------------
 * Wichtige Ereignisse kommen zusätzlich zur Push-Nachricht per E-Mail (z. B. wenn die App nicht installiert ist).
 * Sicherheits- und Statusmeldungen (important) immer, alle anderen nur, wenn „Updates“ und E-Mails nicht abbestellt sind. */
const EVENT_MAIL: Record<string, { preheader?: (b: string) => string; warn?: boolean; after?: string }> = {
  offer_accepted: { after: 'Die genaue Abholadresse und den Ablauf findest du in der App unter „Meine Fahrt“.' },
  cancelled: {}, driver_cancelled: {}, code_locked: { warn: true },
  delivered: { after: 'Den Beleg findest du in der App beim Auftrag.' },
  verified: {}, rejected: {}, suspended: { warn: true }, identity_ok: {}, identity_rejected: {}, selfie_due: {},
  payout_paid: {}, payout_failed: { warn: true }, payout_account: { warn: true },
  case_question: { after: 'Antworte direkt in der App beim Fall – so landet deine Antwort beim richtigen Ansprechpartner.' }, case_closed: {},
};
const euro = (c: number | null | undefined) => c == null ? '–' : (c / 100).toFixed(2).replace('.', ',') + ' €';
const isoToDe = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export function eventMail(type: string, title: string, body: string, orderId?: string | null, forUserId?: string): Mail | null {
  const cfg = EVENT_MAIL[type];
  if (!cfg) return null;
  const o = orderId ? one('SELECT title, pickup_district, drop_district, win_date, win_slot, price_cents, service_cents, customer_id FROM orders WHERE id = ?', orderId) : null;
  // Kunde sieht den Endpreis inkl. Servicepauschale (pricing.ts), Anbieter seinen Preis
  const shown = o && o.price_cents != null ? (forUserId && forUserId === o.customer_id ? orderCustomerCents(o) : o.price_cents) : null;
  const details: [string, string][] = o ? [['Auftrag', o.title], ['Strecke', `${o.pickup_district} → ${o.drop_district}`], ['Termin', `${isoToDe(o.win_date)}, ${o.win_slot} Uhr`], ...(shown != null ? [['Preis', euro(shown)] as [string, string]] : [])] : [];
  return {
    subject: title, heading: title, preheader: body, lines: cfg.warn ? [] : [body],
    ...(cfg.warn ? { note: { tone: 'warn' as const, text: body } } : {}),
    details,
    after: [cfg.after ?? 'Alle Details findest du in der BringMove-App.'],
  };
}

export function notifyEmail(userId: string, n: { type: string; title: string; body: string; important?: boolean; orderId?: string | null }) {
  if (!EVENT_MAIL[n.type]) return;
  const u = one('SELECT email, settings, deleted_at FROM users WHERE id = ?', userId);
  if (!u || u.deleted_at) return;
  const s = JSON.parse(u.settings || '{}');
  if (!n.important && (s.updates === false || s.emails === false)) return;
  const mail = eventMail(n.type, n.title, n.body, n.orderId, userId);
  if (mail) void sendSafe(u.email, 'event', mail);
}

/* ---------------- Sammel-E-Mail statt Push (Roadmap P2: E-Mail als Fallback) ----------------
 * Wer keine Push-Mitteilungen bekommt (Web-App, Push nicht erlaubt), verpasst sonst alles, was nur in der App
 * steht (neue Angebote, Nachrichten, Treffer für Suchaufträge …). Job „email.digest“ (alle 10 Min.):
 * ungelesene Benachrichtigungen, die älter als 15 Minuten sind und noch keine eigene E-Mail hatten, gehen als
 * eine Sammel-E-Mail raus – höchstens alle 3 Stunden je Konto. Abschaltbar unter Benachrichtigungen → „E-Mails“
 * (wichtige Meldungen kommen weiter einzeln, siehe EVENT_MAIL). Wer Push hat, bekommt keine Sammel-E-Mail. */
export const DIGEST_DELAY = 15 * 60_000, DIGEST_GAP = 3 * 3600_000, DIGEST_MAX_AGE = 2 * 86400_000;
const DIGEST_MAX_LINES = 8;
export function sendDigests() {
  const t = now();
  const pending = all(`SELECT * FROM notifications WHERE emailed_at IS NULL AND created_at < ? ORDER BY created_at`, t - DIGEST_DELAY);
  const byUser = new Map<string, typeof pending>();
  for (const n of pending) { const l = byUser.get(n.user_id) ?? []; l.push(n); byUser.set(n.user_id, l); }
  let sent = 0;
  for (const [uid, list] of byUser) {
    const done = (rows: typeof list) => { for (const n of rows) run('UPDATE notifications SET emailed_at = ? WHERE id = ?', t, n.id); };
    const u = one('SELECT email, settings, deleted_at, blocked_at FROM users WHERE id = ?', uid);
    const s = JSON.parse(u?.settings || '{}');
    const hasPush = !!one('SELECT 1 FROM push_tokens WHERE user_id = ?', uid);
    // Schon gelesen, zu alt, schon einzeln verschickt (EVENT_MAIL) oder nicht erwünscht → nur abhaken
    const wanted = list.filter(n => !n.read && t - n.created_at < DIGEST_MAX_AGE && !(EVENT_MAIL[n.type] && (n.important || (s.updates !== false && s.emails !== false)))
      && (n.important || s.updates !== false));
    if (!u || u.deleted_at || u.blocked_at || hasPush || s.emails === false || !wanted.length) { done(list); continue; }
    if (one('SELECT 1 FROM email_outbox WHERE to_email = ? AND template = ? AND created_at > ?', u.email, 'digest', t - DIGEST_GAP)) continue; // später gebündelt
    const shown = wanted.slice(-DIGEST_MAX_LINES).reverse();
    const more = wanted.length - shown.length;
    void sendSafe(u.email, 'digest', {
      subject: wanted.length === 1 ? wanted[0].title : `${wanted.length} neue Benachrichtigungen bei BringMove`,
      heading: wanted.length === 1 ? 'Neu bei BringMove' : `${wanted.length} neue Benachrichtigungen`,
      preheader: wanted[wanted.length - 1].title,
      lines: ['Das ist passiert, seit du zuletzt in der App warst:'],
      details: shown.map(n => [n.title, n.body] as [string, string]),
      button: { label: 'BringMove öffnen', url: `${config.publicUrl}/app/notifications` },
      after: [...(more > 0 ? [`… und ${more} weitere in der App.`] : []), 'Du bekommst diese Zusammenfassung, weil auf deinem Gerät keine Push-Mitteilungen aktiv sind. Abbestellen: Profil → Benachrichtigungen → „Zusammenfassung per E-Mail“.'],
    });
    done(list); sent++;
  }
  return sent;
}

/* ---------------- Versand ---------------- */
export async function sendEmail(to: string, template: keyof typeof templates | 'event' | 'digest', mail: Mail) {
  const { subject, html, text } = render(mail);
  const useBrevo = config.email.provider === 'brevo' && config.email.brevoKey && config.email.fromAddress;
  let status = useBrevo ? 'queued' : 'dev-outbox';
  if (useBrevo) {
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': config.email.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: config.email.fromName, email: config.email.fromAddress }, to: [{ email: to }], subject, htmlContent: html, textContent: text,
          ...(config.email.replyTo ? { replyTo: { email: config.email.replyTo } } : {}),
          ...(mail.marketing ? { headers: { 'List-Unsubscribe': `<${mail.marketing.unsubscribeUrl}>` } } : {}) }),
      });
      status = res.ok ? 'sent' : `error ${res.status}`;
    } catch (e) { status = 'error ' + (e as Error).message; }
  } else if (config.dev && !process.env.NODE_TEST_CONTEXT) {
    console.log(`[E-Mail an ${to}] ${subject}\n${text}\n`);
  }
  // Inhalt (mit Einmal-Links) nur im Entwicklungsmodus speichern – in Produktion nur Metadaten
  run('INSERT INTO email_outbox (to_email, template, subject, body_text, status, created_at) VALUES (?,?,?,?,?,?)',
    to, template, subject, config.dev ? text : null, status, now());
  return status;
}
/** Versand, der eine Anfrage nie scheitern lässt (Fehler stehen im Postausgang) */
export const sendSafe = (to: string, template: keyof typeof templates | 'event' | 'digest', mail: Mail) => sendEmail(to, template, mail).catch(() => 'error');

/* ---------------- Drosselung (pro Client und Adresse, in der DB: ratelimit.ts) ---------------- */
const throttle = (key: string, limit: number, windowMs: number) => rlThrottle('mail:' + key, limit, windowMs);
export const resetEmailThrottle = () => clearAllHits();

/* ---------------- Hooks für bestehende Abläufe ---------------- */
export function sendVerification(userId: string) {
  const u = one('SELECT id, email, first_name, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', userId);
  if (!u || u.email_verified) return;
  const token = createToken('verify_email', { userId: u.id, ref: u.email });
  lastVerifyToken.set(u.id, token);
  return sendSafe(u.email, 'verifyEmail', templates.verifyEmail(u.first_name, token));
}
/** Nur Entwicklung ohne Mail-Anbieter (wie der SMS-Code): Bestätigungslink direkt in der App anbieten */
const lastVerifyToken = new Map<string, string>();
export const devMailOnly = () => config.dev && !(config.email.provider === 'brevo' && config.email.brevoKey && config.email.fromAddress);
/** Nach Änderung der E-Mail-Adresse: neue Adresse bestätigen, alte informieren */
export function onEmailChanged(userId: string, oldEmail: string) {
  const u = one('SELECT first_name, email FROM users WHERE id = ?', userId)!;
  run('UPDATE users SET email_verified = 0 WHERE id = ?', userId);
  sendSafe(oldEmail, 'emailChangedNotice', templates.emailChangedNotice(u.first_name, u.email));
  return sendVerification(userId);
}
export function onPasswordChanged(userId: string) {
  const u = one('SELECT first_name, email FROM users WHERE id = ?', userId);
  if (u) return sendSafe(u.email, 'passwordChanged', templates.passwordChanged(u.first_name));
}

/* ---------------- Endpunkte ---------------- */
export function registerEmailRoutes(app: FastifyInstance) {
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;

  app.post('/api/auth/password/forgot', async req => {
    const email = str(B(req), 'email', { max: 160 }).toLowerCase();
    if (!isEmail(email)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse ein.');
    throttle('ip:' + req.ip, 10, 15 * 60_000);
    throttle('forgot:' + email, 3, 15 * 60_000);
    const u = one('SELECT id, email, first_name FROM users WHERE email = ? AND deleted_at IS NULL', email);
    // nicht abwarten: gleiche Antwortzeit, ob es das Konto gibt oder nicht
    if (u) void sendSafe(u.email, 'passwordReset', templates.passwordReset(u.first_name, createToken('password_reset', { userId: u.id })));
    // gleiche Antwort, ob es das Konto gibt oder nicht
    return { ok: true };
  });

  app.post('/api/auth/password/reset', async req => {
    const b = B(req);
    throttle('ip:' + req.ip, 20, 15 * 60_000);
    const pw = str(b, 'password', { max: 200 }); strongPassword(pw);
    const t = consumeToken('password_reset', b.token);
    const u = one('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL', t.user_id) ?? fail(400, 'invalid_token', 'Der Link ist ungültig.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u!.id);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', u!.id);
    // Wer den Link aus dem Postfach nutzt, beweist damit auch die E-Mail-Adresse
    run('UPDATE users SET email_verified = 1 WHERE id = ?', u!.id);
    await onPasswordChanged(u!.id);
    return { ok: true };
  });

  app.post('/api/me/email/send-verification', async req => {
    const a = requireAuth(req);
    throttle('verify:' + a.userId, 5, 60 * 60_000);
    const u = one('SELECT email_verified FROM users WHERE id = ?', a.userId)!;
    if (u.email_verified) return { ok: true, alreadyVerified: true };
    await sendVerification(a.userId);
    return { ok: true, ...(devMailOnly() && lastVerifyToken.get(a.userId) ? { devToken: lastVerifyToken.get(a.userId) } : {}) };
  });

  app.post('/api/auth/email/verify', async req => {
    throttle('ip:' + req.ip, 30, 15 * 60_000);
    const t = consumeToken('verify_email', B(req).token);
    const u = one('SELECT id, email FROM users WHERE id = ? AND deleted_at IS NULL', t.user_id);
    // Link gilt nur für die Adresse, an die er geschickt wurde
    if (!u || u.email.toLowerCase() !== String(t.ref).toLowerCase()) fail(400, 'invalid_token', 'Dieser Link gehört zu einer älteren E-Mail-Adresse.');
    run('UPDATE users SET email_verified = 1 WHERE id = ?', u!.id);
    return { ok: true, email: u!.email };
  });

  /* Postausgang (Entwicklung/Support) */
  app.get('/api/admin/emails', async req => { requireAdmin(req); return all('SELECT * FROM email_outbox ORDER BY id DESC LIMIT 50'); });
}
