/* Gewerbe & Versicherung für private Kuriere. Bei der Anmeldung: „angemeldet“ (Nachweis hochladen), „später“
 * (Nachweis nachreichen – bis dahin gibt das Team den Kurier nicht frei) oder – Wunsch Eigentümer 21.12.2026 –
 * „ohne Gewerbe, in Eigenverantwortung“ (gelegentlich; Freigabe ohne Nachweis möglich).
 * Pflicht für alle: Versicherung bestätigt, eigene Pflichten (ggf. Gewerbe, Steuern) bestätigt und bestätigt,
 * selbstständig zu handeln (Verträge direkt mit den Auftraggebern, BringMove vermittelt nur) – je mit Zeitpunkt.
 * Texte sind ein Entwurf und vor dem Start anwaltlich zu prüfen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * Unternehmen haben eigene Felder (company.ts), Teamfahrer fahren für ihr Unternehmen und brauchen nichts. */
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';
import { addDocument } from './documents.ts';

export type TradeStatus = 'registered' | 'later' | 'none';
const hasDoc = (uid: string) => !!one(`SELECT 1 FROM driver_documents WHERE user_id = ? AND kind = 'trade_license'`, uid);

/** Pflichtangaben aus der Fahrer-Anmeldung prüfen und speichern (nur private Fahrer) */
export function saveTradeFromOnboarding(uid: string, b: Record<string, any>) {
  const status = b.trade as TradeStatus;
  if (!['registered', 'later', 'none'].includes(status)) fail(400, 'trade', 'Bitte gib an, ob du ein Gewerbe angemeldet hast.');
  if (b.insuranceConfirmed !== true) fail(400, 'insurance', 'Bitte bestätige die Angaben zur Versicherung.');
  if (b.dutiesConfirmed !== true) fail(400, 'duties', 'Bitte bestätige, dass du deine gesetzlichen Pflichten (z. B. Gewerbe, Steuern) selbst erfüllst.');
  if (b.independentConfirmed !== true) fail(400, 'independent', 'Bitte bestätige, dass du selbstständig auf eigene Rechnung handelst.');
  if (status === 'registered') {
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(b.tradePhotoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
    addDocument(uid, b.tradePhotoId, 'trade_license');
  }
  const t = now();
  run('UPDATE drivers SET trade_status = ?, insurance_confirmed_at = ?, duties_confirmed_at = ?, independent_confirmed_at = ? WHERE user_id = ?', status, t, t, t, uid);
}

/** Gewerbeanmeldung nachreichen */
export function uploadTrade(uid: string, photoId: unknown) {
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(photoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
  addDocument(uid, photoId as string, 'trade_license');
  run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id = ?`, uid);
}

/** Für /api/me und die Konsole */
/** Privater Kurier ohne Gewerbe (Eigenverantwortung) – für ihn gilt der Preisdeckel (pricing.ts privateCapCents) */
export function withoutTrade(uid: string): boolean {
  return one(`SELECT 1 FROM drivers WHERE user_id = ? AND account_type = 'individual' AND trade_status = 'none'`, uid) != null;
}
export function tradeOut(d: Record<string, any>) {
  if (d.account_type !== 'individual' || !d.trade_status) return null;
  return { status: d.trade_status as TradeStatus, proofUploaded: hasDoc(d.user_id), insuranceConfirmed: !!d.insurance_confirmed_at,
    dutiesConfirmed: !!d.duties_confirmed_at, independentConfirmed: !!d.independent_confirmed_at };
}

/** Freigabe durch das Team erst, wenn ein angekündigter Gewerbenachweis vorliegt („ohne Gewerbe“ blockiert nicht) */
export function assertTradeReady(uid: string) {
  const d = one('SELECT trade_status FROM drivers WHERE user_id = ?', uid);
  if (d?.trade_status === 'later' && !hasDoc(uid)) fail(409, 'trade_missing', 'Der Gewerbenachweis fehlt noch. Der Fahrer muss ihn erst in der App nachreichen.');
}
