/* Laden-Zugang: eigenes Konto nur für ein Geschäft (Eigentümer 24.12.2026), getrennt vom Kundenkonto.
 *
 * users.role kennt nur customer/driver/admin und bleibt unverändert: Ein Laden-Konto ist ein Eintrag in shop_accounts.
 * - Neue Läden (shops.ts) und neue Webseiten (local.ts) gibt es nur noch mit so einem Konto; schon vorhandene bleiben beim bisherigen Konto nutzbar.
 * - Transporte anfragen, folgen, bewerten und reservieren geht damit nicht, dafür ist das Kundenkonto da.
 * - Dieselbe Handynummer darf einmal privat und einmal für einen Laden bestätigt sein. Gesperrte Personen kommen so nicht zurück. */
import { one, run, now, type Row } from './db.ts';
import { config } from './config.ts';
import { fail } from './domain.ts';

export const isShopAccount = (uid?: string | null) => !!uid && !!one('SELECT 1 FROM shop_accounts WHERE user_id = ?', uid);
export const markShopAccount = (uid: string) => { run('INSERT OR IGNORE INTO shop_accounts (user_id, created_at) VALUES (?,?)', uid, now()); };
export const forgetShopAccount = (uid: string) => { run('DELETE FROM shop_accounts WHERE user_id = ?', uid); };

/** Kann sich gerade jedes Geschäft registrieren? Sonst nur die für die Vorschau freigegebenen Adressen */
export const shopSignupOpen = () => config.shops || config.local;
export function assertShopSignup(email: string) {
  const e = email.toLowerCase();
  if (shopSignupOpen() || config.shopsPreviewEmails.includes(e) || config.localPreviewEmails.includes(e)) return;
  fail(403, 'shops_closed', 'Konten für Geschäfte sind im Moment nur für freigeschaltete E-Mail-Adressen möglich. Trag dein Geschäft kostenlos auf bringmove.de/geschaeft-eintragen ein, dann melden wir uns.');
}

/** Neuer Laden oder neue Webseite: nur mit Laden-Konto */
export function requireShopAccount(uid: string, what: string) {
  if (!isShopAccount(uid)) fail(403, 'shop_account_required', `Für ${what} brauchst du ein eigenes Konto für dein Geschäft. Melde dich ab und wähle bei „Konto erstellen“ „Als Geschäft“.`);
}
/** Kundenfunktionen gibt es nur im Kundenkonto */
export function assertPrivateAccount(uid: string) {
  if (isShopAccount(uid)) fail(403, 'shop_account', 'Das geht nur mit einem Kundenkonto. Dieses Konto ist für dein Geschäft.');
}

/** Handynummer eines Kontos. Die bestätigte Nummer eines Geschäfts steht in shop_accounts, weil sie in users nur einmal bestätigt vorkommen darf */
export const phoneOf = (u: Row): string | null => u.phone ?? one('SELECT phone FROM shop_accounts WHERE user_id = ?', u.id)?.phone ?? null;
/** Schon vergeben? Je Nummer ein privates Konto und ein Geschäft; die Nummer einer gesperrten Person gilt für beides als vergeben */
export function assertPhoneFree(phone: string, uid: string) {
  const shop = isShopAccount(uid);
  const priv = one('SELECT blocked_at FROM users WHERE phone = ? AND phone_verified = 1 AND deleted_at IS NULL AND id != ?', phone, uid);
  const biz = one('SELECT u.blocked_at FROM shop_accounts s JOIN users u ON u.id = s.user_id WHERE s.phone = ? AND s.user_id != ?', phone, uid);
  if (shop ? biz || priv?.blocked_at : priv || biz?.blocked_at) fail(409, 'phone_taken', shop ? 'Diese Handynummer ist schon mit einem anderen Konto für ein Geschäft bestätigt. Pro Nummer ist ein Geschäft möglich.'
    : 'Diese Handynummer ist schon mit einem anderen BringMove-Konto bestätigt. Pro Nummer ist nur ein Konto möglich.');
}
export function confirmPhone(phone: string, uid: string) {
  const shop = isShopAccount(uid);
  if (shop) run('UPDATE shop_accounts SET phone = ? WHERE user_id = ?', phone, uid);
  run('UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?', shop ? null : phone, uid);
}
/** Neue, noch unbestätigte Nummer */
export function changePhone(phone: string, uid: string) {
  run('UPDATE shop_accounts SET phone = NULL WHERE user_id = ?', uid);
  run('UPDATE users SET phone = ?, phone_verified = 0 WHERE id = ?', phone, uid);
}
/** Gehören beide Konten zur selben bestätigten Handynummer? (Den eigenen Laden nicht über das private Konto bewerten) */
export function samePhone(a: string, b: string) {
  const [x, y] = [a, b].map(id => one('SELECT id, phone FROM users WHERE id = ? AND phone_verified = 1', id)).map(u => u && phoneOf(u));
  return !!x && x === y;
}
