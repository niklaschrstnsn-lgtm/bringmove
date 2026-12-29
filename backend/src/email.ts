/* E-Mail-Versand: Vorlagen, Einmal-Links und Endpunkte
 *
 * Versand: Ohne Anbieter-Konfiguration landen Mails im Postausgang (Tabelle email_outbox, GET /api/admin/emails)
 * und – im Entwicklungsmodus – in der Konsole. Für den Live-Betrieb EMAIL_PROVIDER=brevo + BREVO_API_KEY setzen.
 *
 * Links in den Mails zeigen auf Seiten der Website (WEBSITE_URL), die den Token an die API schicken:
 *   /e-mail-bestaetigen/?token=…        → POST /api/auth/email/verify (mit WEBAPP_DIR: /app/email-confirm?token=…)
 *   /passwort-zuruecksetzen/?token=…    → POST /api/auth/password/reset (mit WEBAPP_DIR: /app/reset?token=…, danach direkt angemeldet)
 *   /warteliste-bestaetigen/?token=…    → POST /api/waitlist/confirm
 *   /abmelden/?token=…                  → POST /api/waitlist/unsubscribe
 *   /console/#/neues-passwort?token=…   → POST /api/staff/password/reset (Konsole, staff.ts; Token steht hinter #, landet nicht im Server-Log)
 *
 * Tokens werden nur als HMAC gespeichert, sind zweckgebunden, laufen ab und gelten genau einmal.
 */
import type { FastifyInstance } from 'fastify';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { throttle as rlThrottle, clearAllHits } from './ratelimit.ts';
import { config } from './config.ts';
import { isShopAccount } from './shopaccount.ts';
import { appBase, shopBase } from './hosts.ts';
import { one, run, all, id, now } from './db.ts';
import { orderCustomerCents } from './pricing.ts';
import { fail, str, isEmail, strongPassword } from './domain.ts';
import { hashCode, hashPassword, requireAuth, requireAdmin } from './auth.ts';

/* ---------------- Einmal-Links ---------------- */
export type TokenPurpose = 'verify_email' | 'password_reset' | 'waitlist_confirm' | 'staff_password_reset';
const TTL: Record<TokenPurpose, number> = { verify_email: 48 * 3600_000, password_reset: 60 * 60_000, waitlist_confirm: 7 * 24 * 3600_000, staff_password_reset: 30 * 60_000 };

