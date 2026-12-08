/* Gewerbe & Versicherung für private Fahrer (Entscheidung Eigentümer 08.12.2026: private Fahrer bleiben,
 * brauchen aber ein Kleingewerbe). Bei der Anmeldung: „angemeldet“ (Nachweis hochladen) oder „später“
 * (Nachweis nachreichen – bis dahin gibt das Team den Fahrer nicht frei). Dazu Bestätigung der Versicherung.
 * Unternehmen haben eigene Felder (company.ts), Teamfahrer fahren für ihr Unternehmen und brauchen nichts. */
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';
import { addDocument } from './documents.ts';

export type TradeStatus = 'registered' | 'later';
const hasDoc = (uid: string) => !!one(`SELECT 1 FROM driver_documents WHERE user_id = ? AND kind = 'trade_license'`, uid);

/** Pflichtangaben aus der Fahrer-Anmeldung prüfen und speichern (nur private Fahrer) */
export function saveTradeFromOnboarding(uid: string, b: Record<string, any>) {
  const status = b.trade as TradeStatus;
  if (!['registered', 'later'].includes(status)) fail(400, 'trade', 'Bitte gib an, ob du ein Gewerbe angemeldet hast.');
  if (b.insuranceConfirmed !== true) fail(400, 'insurance', 'Bitte bestätige die Angaben zur Versicherung.');
  if (status === 'registered') {
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(b.tradePhotoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
    addDocument(uid, b.tradePhotoId, 'trade_license');
  }
  run('UPDATE drivers SET trade_status = ?, insurance_confirmed_at = ? WHERE user_id = ?', status, now(), uid);
}

/** Gewerbeanmeldung nachreichen */
export function uploadTrade(uid: string, photoId: unknown) {
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(photoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
  addDocument(uid, photoId as string, 'trade_license');
  run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id = ?`, uid);
}

/** Für /api/me und die Konsole */
export function tradeOut(d: Record<string, any>) {
  if (d.account_type !== 'individual' || !d.trade_status) return null;
  return { status: d.trade_status as TradeStatus, proofUploaded: hasDoc(d.user_id), insuranceConfirmed: !!d.insurance_confirmed_at };
}

/** Freigabe durch das Team erst, wenn ein angekündigter Gewerbenachweis vorliegt */
export function assertTradeReady(uid: string) {
  const d = one('SELECT trade_status FROM drivers WHERE user_id = ?', uid);
  if (d?.trade_status === 'later' && !hasDoc(uid)) fail(409, 'trade_missing', 'Der Gewerbenachweis fehlt noch. Der Fahrer muss ihn erst in der App nachreichen.');
}
