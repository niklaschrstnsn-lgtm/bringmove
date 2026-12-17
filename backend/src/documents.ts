/* Prüfunterlagen von Fahrern und Unternehmen (Ausweis, Selfie, Gewerbenachweis)
 * Ordnet hochgeladene Dateien einer Prüfung zu, damit das Team sie in der Konsole ansehen kann.
 * Nur hinter Admin-/Staff-Rechten lesen; keine eigenen öffentlichen Routen hier. */
import { all, one, run, now } from './db.ts';
import { fail, str } from './domain.ts';
import { notify } from './messaging.ts';
import { unlinkSync, existsSync, renameSync, copyFileSync } from 'node:fs';
import { filePath, isPrivateFile, privateName } from './files.ts';

export type DocKind = 'id_front' | 'id_back' | 'license_front' | 'license_back' | 'selfie' | 'trade_license';

/** Upload-Besitz prüfen und als Unterlage speichern.
 * Kam das Foto ohne ?purpose=document (z. B. ältere App-Version), wird es jetzt in den privaten Ordner verschoben.
 * Bereits vorher eingereichte Unterlagen (Altbestand im öffentlichen Ordner) werden nicht angefasst –
 * sie bleiben durch die Sperre in staff.ts geschützt, bis eine Umlagerung ausdrücklich freigegeben ist. */
export function addDocument(uid: string, uploadId: string, kind: DocKind) {
  const u = one('SELECT file FROM uploads WHERE id = ? AND user_id = ?', uploadId, uid) ?? fail(400, 'photos', 'Foto nicht gefunden.');
  if (!isPrivateFile(u!.file) && !one('SELECT 1 FROM driver_documents WHERE upload_id = ?', uploadId)) makePrivate(uploadId, u!.file);
  run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', uid, uploadId, kind, now());
}
function makePrivate(uploadId: string, file: string) {
  const stored = privateName(file), from = filePath(file), to = filePath(stored);
  if (existsSync(from)) {
    // rename klappt auf derselben Festplatte; sonst kopieren + löschen. Scheitert das, bricht die Anfrage ab (Foto bleibt unzugeordnet)
    try { renameSync(from, to); } catch { copyFileSync(from, to); unlinkSync(from); }
  }
  run('UPDATE uploads SET file = ? WHERE id = ?', stored, uploadId);
}
const removeFile = (file?: string | null) => { if (file) { try { unlinkSync(filePath(file)); } catch { /* Datei schon weg */ } } };
/** Upload-Zeile löschen; verweist noch etwas darauf (Fremdschlüssel, z. B. zweckentfremdet als Artikelfoto), bleibt sie stehen */
const dropUploadRow = (id: string) => { try { run('DELETE FROM uploads WHERE id = ?', id); return true; } catch { return false; } };

/** Verwaiste Prüffotos (privat hochgeladen, nie eingereicht – z. B. Anmeldung abgebrochen) nach 24 Stunden löschen.
 * Betrifft nur private Dateien; öffentliche Fotos und Altbestand werden nie angefasst. */
export const ORPHAN_MS = 24 * 3600_000;
export function cleanupOrphanDocuments(t = now()) {
  const rows = all(`SELECT u.id, u.file FROM uploads u WHERE u.file LIKE 'private/%' AND u.created_at < ?
    AND NOT EXISTS (SELECT 1 FROM driver_documents d WHERE d.upload_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM companies c WHERE c.trade_license_upload = u.id)`, t - ORPHAN_MS);
  let deleted = 0;
  for (const r of rows) if (dropUploadRow(r.id)) { removeFile(r.file); deleted++; } // noch woanders benutzt → nicht verwaist, bleibt
  return { deleted };
}

/** Kontolöschung: alle Prüfunterlagen des Kontos (Einträge + Dateien, auch Altbestand) und nicht eingereichte private Fotos.
 * Läuft in der Transaktion von DELETE /api/me; liefert die Dateien, die danach mit removeDocumentFiles gelöscht werden.
 * Aufbewahrungspflichten: derzeit keine im Code – Fristen klärt der Anwalt (docs/FOTOSCHUTZ_ANALYSE.md). */
export function forgetDocumentsOf(uid: string): string[] {
  const ups = all(`SELECT u.id, u.file FROM uploads u WHERE u.user_id = ?
    AND (u.file LIKE 'private/%' OR EXISTS (SELECT 1 FROM driver_documents d WHERE d.upload_id = u.id))`, uid);
  run('DELETE FROM driver_documents WHERE user_id = ?', uid);
  run('UPDATE companies SET trade_license_upload = NULL WHERE user_id = ?', uid);
  for (const u of ups) dropUploadRow(u.id); // die Datei wird in jedem Fall gelöscht (removeDocumentFiles)
  return ups.map(u => u.file as string);
}
export const removeDocumentFiles = (files: string[]) => files.forEach(removeFile);

/** Live-Selfie durch das Team prüfen: freigeben ('ok') oder ablehnen (wieder 'due', mit Grund) */
export function reviewSelfie(uid: string, approve: boolean, reason?: string) {
  const d = one('SELECT selfie_status FROM drivers WHERE user_id = ?', uid) ?? fail(404, 'not_found', 'Fahrer nicht gefunden.');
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