export function createToken(purpose: TokenPurpose, opts: { userId?: string | null; ref?: string | null } = {}) {
  const raw = randomBytes(32).toString('base64url');
  // ältere, unbenutzte Links desselben Zwecks werden ungültig
  // (Bestätigungslinks bleiben gültig – sonst „verbraucht“ eine zweite Mail den Link aus der ersten)
  if (opts.userId && purpose !== 'verify_email') run('UPDATE email_tokens SET used_at = ? WHERE purpose = ? AND user_id = ? AND used_at IS NULL', now(), purpose, opts.userId);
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

export type Tone = 'blue' | 'green' | 'orange' | 'red';
export type Mail = {
  subject: string; heading: string; lines: string[];
  /** Vorname für die Anrede „Hallo Lea!“ – immer mitgeben, wenn er bekannt ist (greetName prüft ihn) */
  name?: string | null;
  /** Kurzvorschau im Posteingang (unter dem Betreff) */
  preheader?: string;
  /** Kleine Statuszeile über der Überschrift, z. B. „Auftrag bestätigt“ */
  kicker?: string;
  /** Farbe von Statuszeile, Symbol und Akzentleiste */
  tone?: Tone;
  /** Symbol im Kreis neben der Statuszeile (ein Zeichen) */
  icon?: string;
  /** Übersicht als Tabelle, z. B. Auftrag, Zeitfenster, Preis */
  details?: [string, string][];
  /** Hervorgehobener Hinweis (z. B. Sicherheit) */
  note?: { tone: 'info' | 'warn'; text: string };
  /** Nummerierte nächste Schritte */
  steps?: string[];
  button?: { label: string; url: string };
  /** Zweiter, schlichter Link unter dem Button */
  secondary?: { label: string; url: string };
  after?: string[]; marketing?: { unsubscribeUrl: string };
  /** Kasten „Fragen? Hilfe in der App“ (Standard: an) */
  help?: boolean;
  /** Eigener Satz in der Fußzeile, z. B. für Empfänger ohne Konto (Standard: „… zu deinem BringMove-Konto gehört“) */
  footer?: string;
};

/* Farben wie in der App (app/src/lib/theme.ts) */
const B = { blue: '#1353D4', navy: '#0A1E5C', ink: '#1B2443', muted: '#4F5B7D', line: '#E3E8F3', soft: '#EDF2FE', bg: '#F2F5FB', orangeBg: '#FDEEE3', orange: '#9A4410' };
/** Kopf-, Fußbild und Strich (website/scripts/generate-mail-images.mjs). Bilder werden ein Jahr gespeichert: nach Änderungen neuer Name. */
export const MAIL_IMAGES = { head: 'kopf-1.png', foot: 'fuss-1.png', swoosh: 'strich-1.png' };
const TONES: Record<Tone, { fg: string; bg: string }> = {
  blue: { fg: '#1353D4', bg: '#E8EFFE' },
  green: { fg: '#0E7A43', bg: '#E3F6EC' },
  orange: { fg: '#9A4410', bg: '#FDEEE3' },
  red: { fg: '#B42318', bg: '#FDE8E7' },
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Helvetica,Arial,sans-serif";

/** Vorname für die Anrede. Was wie Adresse, Link oder Werbung aussieht, wird nicht verschickt (fremde Empfänger, falsche Registrierung). */
export function greetName(raw?: string | null) {
  const n = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 40 || /[0-9:/@<>\\]|\S\.\S/.test(n)) return '';
  return n[0].toUpperCase() + n.slice(1);
}

function render(m: Mail) {
  const name = greetName(m.name);
  const hello = name ? `Hallo ${name}!` : 'Hallo!';
  const tone = TONES[m.tone ?? 'blue'];
  // Markenname im Text blau (nicht in Zusammensetzungen wie „BringMove-Konto“)
  const brand = (t: string) => esc(t).replace(/BringMove(?![-\w])/, `<b style="color:${B.blue}">BringMove</b>`);
  const p = (t: string) => `<p style="margin:0 0 14px;font:17px/1.6 ${FONT};color:${B.ink}">${brand(t)}</p>`;
  const year = new Date(now()).getFullYear();
  const footer = [config.email.footerAddress || 'BringMove · Darmstadt'];
  const links = [['Hilfe', `${config.websiteUrl}/kontakt/`], ['Datenschutz', `${config.websiteUrl}/datenschutz/`], ['Impressum', `${config.websiteUrl}/impressum/`]];
  const pic = (f: string, w: number, h: number, alt: string, style = '') => `<img src="${esc(`${config.email.imageUrl || `${config.websiteUrl}/assets/img/mail`}/${f}`)}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;outline:none;${style}">`;
  const kicker = m.kicker ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr>
${m.icon ? `<td width="34" height="34" align="center" style="width:34px;height:34px;background:${tone.bg};border-radius:17px;font:700 17px/34px ${FONT};color:${tone.fg}">${esc(m.icon)}</td><td style="width:10px">&nbsp;</td>` : ''}
<td style="background:${tone.bg};border-radius:99px;padding:7px 13px;font:700 13px/1 ${FONT};color:${tone.fg};letter-spacing:.2px">${esc(m.kicker)}</td></tr></table>` : '';
  const details = m.details?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:${B.bg};border:1px solid ${B.line};border-radius:14px;border-collapse:separate">
${m.details.map(([k, v], i) => `<tr><td class="bm-k" style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ''}font:14px/1.4 ${FONT};color:${B.muted};width:40%;vertical-align:top">${esc(k)}</td><td class="bm-v" style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ''}font:600 14px/1.4 ${FONT};color:${B.navy};text-align:right;vertical-align:top">${esc(v)}</td></tr>`).join('\n')}
</table>` : '';
  const note = m.note ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:${m.note.tone === 'warn' ? B.orangeBg : B.soft};border-left:4px solid ${m.note.tone === 'warn' ? '#E8772E' : B.blue};border-radius:10px;padding:14px 16px;font:15px/1.5 ${FONT};color:${m.note.tone === 'warn' ? B.orange : B.navy}">${esc(m.note.text)}</td></tr></table>` : '';
  const steps = m.steps?.length ? `<p style="margin:6px 0 10px;font:700 15px/1.4 ${FONT};color:${B.navy}">So geht es weiter</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">
${m.steps.map((t, i) => `<tr><td width="28" valign="top" style="width:28px;padding:0 0 10px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="22" height="22" align="center" style="width:22px;height:22px;background:${B.soft};border-radius:11px;font:700 12px/22px ${FONT};color:${B.blue}">${i + 1}</td></tr></table></td><td valign="top" style="padding:1px 0 10px 8px;font:15px/1.5 ${FONT};color:${B.ink}">${esc(t)}</td></tr>`).join('\n')}
</table>` : '';
  const button = m.button ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" class="bm-btn" style="margin:14px auto ${m.secondary ? 12 : 26}px"><tr><td align="center" style="background:${B.blue};border-radius:99px"><a href="${esc(m.button.url)}" style="display:inline-block;padding:18px 34px;font:700 17px/1.2 ${FONT};color:#ffffff;text-decoration:none;border-radius:99px">${esc(m.button.label)}&nbsp;&nbsp;&rarr;</a></td></tr></table>` : '';
  const secondary = m.secondary ? `<p style="margin:0 0 24px;text-align:center;font:600 15px/1.5 ${FONT}"><a href="${esc(m.secondary.url)}" style="color:${B.blue};text-decoration:none">${esc(m.secondary.label)} &rsaquo;</a></p>` : '';
  const fallback = m.button && m.button.url.includes('?token=') ? `<p style="margin:0 0 16px;font:12px/1.5 ${FONT};color:${B.muted}">Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:<br><a href="${esc(m.button.url)}" style="color:${B.blue};word-break:break-all">${esc(m.button.url)}</a></p>` : '';
  const help = m.help === false ? '' : `<p style="margin:0 0 14px;font:15px/1.55 ${FONT};color:${B.muted}"><b style="color:${B.navy}">Fragen?</b> In der App unter Profil &rarr; Hilfe erreichst du unser Team. Auf diese E-Mail bitte nicht antworten.</p>`;
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(m.subject)}</title>
<style>@media (max-width:620px){.bm-out{padding:0!important}.bm-card{border-radius:0!important;border:0!important}.bm-pad{padding-left:22px!important;padding-right:22px!important}.bm-h1{font-size:30px!important}.bm-btn{width:100%!important}.bm-btn td{display:block!important}.bm-btn a{display:block!important;text-align:center!important}.bm-k,.bm-v{display:block!important;width:auto!important;text-align:left!important}.bm-v{padding-top:0!important;border-top:0!important}}</style></head>
<body style="margin:0;padding:0;background:${B.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(`${name ? `${hello} ` : ''}${m.preheader || m.lines[0] || m.note?.text || m.heading}`)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B.bg}"><tr><td align="center" class="bm-out" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bm-card" style="max-width:600px;background:#ffffff;border:1px solid ${B.line};border-radius:24px;overflow:hidden;border-collapse:separate">
<tr><td style="background:#ffffff">${pic(MAIL_IMAGES.head, 600, 150, 'BringMove – Menschen verbinden. Dinge bewegen.', `width:100%;height:auto;font:800 22px/1.4 ${FONT};color:${B.navy}`)}</td></tr>
<tr><td style="padding:0 34px" class="bm-pad"><div style="border-top:1px solid #C9D6EE;font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:26px 34px 6px" class="bm-pad">
${kicker}<h1 class="bm-h1" style="margin:0 0 12px;font:800 36px/1.15 ${FONT};color:${B.navy};letter-spacing:-.6px">${esc(hello)}</h1>
<h2 style="margin:0 0 14px;font:700 20px/1.35 ${FONT};color:${B.navy};letter-spacing:-.2px">${esc(m.heading)}</h2>
${m.lines.map(p).join('')}
${details}${note}${steps}${button}${secondary}${fallback}
${(m.after || []).map(t => `<p style="margin:0 0 14px;font:15px/1.55 ${FONT};color:${B.muted}">${esc(t)}</p>`).join('')}
${help}
<p style="margin:22px 0 4px;font:17px/1.5 ${FONT};color:${B.ink}">Viele Grüße</p>
<p style="margin:0 0 6px;font:800 18px/1.4 ${FONT};color:${B.navy}">Dein BringMove-Team</p>
${pic(MAIL_IMAGES.swoosh, 140, 14, '')}
</td></tr>
<tr><td style="padding:22px 34px 0" class="bm-pad"><div style="border-top:1px solid #C9D6EE;padding-top:18px;text-align:center;font:13px/1.7 ${FONT};color:${B.muted}">
${links.map(([l, u]) => `<a href="${esc(u)}" style="color:${B.navy};font-weight:600;text-decoration:none">${l}</a>`).join(' &nbsp;·&nbsp; ')}<br>
${footer.map(esc).join('<br>')} · © ${year}<br>
${m.footer ? esc(m.footer) : m.marketing ? 'Du erhältst diese E-Mail, weil du dich für Neuigkeiten von BringMove angemeldet hast.' : 'Du erhältst diese E-Mail, weil sie zu deinem BringMove-Konto gehört.'}${m.marketing ? `<br><a href="${esc(m.marketing.unsubscribeUrl)}" style="color:${B.muted}">Vom Verteiler abmelden</a>` : ''}
</div></td></tr>
<tr><td style="background:#ffffff">${pic(MAIL_IMAGES.foot, 600, 200, '', 'width:100%;height:auto')}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [...(m.kicker ? [m.kicker.toUpperCase(), ''] : []), hello, '', m.heading, '', ...m.lines, ...(m.details?.length ? ['', ...m.details.map(([k, v]) => `${k}: ${v}`)] : []), ...(m.note ? ['', m.note.text] : []),
    ...(m.steps?.length ? ['', 'So geht es weiter:', ...m.steps.map((t, i) => `${i + 1}. ${t}`)] : []),
    ...(m.button ? ['', `${m.button.label}: ${m.button.url}`] : []), ...(m.secondary ? [`${m.secondary.label}: ${m.secondary.url}`] : []), ...(m.after?.length ? ['', ...m.after] : []),
    ...(m.help === false ? [] : ['', 'Fragen? In der App unter Profil → Hilfe erreichst du unser Team.']),
    '', 'Viele Grüße', 'Dein BringMove-Team', '', '—', ...footer, ...(m.marketing ? [`Abmelden: ${m.marketing.unsubscribeUrl}`] : [])].join('\n');
  return { subject: m.subject, html, text };
}
export const renderMail = render;

