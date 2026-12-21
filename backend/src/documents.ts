/* Prüfunterlagen von Fahrern und Unternehmen (Ausweis, Selfie, Gewerbenachweis)
 * Ordnet hochgeladene Dateien einer Prüfung zu, damit das Team sie in der Konsole ansehen kann.
 * Nur hinter Admin-/Staff-Rechten lesen; keine eigenen öffentlichen Routen hier. */
import { all, one, run, now } from './db.ts';
import { fail, str } from './domain.ts';
import { notify } from './messaging.ts';
import { unlinkSync } from 'node:fs';
import { filePath } from './files.ts';

export type DocKind = 'id_front' | 'id_back' | 'license_front' | 'license_back' | 'selfie' | 'trade_license';

/** Upload-Besitz prüfen und als Unterlage speichern. Verschiebt oder verändert keine Datei:
 * neue Prüffotos sind schon beim Hochladen privat (?purpose=document); Fotos ohne Kennzeichen (Altbestand, ältere App)
 * bleiben, wo sie sind, und sind nach dem Einreichen durch die Sperre in staff.ts geschützt (wie bisher). */
export function addDocument(uid: string, uploadId: string, kind: DocKind) {
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', uploadId, uid) ?? fail(400, 'photos', 'Foto nicht gefunden.');
  run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', uid, uploadId, kind, now());
}
const removeFile = (file?: string | null) => { if (file) { try { unlinkSync(filePath(file)); } catch { /* Datei schon weg */ } } };
/** Upload-Zeile löschen; verweist noch etwas darauf (Fremdschlüssel, z. B. zweckentfremdet als Artikelfoto), bleibt sie stehen */
const dropUploadRow = (id: string) => { try { run('DELETE FROM uploads WHERE id = ?', id); return true; } catch { return false; } };

/** Verwaiste Prüffotos (privat hochgeladen, nie eingereicht – z. B. Anmeldung abgebrochen) nach 24 Stunden löschen.
 * Betrifft nur private Dateien (erst seit dem Fotoschutz möglich); öffentliche Fotos und Altbestand werden nie angefasst. */
export const ORPHAN_MS = 24 * 3600_000;
export function cleanupOrphanDocuments(t = now()) {
  const rows = all(`SELECT u.id, u.file FROM uploads u WHERE u.file LIKE 'private/%' AND u.created_at < ?
    AND NOT EXISTS (SELECT 1 FROM driver_documents d WHERE d.upload_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM companies c WHERE c.trade_license_upload = u.id)`, t - ORPHAN_MS);
  let deleted = 0;
  for (const r of rows) if (dropUploadRow(r.id)) { removeFile(r.file); deleted++; } // noch woanders benutzt → nicht verwaist, bleibt
  return { deleted };
}

/** Kontolöschung: nur NEUE (private) Prüfunterlagen und nicht eingereichte private Prüffotos – Einträge und Dateien.
 * Altbestand (vor dem Fotoschutz eingereicht, liegt im öffentlichen Ordner) bleibt vorerst unangetastet,
 * bis Fristen und Migration freigegeben sind (docs/FOTOSCHUTZ_ANALYSE.md Abschnitt 12).
 * Läuft in der Transaktion von DELETE /api/me; liefert die Dateien, die danach mit removeDocumentFiles gelöscht werden. */
export function forgetDocumentsOf(uid: string): string[] {
  const ups = all(`SELECT id, file FROM uploads WHERE user_id = ? AND file LIKE 'private/%'`, uid);
  for (const u of ups) {
    run('DELETE FROM driver_documents WHERE user_id = ? AND upload_id = ?', uid, u.id);
    run('UPDATE companies SET trade_license_upload = NULL WHERE user_id = ? AND trade_license_upload = ?', uid, u.id);
    dropUploadRow(u.id); // die Datei wird in jedem Fall gelöscht (removeDocumentFiles)
  }
  return ups.map(u => u.file as string);
}
export const removeDocumentFiles = (files: string[]) => files.forEach(removeFile);

/** Live-Selfie durch das Team prüfen: freigeben ('ok') oder ablehnen (wieder 'due', mit Grund) */
export function reviewSelfie(uid: string, approve: boolean, reason?: string) {
  const d = one('SELECT selfie_status FROM drivers WHERE user_id = ?', uid) ?? fail(404, 'not_found', 'Kurier nicht gefunden.');
  if (d!.selfie_status !== 'checking') fail(409, 'state', 'Für dieses Konto liegt kein Selfie zur Prüfung vor.');
  if (approve) {
    run(`UPDATE drivers SET selfie_status = 'ok', last_selfie_at = ? WHERE user_id = ?`, now(), uid);
    notify(uid, { type: 'selfie_ok', title: 'Live-Selfie bestätigt', body: 'Du kannst wieder online gehen.', important: true });
  } else {
    const why = str({ reason }, 'reason', { min: 5, max: 200 });
    run(`UPDATE drivers SET selfie_status = 'due', online = 0 WHERE user_id = ?`, uid);
    notify(uid, { type: 'selfie_due', title: 'Live-Selfie nicht bestätigt', body: `${why} Bitte nimm ein neues Selfie auf.`, important: true });
  }
}

/** Datenschutz: Ausweis-Rückseite und Führerschein 30 Tage nach der Freigabe löschen.
 * Die Ausweis-Vorderseite bleibt für den Selfie-Abgleich, der Gewerbenachweis als Nachweis gegenüber Behörden. */
export const DOC_RETENTION_MS = 30 * 86400_000;
const PURGE_KINDS = `'id_back','license_front','license_back'`;
export function cleanupDocuments(t = now()) {
  const rows = all(`SELECT dd.id, dd.upload_id, u.file FROM driver_documents dd JOIN drivers d ON d.user_id = dd.user_id
    LEFT JOIN uploads u ON u.id = dd.upload_id
    WHERE dd.kind IN (${PURGE_KINDS}) AND d.verification = 'verified' AND COALESCE(d.verified_at, dd.created_at) < ?`, t - DOC_RETENTION_MS);
  for (const r of rows) {
    removeFile(r.file);
    run('DELETE FROM driver_documents WHERE id = ?', r.id);
    if (r.upload_id && !one('SELECT 1 FROM driver_documents WHERE upload_id = ?', r.upload_id)) run('DELETE FROM uploads WHERE id = ?', r.upload_id);
  }
  return { deleted: rows.length };
}
