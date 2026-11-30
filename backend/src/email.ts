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
import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';
import { one, run, all, id, now } from './db.ts';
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

type Mail = { subject: string; heading: string; lines: string[]; button?: { label: string; url: string }; after?: string[]; marketing?: { unsubscribeUrl: string } };

function render(m: Mail) {
  const p = (t: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#39466b">${esc(t)}</p>`;
  const footer = [config.email.footerAddress || 'BringMove · Darmstadt', 'Du erhältst diese E-Mail, weil sie zu deinem BringMove-Konto oder deiner Anmeldung gehört.'];
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(m.subject)}</title></head>
<body style="margin:0;background:#f1f5ff;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5ff;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#00185f;padding:22px 28px;font:800 22px/1 Arial,sans-serif;color:#ffffff;letter-spacing:-.5px">BringMove</td></tr>
<tr><td style="padding:30px 28px 10px">
<h1 style="margin:0 0 16px;font:800 24px/1.2 Arial,sans-serif;color:#00185f">${esc(m.heading)}</h1>
${m.lines.map(p).join('')}
${m.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 24px"><tr><td style="background:#0049e5;border-radius:99px"><a href="${esc(m.button.url)}" style="display:inline-block;padding:14px 26px;font:600 16px Arial,sans-serif;color:#ffffff;text-decoration:none">${esc(m.button.label)}</a></td></tr></table>
<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#56617f">Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:<br><a href="${esc(m.button.url)}" style="color:#0049e5;word-break:break-all">${esc(m.button.url)}</a></p>` : ''}
${(m.after || []).map(p).join('')}
</td></tr>
<tr><td style="padding:18px 28px 26px;border-top:1px solid #e1e7f3;font-size:12px;line-height:1.5;color:#56617f">${footer.map(esc).join('<br>')}${m.marketing ? `<br><a href="${esc(m.marketing.unsubscribeUrl)}" style="color:#56617f">Vom Verteiler abmelden</a>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.heading, '', ...m.lines, ...(m.button ? ['', `${m.button.label}: ${m.button.url}`] : []), ...(m.after?.length ? ['', ...m.after] : []), '', '—', ...footer, ...(m.marketing ? [`Abmelden: ${m.marketing.unsubscribeUrl}`] : [])].join('\n');
  return { subject: m.subject, html, text };
}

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

/* ---------------- Versand ---------------- */
export async function sendEmail(to: string, template: keyof typeof templates, mail: Mail) {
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
export const sendSafe = (to: string, template: keyof typeof templates, mail: Mail) => sendEmail(to, template, mail).catch(() => 'error');

/* ---------------- Drosselung (pro Client und Adresse, nur im Speicher) ---------------- */
const hits = new Map<string, number[]>();
function throttle(key: string, limit: number, windowMs: number) {
  const k = createHash('sha256').update(key).digest('base64url').slice(0, 20), t = now();
  const list = (hits.get(k) ?? []).filter(x => t - x < windowMs);
  if (list.length >= limit) fail(429, 'rate_limited', 'Zu viele Versuche. Bitte warte ein paar Minuten.');
  list.push(t); hits.set(k, list);
  if (hits.size > 5000) for (const [kk, v] of hits) if (!v.some(x => t - x < windowMs)) hits.delete(kk);
}
export const resetEmailThrottle = () => hits.clear();

/* ---------------- Hooks für bestehende Abläufe ---------------- */
export function sendVerification(userId: string) {
  const u = one('SELECT id, email, first_name, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', userId);
  if (!u || u.email_verified) return;
  const token = createToken('verify_email', { userId: u.id, ref: u.email });
  return sendSafe(u.email, 'verifyEmail', templates.verifyEmail(u.first_name, token));
}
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
    return { ok: true };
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