/** Uhrzeit für Sicherheits-Mails, z. B. „22.12.2026, 19:23 Uhr“ */
const berlinTime = () => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' }).format(now()) + ' Uhr';
/** Seite der Support-Konsole (wird vom Backend unter /console/ ausgeliefert) */
const consoleUrl = (hash: string) => `${config.publicUrl}/console/${hash}`;
/** Browser und Betriebssystem in Kurzform für die Anmelde-Mail – ohne IP-Adresse und ohne Versionsnummern */
export function deviceLabel(ua: unknown) {
  const s = typeof ua === 'string' ? ua.slice(0, 400) : '';
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Firefox\//.test(s) ? 'Firefox'
    : /Chrome\/|CriOS/.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : '';
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad|iPod/.test(s) ? 'iPhone/iPad' : /Windows/.test(s) ? 'Windows' : /Mac OS X|Macintosh/.test(s) ? 'Mac'
    : /CrOS/.test(s) ? 'ChromeOS' : /Linux/.test(s) ? 'Linux' : '';
  return browser && os ? `${browser} auf ${os}` : browser || os || 'Unbekanntes Gerät';
}

/** Geschäfte haben am PC ihre eigene Adresse (/laden, app.ts), alle anderen die App */
const baseOf = (uid: string) => (config.local && isShopAccount(uid) ? shopBase() : appBase());

