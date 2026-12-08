/* Prüfunterlagen von Fahrern und Unternehmen (Ausweis, Selfie, Gewerbenachweis)
 * Ordnet hochgeladene Dateien einer Prüfung zu, damit das Team sie in der Konsole ansehen kann.
 * Nur hinter Admin-/Staff-Rechten lesen; keine eigenen öffentlichen Routen hier. */
import { all, one, run, now } from './db.ts';
import { config } from './config.ts';
import { fail, str } from './domain.ts';
import { notify } from './messaging.ts';
import { unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

export type DocKind = 'id_front' | 'id_back' | 'license_front' | 'license_back' | 'selfie' | 'trade_license';

/** Upload-Besitz prüfen und als Unterlage speichern */
export function addDocument(uid: string, uploadId: string, kind: DocKind) {
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', uploadId, uid) ?? fail(400, 'photos', 'Foto nicht gefunden.');
  run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', uid, uploadId, kind, now());
}

/** Alle Unterlagen eines Kontos, neueste zuerst */
export function driverDocuments(uid: string): { kind: DocKind; url: string; mime: string; uploadedAt: number }[] {
  return all(`SELECT d.kind, d.created_at, u.file, u.mime FROM driver_documents d JOIN uploads u ON u.id = d.upload_id
              WHERE d.user_id = ? ORDER BY d.created_at DESC, d.id DESC`, uid)
    .map(r => ({ kind: r.kind, url: `${config.publicUrl}/uploads/${r.file}`, mime: r.mime, uploadedAt: r.created_at }));
}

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
    if (r.file) { try { unlinkSync(resolve(config.uploadDir, r.file)); } catch { /* Datei schon weg */ } }
    run('DELETE FROM driver_documents WHERE id = ?', r.id);
    if (r.upload_id && !one('SELECT 1 FROM driver_documents WHERE upload_id = ?', r.upload_id)) run('DELETE FROM uploads WHERE id = ?', r.upload_id);
  }
  return { deleted: rows.length };
}
