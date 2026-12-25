/* Status der privaten Kuriere (Eigentümer 21.12.2026). Zwei Möglichkeiten bei der Anmeldung:
 *  - private_cost_sharing „Privat / Gelegentliche Mitnahme“: nur mit Auto, auf eigenen Wegen gegen reine Fahrtkostenbeteiligung.
 *  - commercial „Gewerblich / Kleingewerbe“: regelmäßige Lieferungen mit Gewinnabsicht, immer bei Rad, Lastenrad und zu Fuß.
 *    Der Gewerbenachweis wird hochgeladen ('registered') oder nachgereicht ('later' – bis dahin keine Freigabe durch das Team).
 * Gespeichert in drivers.trade_status (none/registered/later); drivers.courier_status ist daraus berechnet (Migration -08).
 * Pflicht für alle: Eigenverantwortung, Versicherungshinweis, keine Anstellung – jede Bestätigung einzeln in courier_confirmations.
 * Texte sind ein Entwurf und vor dem Start anwaltlich zu prüfen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * Unternehmen haben eigene Felder (company.ts), Teamfahrer fahren für ihr Unternehmen und brauchen nichts. */
import { all, one, run, id, now } from './db.ts';
import { fail } from './domain.ts';
import { addDocument } from './documents.ts';

export type TradeStatus = 'registered' | 'later' | 'none';
export type CourierStatus = 'private_cost_sharing' | 'commercial';
export const courierStatus = (t: string | null | undefined): CourierStatus | null => (t === 'none' ? 'private_cost_sharing' : t === 'registered' || t === 'later' ? 'commercial' : null);
const hasDoc = (uid: string) => !!one(`SELECT 1 FROM driver_documents WHERE user_id = ? AND kind = 'trade_license'`, uid);

/** Pflicht-Checkboxen: Schlüssel, aktuelle Textfassung und Wortlaut (Kurier-Anmeldung, app/src/app/driver/onboarding.tsx).
 *  Ändert sich ein Text, hier eine NEUE Fassung eintragen und die alte in CONFIRMATION_ARCHIVE behalten – sonst ist der Nachweis wertlos. */
export const CONFIRMATIONS = {
  duties: { version: '2026-12-21', text: 'Ich bestätige, dass ich auf eigene Rechnung handle und gesetzliche Pflichten – insbesondere eine ggf. erforderliche Gewerbeanmeldung, Versteuerung sowie passenden Versicherungsschutz – selbstständig erfülle.' },
  insurance: { version: '2026-12-21', text: 'Mir ist bekannt, dass private Kfz- und Privathaftpflichtversicherungen gewerbliche Fahrten bzw. entgeltliche Lieferungen – mit dem Auto, dem Fahrrad oder zu Fuß – in der Regel nicht abdecken und ich selbst für ausreichenden Versicherungsschutz verantwortlich bin.' },
  independent: { version: '2026-12-21', text: 'Mir ist bekannt, dass ich nicht bei BringMove angestellt bin. Ich entscheide selbst, ob, wann und zu welchem Preis ich Aufträge übernehme. Eine Ablehnung hat keine Nachteile.' },
  license: { version: '2026-12-23', text: 'Ich habe einen gültigen Führerschein für das Fahrzeug, mit dem ich Aufträge fahre. Darf ich nicht mehr fahren, nehme ich mit dem Auto keine Aufträge mehr an.' },
  company_insurance: { version: '2026-12-21', text: 'Für mein Unternehmen besteht eine Betriebshaftpflicht- und Güterschadenversicherung.' },
} as const;
const LABEL: Record<string, string> = { duties: 'Eigenverantwortung, Gewerbe, Steuern', insurance: 'Versicherungsschutz', independent: 'Keine Anstellung bei BringMove', company_insurance: 'Versicherung des Unternehmens', license: 'Gültiger Führerschein' };
/** Wortlaut zu einer Textfassung; null = nicht gespeichert ('altbestand' vor Einführung des Protokolls) */
const textOf = (key: string, version: string): string | null => {
  const cur = CONFIRMATIONS[key as ConfirmationKey];
  return cur?.version === version ? cur.text : CONFIRMATION_ARCHIVE.find(a => a.key === key && a.version === version)?.text ?? null;
};
export const CONFIRMATION_ARCHIVE: { key: string; version: string; text: string }[] = [];
export type ConfirmationKey = keyof typeof CONFIRMATIONS;
/** Nachweis anfügen (nie ändern): Konto, Checkbox, Textfassung, Zeitpunkt, gewählter Status */
export function recordConfirmations(uid: string, keys: ConfirmationKey[], status: CourierStatus, t = now()) {
  for (const k of keys) run('INSERT INTO courier_confirmations (id, user_id, checkbox_key, text_version, accepted_at, courier_status) VALUES (?,?,?,?,?,?)', id('cc'), uid, k, CONFIRMATIONS[k].version, t, status);
}
export const confirmationsOf = (uid: string) => all('SELECT checkbox_key, text_version, accepted_at, courier_status FROM courier_confirmations WHERE user_id = ? ORDER BY accepted_at, checkbox_key', uid)
  .map(r => ({ key: r.checkbox_key as string, label: LABEL[r.checkbox_key] ?? r.checkbox_key as string, text: textOf(r.checkbox_key, r.text_version), version: r.text_version as string, at: r.accepted_at as number, status: r.courier_status as CourierStatus }));