export const templates = {
  verifyEmail: (name: string, token: string, base = appBase()): Mail => ({
    subject: 'Bitte bestätige deine E-Mail-Adresse',
    name, heading: 'Fast geschafft!', kicker: 'Konto', tone: 'blue', icon: '✉',
    lines: ['Bitte bestätige kurz, dass diese E-Mail-Adresse zu deinem BringMove-Konto gehört.'],
    // Mit Web-App führt der Link direkt in die App (Bestätigung + weiter ins Profil), sonst auf die Website-Seite
    button: { label: 'E-Mail-Adresse bestätigen', url: config.webAppDir ? `${base}/email-confirm?token=${encodeURIComponent(token)}` : link('/e-mail-bestaetigen/', token) },
    after: ['Der Link ist 48 Stunden gültig. Wenn du kein Konto bei BringMove angelegt hast, kannst du diese E-Mail ignorieren.'],
  }),
  passwordReset: (name: string, token: string, base = appBase()): Mail => ({
    subject: 'Dein Link zum Zurücksetzen des Passworts',
    name, heading: 'Leg dein neues Passwort fest', kicker: 'Passwort zurücksetzen', tone: 'blue', icon: '🔑',
    lines: ['Du hast angefragt, dein Passwort für BringMove zurückzusetzen. Über den Button legst du ein neues fest.'],
    button: { label: 'Neues Passwort festlegen', url: config.webAppDir ? `${base}/reset?token=${encodeURIComponent(token)}` : link('/passwort-zuruecksetzen/', token) },
    after: ['Der Link ist 60 Minuten gültig und funktioniert nur einmal. Wenn du das nicht warst, ignoriere diese E-Mail – dein Passwort bleibt unverändert.'],
  }),
  passwordChanged: (name: string): Mail => ({
    subject: 'Dein Passwort wurde geändert',
    name, heading: 'Dein Passwort wurde geändert', kicker: 'Sicherheit', tone: 'orange', icon: '!',
    lines: ['Das Passwort für dein BringMove-Konto wurde gerade geändert. Aus Sicherheitsgründen wurdest du auf deinen anderen Geräten abgemeldet.'],
    details: [['Wann', new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' }).format(now()) + ' Uhr']],
    note: { tone: 'warn', text: 'Warst du das nicht? Dann setze dein Passwort sofort über „Passwort vergessen“ zurück und melde dich beim Support.' },
    button: { label: 'Passwort zurücksetzen', url: `${appBase()}/forgot` },
  }),
  /* ----- Support-Konsole (staff.ts) ----- */
  staffPasswordReset: (name: string, token: string): Mail => ({
    subject: 'Passwort für die BringMove-Konsole zurücksetzen',
    name, heading: 'Neues Konsolen-Passwort festlegen', kicker: 'Konsole · Passwort', tone: 'blue', icon: '🔑', help: false,
    preheader: 'Der Link ist 30 Minuten gültig und funktioniert nur einmal.',
    lines: ['Für deinen Zugang zur BringMove-Konsole wurde ein neues Passwort angefragt. Über den Button legst du es fest.'],
    button: { label: 'Neues Passwort festlegen', url: consoleUrl(`#/neues-passwort?token=${encodeURIComponent(token)}`) },
    note: { tone: 'info', text: 'Deine Zwei-Faktor-Anmeldung bleibt eingeschaltet: Beim nächsten Login brauchst du weiterhin den Code aus deiner Authenticator-App.' },
    after: ['Der Link ist 30 Minuten gültig und funktioniert nur einmal. Wenn du das nicht warst, ignoriere diese E-Mail – dein Passwort bleibt unverändert.'],
  }),
  staffPasswordChanged: (name: string): Mail => ({
    subject: 'Dein Konsolen-Passwort wurde geändert',
    name, heading: 'Dein Konsolen-Passwort wurde geändert', kicker: 'Konsole · Sicherheit', tone: 'orange', icon: '!', help: false,
    lines: ['Das Passwort für deinen Zugang zur BringMove-Konsole wurde über den Link aus der E-Mail neu festgelegt. Alle offenen Sitzungen wurden abgemeldet.'],
    details: [['Wann', berlinTime()]],
    note: { tone: 'warn', text: 'Warst du das nicht? Dann setze dein Passwort sofort erneut zurück und informiere einen weiteren Inhaber.' },
    button: { label: 'Passwort erneut zurücksetzen', url: consoleUrl('#/passwort-vergessen') },
  }),
  staffLoginNotice: (name: string, method: string, device: string): Mail => ({
    subject: 'Neue Anmeldung in der BringMove-Konsole',
    name, heading: 'Neue Anmeldung in der Konsole', kicker: 'Konsole · Anmeldung', tone: 'blue', icon: '✓', help: false,
    preheader: `${berlinTime()} · ${device}`,
    lines: ['Mit deinem Zugang hat sich gerade jemand in der BringMove-Konsole angemeldet.'],
    details: [['Wann', berlinTime()], ['Wie', method], ['Gerät', device]],
    note: { tone: 'warn', text: 'Warst du das nicht? Dann ändere sofort dein Passwort und informiere einen weiteren Inhaber.' },
    button: { label: 'Das war ich nicht – Passwort ändern', url: consoleUrl('#/passwort-vergessen') },
    after: ['Diese Hinweis-Mail kommt nach jeder Anmeldung in der Konsole. Warst du es selbst, musst du nichts tun.'],
  }),
  staffHandover: (name: string, topic: string, urgent: boolean): Mail => ({
    subject: urgent ? 'Dringend: Jemand wartet im Support-Chat' : 'Jemand wartet im Support-Chat',
    name, heading: urgent ? 'Dringende Anfrage im Support-Chat' : 'Neue Anfrage im Support-Chat', kicker: 'Konsole · Support', tone: urgent ? 'red' : 'blue', icon: '!', help: false,
    lines: ['Der Support-Assistent hat eine Unterhaltung an das Team übergeben. In der Konsole steht sie ganz oben.'],
    details: [['Thema', topic], ['Wann', berlinTime()]],
    button: { label: 'Support-Chat öffnen', url: consoleUrl('#/chats') },
    after: ['Diese Mail kommt höchstens alle 15 Minuten, auch wenn mehrere Leute warten.'],
  }),
  teamNews: (name: string, items: string[], urgent: boolean): Mail => ({
    subject: urgent ? 'Dringend: Neue Meldung in der Konsole' : `Zu prüfen: ${items.join(', ')}`,
    name, heading: urgent ? 'Bitte schau bald in die Konsole' : 'Es gibt etwas zu prüfen', kicker: 'Konsole', tone: urgent ? 'red' : 'blue', icon: '!', help: false,
    lines: [`Neu in der Konsole: ${items.join(', ')}.`, ...(urgent ? ['Darunter ist eine Meldung, die nach Betrug oder Gefahr klingt.'] : [])],
    button: { label: 'Cockpit öffnen', url: consoleUrl('#/cockpit') },
    after: ['Diese Mail kommt höchstens einmal in der Stunde, bei dringenden Meldungen sofort.'],
  }),
  emailChangedNotice: (name: string, newEmail: string): Mail => ({
    subject: 'Deine E-Mail-Adresse wurde geändert',
    name, heading: 'Deine E-Mail-Adresse wurde geändert', kicker: 'Sicherheit', tone: 'orange', icon: '!',
    lines: ['Die E-Mail-Adresse deines BringMove-Kontos wurde geändert. Diese Nachricht geht an deine bisherige Adresse.'],
    details: [['Neue Adresse', newEmail]],
    note: { tone: 'warn', text: 'Warst du das nicht? Dann melde dich bitte umgehend beim Support – wir sperren dein Konto, bis alles geklärt ist.' },
  }),
  waitlistConfirm: (role: 'driver' | 'customer' | 'company' | 'market' | 'shop', name: string, token: string, wid: string): Mail => ({
    subject: role === 'driver' ? 'Bitte bestätige deine Anmeldung als Kurier' : role === 'company' ? 'Bitte bestätige die Anmeldung deines Unternehmens' : role === 'shop' ? 'Bitte bestätige die Anmeldung deines Geschäfts' : 'Bitte bestätige deine Anmeldung',
    name, heading: 'Nur noch ein Klick', kicker: 'Warteliste', tone: 'blue', icon: '✉', help: false,
    lines: [role === 'driver'
      ? 'Danke für dein Interesse, als Kurier bei BringMove mitzumachen. Bitte bestätige deine Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald die Kurier-Registrierung in der App startet.'
      : role === 'company'
        ? 'Danke für das Interesse deines Unternehmens an BringMove. Bitte bestätige die Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald sich Transportunternehmen in der App registrieren können.'
        : role === 'shop'
          ? 'Danke für das Interesse deines Geschäfts an BringMove. Bitte bestätige die Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald sich Geschäfte aus deiner Region anmelden können.'
        : role === 'market'
          ? 'Danke für dein Interesse am BringMove-Marktplatz. Bitte bestätige deine Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald du in deiner Region kaufen und verkaufen kannst.'
          : 'Danke für dein Interesse an BringMove. Bitte bestätige deine Anmeldung – dann sagen wir dir per E-Mail Bescheid, sobald du die App in deiner Region nutzen kannst.'],
    button: { label: 'Anmeldung bestätigen', url: link('/warteliste-bestaetigen/', token) },
    after: ['Ohne Bestätigung schreiben wir dir nicht. Wenn du dich nicht angemeldet hast, ignoriere diese E-Mail einfach.'],
    marketing: { unsubscribeUrl: link('/abmelden/', unsubscribeToken(wid)) },
  }),
  launch: (role: 'driver' | 'customer' | 'company' | 'market' | 'shop', name: string, wid: string): Mail => ({
    subject: role === 'driver' ? 'Die Kurier-Registrierung bei BringMove ist offen' : role === 'company' ? 'Transportunternehmen können sich jetzt bei BringMove registrieren' : role === 'market' ? 'Der BringMove-Marktplatz ist da' : role === 'shop' ? 'Du kannst dein Geschäft jetzt bei BringMove eintragen' : 'BringMove ist da',
    name, heading: 'Es geht los!', kicker: 'BringMove ist da', tone: 'green', icon: '★', help: false,
    steps: role === 'customer'
      ? ['App öffnen und kostenlos registrieren.', 'Gegenstand, Abholung und Lieferadresse eingeben.', 'Angebote von Kurieren aus deiner Region vergleichen und eines annehmen.']
      : role === 'shop'
        ? ['Als Geschäft kostenlos registrieren, direkt im Browser.', 'Branche wählen, Texte, Fotos und Impressum eintragen.', 'Nach unserer Prüfung ist deine Seite online.']
      : role === 'market'
        ? ['App öffnen und kostenlos registrieren.', 'Im Marktplatz stöbern oder einen Artikel mit Fotos einstellen.', 'Beim Kauf die Lieferung durch einen BringMove-Kurier gleich mitbuchen.']
      : ['App öffnen und registrieren.', role === 'company' ? 'Firmendaten und Nachweise einreichen.' : 'Ausweis und Live-Selfie einreichen, mit Auto auch das Fahrzeug angeben.', 'Nach der Prüfung online gehen und Angebote abgeben.'],
    lines: [role === 'driver'
      ? 'Die BringMove-App ist verfügbar. Registriere dich als Kurier und übernimm nach der Prüfung deine ersten Aufträge in deiner Region.'
      : role === 'company'
        ? 'Die BringMove-App ist verfügbar. Registriere dein Unternehmen in der App unter „Als Kurier“ als „Transportfirma“ und übernimm nach der Prüfung deiner Firmendaten Aufträge in eurer Region.'
        : role === 'shop'
          ? 'Geschäfte aus deiner Region können sich jetzt bei BringMove anmelden und kostenlos eine eigene Seite anlegen, mit Öffnungszeiten, Fotos und Angeboten.'
        : role === 'market'
          ? 'Der BringMove-Marktplatz ist verfügbar. Kauf und verkauf gebrauchte Möbel und Geräte in deiner Region – die Lieferung buchst du gleich mit.'
          : 'Die BringMove-App ist verfügbar. Registriere dich und lass dir deinen nächsten Einkauf von einem Kurier aus der Region bringen.'],
    button: { label: role === 'shop' ? 'Geschäft eintragen' : 'Zur App', url: `${config.websiteUrl}/${role === 'shop' ? 'geschaeft-eintragen/#eintragen' : role === 'customer' || role === 'market' ? '#app' : 'fahrer/#anmelden'}` },
    marketing: { unsubscribeUrl: link('/abmelden/', unsubscribeToken(wid)) },
  }),
};

/* ---------------- E-Mails zu App-Ereignissen ----------------
 * Wichtige Ereignisse kommen zusätzlich zur Push-Nachricht per E-Mail (z. B. wenn die App nicht installiert ist).
 * Sicherheits- und Statusmeldungen (important) immer, alle anderen nur, wenn „Updates“ und E-Mails nicht abbestellt sind. */
type EventCfg = { kicker: string; tone: Tone; icon: string; button?: string; steps?: string[]; after?: string; warn?: boolean; price?: boolean };
const EVENT_MAIL: Record<string, EventCfg> = {
  // Helfer & Handwerker (services.ts)
  service_offer: { kicker: 'Neues Angebot', tone: 'blue', icon: '€', button: 'Angebote ansehen' },
  service_booked: { kicker: 'Buchung', tone: 'green', icon: '✓', button: 'Buchung ansehen', steps: ['Adresse und Handynummer stehen jetzt in der App.', 'Sei pünktlich im vereinbarten Zeitfenster da.', 'Melde die Arbeit in der App als fertig. Bezahlt wirst du direkt vor Ort.'] },
  service_finished: { kicker: 'Bitte bestätigen', tone: 'orange', icon: '✓', button: 'Arbeit ansehen' },
  service_cancelled: { kicker: 'Abgesagt', tone: 'red', icon: '!', button: 'Ansehen' },
  // Aufträge
  offer_accepted: { kicker: 'Neuer Auftrag', tone: 'green', icon: '✓', button: 'Lieferfahrt öffnen', price: true,
    steps: ['Die genaue Abholadresse steht jetzt in der App unter „Lieferfahrt“.', 'Sei pünktlich im vereinbarten Zeitfenster am Abholort.', 'Lass dir dort den 6-stelligen Abholcode geben und mach die Pflichtfotos.'] },
  direct_booking: { kicker: 'Direktbuchung', tone: 'blue', icon: '★', button: 'Buchung ansehen', price: true, after: 'Bestätige oder lehne die Buchung bald ab – sonst bekommt der Kunde Angebote von anderen Kurieren.' },
  ride_assigned: { kicker: 'Neue Lieferfahrt für dich', tone: 'blue', icon: '→', button: 'Lieferfahrt öffnen',
    steps: ['Die Abholadresse findest du in der App unter „Lieferfahrt“.', 'Am Abholort gibt dir der Verkäufer den Abholcode.', 'Bei der Übergabe bestätigt der Kunde mit seinem Übergabe-Code.'] },
  driver_assigned: { kicker: 'Dein Kurier steht fest', tone: 'green', icon: '✓', button: 'Auftrag ansehen' },
  rescheduled: { kicker: 'Neuer Termin', tone: 'blue', icon: '↻', button: 'Lieferfahrt öffnen' },
  cancelled: { kicker: 'Storniert', tone: 'orange', icon: '✕', after: 'Der Termin ist für dich wieder frei.' },
  driver_cancelled: { kicker: 'Kurier hat storniert', tone: 'orange', icon: '!', button: 'Angebote ansehen', after: 'Dir entstehen keine Kosten. Bereits bezahlte Beträge werden erstattet.' },
  code_locked: { kicker: 'Sicherheitssperre', tone: 'red', icon: '!', warn: true, button: 'Auftrag ansehen', after: 'Zu deiner Sicherheit ist die Code-Eingabe gesperrt, bis unser Team den Fall geprüft hat.' },
  delivered: { kicker: 'Erledigt', tone: 'green', icon: '✓', button: 'Öffnen', price: true, after: 'Den Beleg findest du in der App beim Auftrag.' },
  refund: { kicker: 'Erstattung', tone: 'green', icon: '€', button: 'Auftrag ansehen', after: 'Die Gutschrift erscheint je nach Bank in wenigen Werktagen auf deinem Konto.' },
  // Transport-Erstattungen für Fahrer/Unternehmen (refunds.ts) – nichts wird ohne Zustimmung verrechnet
  refund_info: { kicker: 'Erstattung an den Kunden', tone: 'blue', icon: '€', button: 'Verdienst ansehen' },
  claim_review: { kicker: 'Rückforderung in Prüfung', tone: 'orange', icon: '!', button: 'Ansehen und antworten',
    steps: ['Lies die Begründung in der App unter „Verdienst“.', 'Bist du nicht einverstanden, tippe auf „Widersprechen“ und schreib, was passiert ist.', 'Ein Mensch aus unserem Team entscheidet – erst danach ist etwas offen.'] },
  claim_confirmed: { kicker: 'Rückforderung bestätigt', tone: 'orange', icon: '!', button: 'Ansehen', after: 'Ohne deine ausdrückliche Zustimmung wird nichts mit deinen Auszahlungen verrechnet.' },
  claim_waived: { kicker: 'Rückforderung erlassen', tone: 'green', icon: '✓', button: 'Verdienst ansehen' },
  claim_settled: { kicker: 'Rückforderung erledigt', tone: 'green', icon: '✓', button: 'Verdienst ansehen' },
  payout_adjusted: { kicker: 'Auszahlung angepasst', tone: 'orange', icon: '!', button: 'Verdienst ansehen' },
  payout_offset: { kicker: 'Verrechnung', tone: 'blue', icon: '€', button: 'Verdienst ansehen' },
  // Konto und Prüfung
  verified: { kicker: 'Prüfung bestanden', tone: 'green', icon: '✓', button: 'BringMove öffnen',
    steps: ['Lege fest, wann du fährst (Profil → Verfügbarkeit).', 'Geh online – neue Anfragen in deiner Nähe erscheinen auf der Startseite.', 'Gib ein Angebot ab. Nimmt der Kunde an, bekommst du sofort Bescheid.'] },
  rejected: { kicker: 'Prüfung nicht bestanden', tone: 'orange', icon: '!', button: 'Unterlagen erneut einreichen', after: 'Du kannst deine Unterlagen einmal erneut einreichen.' },
  suspended: { kicker: 'Konto gesperrt', tone: 'red', icon: '!', warn: true, button: 'Fall ansehen' },
  identity_ok: { kicker: 'Identität bestätigt', tone: 'green', icon: '✓', button: 'Jetzt Transport buchen' },
  identity_rejected: { kicker: 'Identität nicht bestätigt', tone: 'orange', icon: '!', button: 'Hilfe kontaktieren' },
  selfie_due: { kicker: 'Live-Selfie', tone: 'orange', icon: '!', button: 'Selfie aufnehmen' },
  team_removed: { kicker: 'Team', tone: 'orange', icon: '!', button: 'BringMove öffnen' },
  // Geld
  payout_paid: { kicker: 'Auszahlung', tone: 'green', icon: '€', button: 'Verdienst ansehen', after: 'Wann das Geld auf deinem Konto ankommt, hängt von deiner Bank ab.' },
  payout_failed: { kicker: 'Auszahlung fehlgeschlagen', tone: 'red', icon: '!', warn: true, button: 'Auszahlungskonto prüfen' },
  payout_account: { kicker: 'Sicherheit', tone: 'orange', icon: '!', warn: true, button: 'Auszahlungskonto ansehen' },
  // Support
  case_question: { kicker: 'Rückfrage vom Support', tone: 'blue', icon: '?', button: 'Jetzt antworten', after: 'Antworte direkt in der App beim Fall – so landet deine Antwort beim richtigen Ansprechpartner.' },
  case_closed: { kicker: 'Fall abgeschlossen', tone: 'green', icon: '✓', button: 'Fall ansehen' },
};
const euro = (c: number | null | undefined) => c == null ? '–' : (c / 100).toFixed(2).replace('.', ',') + ' €';
const isoToDe = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Link in die Web-App (gleiche Ziele wie linkTo in app/src/lib/session.tsx) */
export function appUrl(link?: { screen: string; params?: Record<string, string> } | null, fallback = '/notifications') {
  const p = link?.params ?? {};
  const map: Record<string, string> = {
    'customer/offers': `/customer/offers/${p.id}`, 'customer/order': `/customer/order/${p.id}`, 'customer/code': `/customer/code/${p.id}`, 'customer/track': `/customer/track/${p.id}`,
    'customer/delay': `/customer/delay/${p.id}`, 'customer/rate': `/customer/rate/${p.id}`, 'driver/job': `/driver/job/${p.id}`, 'driver/ride': '/driver/ride',
    'driver/earnings': '/driver/earnings', 'driver/team': '/driver/team', 'driver/profile': '/driver/profile', driver: '/driver', 'driver/payout-account': '/driver/payout-account', 'driver/onboarding': '/driver/onboarding', 'driver/selfie': '/driver/selfie', chat: `/chat/${encodeURIComponent(p.thread ?? '')}`, case: `/case/${p.id}`,
    'market/item': `/market/item/${p.id}`, 'market/purchase': `/market/purchase/${p.id}`, 'market/business': '/market/business', 'market/payouts': '/market/payouts', market: '/market', 'market/search': `/market?search=${p.id}`, shop: `/shops/${p.id}`,
    services: '/helfer', 'services/job': `/helfer/${p.id}`,
    local: '/local', 'local/ads': '/local/ads', 'shops/shop': `/shops/${p.id}`, 'shops/mine': '/shops/mine', 'shops/plan': '/shops/plan', 'shops/desk': '/shops/desk', 'shops/reservations': '/shops/reservations', 'groups/group': `/groups/${p.id}`, 'groups/post': `/groups/post/${p.id}`,
  };
  return `${link && /^local(\/ads)?$/.test(link.screen) && config.local ? shopBase() : appBase()}${(link && map[link.screen]) || fallback}`; // Webseite und Anzeigen: Bereich für Geschäfte
}
/** Ziel ohne mitgeschickten Link: passend zum Ereignis */
const DEFAULT_TARGET: Record<string, string> = {
  verified: '/driver', rejected: '/driver/onboarding', suspended: '/driver', identity_ok: '/customer/request', identity_rejected: '/help', selfie_due: '/driver/selfie',
  payout_paid: '/driver/earnings', payout_failed: '/driver/payout-account', payout_account: '/driver/payout-account', team_removed: '/driver', cancelled: '/driver',
  offer_accepted: '/driver/ride', ride_assigned: '/driver/ride', rescheduled: '/driver/ride', direct_booking: '/driver',
  refund_info: '/driver/earnings', claim_review: '/driver/earnings', claim_confirmed: '/driver/earnings', claim_waived: '/driver/earnings', claim_settled: '/driver/earnings', payout_adjusted: '/driver/earnings', payout_offset: '/driver/earnings',
};

export function eventMail(type: string, title: string, body: string, orderId?: string | null, forUserId?: string, link?: { screen: string; params?: Record<string, string> } | null, name?: string | null): Mail | null {
  const cfg = EVENT_MAIL[type];
  if (!cfg) return null;
  const o = orderId ? one('SELECT title, pickup_district, drop_district, win_date, win_slot, price_cents, service_cents, customer_id FROM orders WHERE id = ?', orderId) : null;
  const isCustomer = !!o && forUserId === o.customer_id;
  // Kunde sieht den Endpreis inkl. Servicegebühr (pricing.ts), Anbieter seinen Preis
  const shown = o && o.price_cents != null ? (isCustomer ? orderCustomerCents(o) : o.price_cents) : null;
  const details: [string, string][] = o ? [['Auftrag', o.title], ['Strecke', `${o.pickup_district} → ${o.drop_district}`], ['Termin', `${isoToDe(o.win_date)}, ${o.win_slot} Uhr`],
    ...(shown != null && (cfg.price || isCustomer) ? [[isCustomer ? (o.service_cents ? 'Gesamtpreis inkl. Servicegebühr' : 'Preis') : 'Dein Preis', euro(shown)] as [string, string]] : [])] : [];
  const target = link ? appUrl(link) : orderId && isCustomer ? appUrl({ screen: 'customer/order', params: { id: orderId } }) : appUrl(null, DEFAULT_TARGET[type] ?? '/notifications');
  return {
    subject: title, name, heading: title, preheader: body, kicker: cfg.kicker, tone: cfg.tone, icon: cfg.icon,
    lines: cfg.warn ? [] : [body],
    ...(cfg.warn ? { note: { tone: 'warn' as const, text: body } } : {}),
    details, steps: cfg.steps,
    button: { label: cfg.button ?? 'In der App ansehen', url: target },
    after: cfg.after ? [cfg.after] : [],
  };
}

export function notifyEmail(userId: string, n: { type: string; title: string; body: string; important?: boolean; orderId?: string | null; link?: { screen: string; params?: Record<string, string> } }) {
  if (!EVENT_MAIL[n.type]) return;
  const u = one('SELECT email, first_name, settings, deleted_at FROM users WHERE id = ?', userId);
  if (!u || u.deleted_at) return;
  const s = JSON.parse(u.settings || '{}');
  if (!n.important && (s.updates === false || s.emails === false)) return;
  const mail = eventMail(n.type, n.title, n.body, n.orderId, userId, n.link, u.first_name);
  if (mail?.button) mail.button.url = mail.button.url.replace(`${appBase()}/`, `${baseOf(userId)}/`);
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
    const u = one('SELECT email, first_name, settings, deleted_at, blocked_at FROM users WHERE id = ?', uid);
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
      name: u.first_name,
      heading: wanted.length === 1 ? 'Neu bei BringMove' : `${wanted.length} neue Benachrichtigungen`,
      kicker: 'Zusammenfassung', tone: 'blue', icon: '✉',
      preheader: wanted[wanted.length - 1].title,
      lines: ['Das ist passiert, seit du zuletzt in der App warst:'],
      details: shown.map(n => [n.title, n.body] as [string, string]),
      button: { label: 'BringMove öffnen', url: `${baseOf(uid)}/notifications` },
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
      // Fehlergrund von Brevo ins Server-Log (ohne Empfänger und Inhalt), z. B. unbekannte IP oder Konto nicht freigeschaltet
      if (!res.ok) console.warn(`E-Mail-Versand (Brevo) fehlgeschlagen: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
    } catch (e) { status = 'error ' + (e as Error).message; console.warn('E-Mail-Versand (Brevo) nicht erreichbar: ' + (e as Error).message); }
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
  return sendSafe(u.email, 'verifyEmail', templates.verifyEmail(u.first_name, token, baseOf(u.id)));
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
    if (u) void sendSafe(u.email, 'passwordReset', templates.passwordReset(u.first_name, createToken('password_reset', { userId: u.id }), baseOf(u.id)));
    // gleiche Antwort, ob es das Konto gibt oder nicht
    return { ok: true };
  });

  app.post('/api/auth/password/reset', async req => {
    const b = B(req);
    throttle('ip:' + req.ip, 20, 15 * 60_000);
    const pw = str(b, 'password', { max: 200 }); strongPassword(pw);
    const t = consumeToken('password_reset', b.token);
    const u = one('SELECT id, email FROM users WHERE id = ? AND deleted_at IS NULL', t.user_id) ?? fail(400, 'invalid_token', 'Der Link ist ungültig.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u!.id);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', u!.id);
    // Wer den Link aus dem Postfach nutzt, beweist damit auch die E-Mail-Adresse
    run('UPDATE users SET email_verified = 1 WHERE id = ?', u!.id);
    await onPasswordChanged(u!.id);
    return { ok: true, email: u!.email }; // damit die App gleich anmelden kann (app/reset.tsx)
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
    // Bestätigungslinks sind innerhalb ihrer Gültigkeit beliebig oft nutzbar: Mailprogramme öffnen Links oft vorab,
    // und ein zweiter Klick oder eine neuere Mail darf den Link nicht „verbrauchen“ – bestätigen ist harmlos und wiederholbar
    const raw = B(req).token;
    if (typeof raw !== 'string' || raw.length < 20 || raw.length > 100) fail(400, 'invalid_token', 'Der Link ist ungültig.');
    const t = one(`SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = 'verify_email'`, hashCode(raw as string));
    if (!t) fail(400, 'invalid_token', 'Der Link ist ungültig.');
    if (t!.expires_at < now()) fail(410, 'token_expired', 'Dieser Link ist abgelaufen. Melde dich in der App an, dort kannst du einen neuen anfordern.');
    const u = one('SELECT id, email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', t!.user_id);
    // Link gilt nur für die Adresse, an die er geschickt wurde
    if (!u || u.email.toLowerCase() !== String(t!.ref).toLowerCase()) fail(400, 'invalid_token', 'Dieser Link gehört zu einer älteren E-Mail-Adresse.');
    if (!t!.used_at) run('UPDATE email_tokens SET used_at = ? WHERE id = ?', now(), t!.id);
    if (u!.email_verified) return { ok: true, email: u!.email, already: true };
    run('UPDATE users SET email_verified = 1 WHERE id = ?', u!.id);
    return { ok: true, email: u!.email };
  });

  /* Postausgang (Entwicklung/Support) */
  app.get('/api/admin/emails', async req => { requireAdmin(req); return all('SELECT * FROM email_outbox ORDER BY id DESC LIMIT 50'); });
}
