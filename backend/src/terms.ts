/**
 * AGB-Zustimmung je Konto (13.12.2026).
 * In der Testphase (LAUNCH_MODE=waitlist) gibt es noch keine AGB – Konten stimmen der Testphase zu (terms_version = 'testphase').
 * Sobald die AGB gelten (config.termsLive), muss jedes Konto der aktuellen Fassung (config.termsVersion) einmal zustimmen,
 * bevor es Aufträge bucht, Angebote abgibt, inseriert oder kauft. Neue AGB-Fassung = TERMS_VERSION in Render hochzählen.
 */
import { config } from './config.ts';
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';

/** Was bei der Registrierung gespeichert wird */
export const termsStamp = () => (config.termsLive ? config.termsVersion : 'testphase');

/** Muss dieses Konto den AGB (noch einmal) zustimmen? Team-Konten nie. */
export function termsRequired(u: Record<string, any>) {
  if (!config.termsLive || u.role === 'admin' || u.role === 'staff') return false;
  return u.terms_version !== config.termsVersion;
}

export function requireTerms(uid: string) {
  const u = one('SELECT role, terms_version FROM users WHERE id = ?', uid);
  if (u && termsRequired(u)) fail(403, 'terms_required', 'Bitte stimme zuerst unseren AGB zu.');
}

/** Buchen, Angebote abgeben, Auszahlung: nur mit bestätigter E-Mail-Adresse UND Handynummer (Eigentümer 21.12.2026) */
export function requireVerifiedContact(uid: string, what: string) {
  if (!config.contactCheck) return;
  const u = one('SELECT email_verified, phone_verified FROM users WHERE id = ?', uid);
  if (!u?.phone_verified) fail(403, 'phone_required', `Bitte bestätige zuerst deine Handynummer per SMS, um ${what}.`);
  if (!u?.email_verified) fail(403, 'email_required', `Bitte bestätige zuerst deine E-Mail-Adresse, um ${what}. Den Link haben wir dir per E-Mail geschickt.`);
}

export function acceptTerms(uid: string) {
  if (!config.termsLive) fail(400, 'terms_not_live', 'Die AGB gelten noch nicht.');
  run('UPDATE users SET terms_version = ?, terms_accepted_at = ? WHERE id = ?', config.termsVersion, now(), uid);
}