/** Auto: Führerschein nur bestätigen, nicht hochladen (Eigentümer 23.12.2026). Ältere App-Versionen schicken noch zwei Fotos – die gelten weiter
 *  und werden wie bisher 30 Tage nach der Freigabe gelöscht (documents.ts). Gilt für alle, die selbst fahren. */
export function licenseFrom(uid: string, b: Record<string, any>): { save: (status: CourierStatus) => void } {
  if (b.licenseConfirmed === true) return { save: status => recordConfirmations(uid, ['license'], status) };
  if (!Array.isArray(b.licensePhotoIds) || b.licensePhotoIds.length < 2) fail(400, 'license', 'Bitte bestätige, dass du einen gültigen Führerschein hast.');
  for (const pid of b.licensePhotoIds) one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, uid) ?? fail(400, 'license', 'Führerschein-Foto nicht gefunden.');
  return { save: () => { addDocument(uid, b.licensePhotoIds[0], 'license_front'); addDocument(uid, b.licensePhotoIds[1], 'license_back'); } };
}

/** Pflichtangaben aus der Fahrer-Anmeldung prüfen und speichern (nur private Fahrer) */
export function saveTradeFromOnboarding(uid: string, b: Record<string, any>, modes: string[] = ['car']) {
  const status = b.trade as TradeStatus;
  if (!['registered', 'later', 'none'].includes(status)) fail(400, 'trade', 'Bitte wähle, wie du bei BringMove unterwegs bist.');
  checkTradeModes(status, modes);
  if (b.dutiesConfirmed !== true) fail(400, 'duties', 'Bitte bestätige, dass du auf eigene Rechnung handelst und deine gesetzlichen Pflichten selbst erfüllst.');
  if (b.insuranceConfirmed !== true) fail(400, 'insurance', 'Bitte bestätige den Hinweis zum Versicherungsschutz.');
  if (b.independentConfirmed !== true) fail(400, 'independent', 'Bitte bestätige, dass du nicht bei BringMove angestellt bist.');
  if (status === 'registered') {
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(b.tradePhotoId ?? ''), uid) ?? fail(400, 'trade_photo', 'Bitte lade deine Gewerbeanmeldung hoch.');
    addDocument(uid, b.tradePhotoId, 'trade_license');
  }
  const t = now();
  run('UPDATE drivers SET trade_status = ?, insurance_confirmed_at = ?, duties_confirmed_at = ?, independent_confirmed_at = ? WHERE user_id = ?', status, t, t, t, uid);
  recordConfirmations(uid, ['duties', 'insurance', 'independent'], courierStatus(status)!, t);
}

/** Privat (Fahrtkostenbeteiligung) geht nur mit dem Auto – zu Fuß und mit dem Rad fallen keine nennenswerten Fahrtkosten an */
export function checkTradeModes(status: TradeStatus | null | undefined, modes: string[]) {
  if (status === 'none' && modes.some(m => m !== 'car')) fail(400, 'mode_trade', 'Privat ohne Gewerbe geht nur mit dem Auto. Zu Fuß oder mit dem Rad wähle „Gewerblich / Kleingewerbe“.');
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
  return { status: d.trade_status as TradeStatus, courierStatus: courierStatus(d.trade_status), proofUploaded: hasDoc(d.user_id), insuranceConfirmed: !!d.insurance_confirmed_at, dutiesConfirmed: !!d.duties_confirmed_at,
    independentConfirmed: !!one(`SELECT 1 FROM courier_confirmations WHERE user_id = ? AND checkbox_key = 'independent'`, d.user_id) };
}

/** Freigabe durch das Team erst, wenn ein angekündigter Gewerbenachweis vorliegt (private Mitnahme blockiert nicht) */
export function assertTradeReady(uid: string) {
  const d = one('SELECT trade_status FROM drivers WHERE user_id = ?', uid);
  if (d?.trade_status === 'later' && !hasDoc(uid)) fail(409, 'trade_missing', 'Der Gewerbenachweis fehlt noch. Der Kurier muss ihn erst in der App nachreichen.');
}
