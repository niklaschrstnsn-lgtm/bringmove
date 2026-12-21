/* Status der privaten Kuriere (Eigentümer 21.12.2026). Zwei Möglichkeiten bei der Anmeldung:
 *  - private_cost_sharing „Privat / Gelegentliche Mitnahme“: nur mit Auto, auf eigenen Wegen gegen reine Fahrtkostenbeteiligung.
 *  - commercial „Gewerblich / Kleingewerbe“: regelmäßige Lieferungen mit Gewinnabsicht, immer bei Rad, Lastenrad und zu Fuß.
 *    Der Gewerbenachweis wird hochgeladen ('registered') oder nachgereicht ('later' – bis dahin keine Freigabe durch das Team).
 * Gespeichert in drivers.trade_status (none/registered/later); drivers.courier_status ist daraus berechnet (Migration -08).
 * Pflicht für alle, je mit Zeitpunkt: Eigenverantwortung (duties_confirmed_at) und Versicherungshinweis (insurance_confirmed_at).
 * Texte sind ein Entwurf und vor dem Start anwaltlich zu prüfen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * Unternehmen haben eigene Felder (company.ts), Teamfahrer fahren für ihr Unternehmen und brauchen nichts. */
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';
import { addDocument } from './documents.ts';

export type TradeStatus = 'registered' | 'later' | 'none';
export type CourierStatus = 'private_cost_sharing' | 'commercial';
export const courierStatus = (t: string | null | undefined): CourierStatus | null => (t === 'none' ? 'private_cost_sharing' : t === 'registered' || t === 'later' ? 'commercial' : null);
const hasDoc = (uid: string) => !!one(`SELECT 1 FROM driver_documents WHERE user_id = ? AND kind = 'trade_license'`, uid);

/** Pflichtangaben aus der Fahrer-Anmeldung prüfen und speichern (nur private Fahrer) */
export function saveTradeFromOnboarding(uid: string, b: Record<string, any>, modes: string[] = ['car']) {
  const status = b.trade as TradeStatus;
  if (!['registered', 'later', 'none'].includes(status)) fail(400, 'trade', 'Bitte wähle, wie du bei BringMove unterwegs bist.');
  checkTradeModes(status, modes);
  if (b.dutiesConfirmed !== true) fail(400, 'duties', 'Bitte bestätige, dass du auf eigene Rechnung handelst und deine gesetzlichen Pflichten selbst erfüllst.');
  if (b.insuranceConfirmed !== true) fail(400, 'insurance', 'Bitte bestätige den Hinweis zum Versicherungsschutz.');
  if (status === 'registered') {
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(b.tradePhotoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
    addDocument(uid, b.tradePhotoId, 'trade_license');
  }
  const t = now();
  run('UPDATE drivers SET trade_status = ?, insurance_confirmed_at = ?, duties_confirmed_at = ?, independent_confirmed_at = ? WHERE user_id = ?', status, t, t, t, uid);
}

/** Privat (Fahrtkostenbeteiligung) geht nur mit dem Auto – zu Fuß und mit dem Rad fallen keine nennenswerten Fahrtkosten an */
export function checkTradeModes(status: TradeStatus | null | undefined, modes: string[]) {
  if (status === 'none' && modes.some(m => m !== 'car')) fail(400, 'mode_trade', 'Private Mitnahme gegen Fahrtkostenbeteiligung gibt es nur mit dem Auto. Zu Fuß oder mit dem Rad wähle „Gewerblich / Kleingewerbe“.');
}

/** Gewerbeanmeldung nachreichen */
export function uploadTrade(uid: string, photoId: unknown) {
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(photoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
  addDocument(uid, photoId as string, 'trade_license');
  run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id = ?`, uid);
}

/** Privater Kurier (gelegentliche Mitnahme gegen Fahrtkostenbeteiligung) */
export function withoutTrade(uid: string): boolean {
  return one(`SELECT 1 FROM drivers WHERE user_id = ? AND account_type = 'individual' AND trade_status = 'none'`, uid) != null;
}
export function tradeOfDriver(uid: string): TradeStatus | null {
  return (one(`SELECT trade_status FROM drivers WHERE user_id = ? AND account_type = 'individual'`, uid)?.trade_status as TradeStatus) ?? null;
}
/** Für /api/me und die Konsole */
export function tradeOut(d: Record<string, any>) {
  if (d.account_type !== 'individual' || !d.trade_status) return null;
  return { status: d.trade_status as TradeStatus, courierStatus: courierStatus(d.trade_status), proofUploaded: hasDoc(d.user_id), insuranceConfirmed: !!d.insurance_confirmed_at, dutiesConfirmed: !!d.duties_confirmed_at };
}

/** Freigabe durch das Team erst, wenn ein angekündigter Gewerbenachweis vorliegt (private Mitnahme blockiert nicht) */
export function assertTradeReady(uid: string) {
  const d = one('SELECT trade_status FROM drivers WHERE user_id = ?', uid);
  if (d?.trade_status === 'later' && !hasDoc(uid)) fail(409, 'trade_missing', 'Der Gewerbenachweis fehlt noch. Der Fahrer muss ihn erst in der App nachreichen.');
}
