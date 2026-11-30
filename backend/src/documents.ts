/* Prüfunterlagen von Fahrern und Unternehmen (Ausweis, Selfie, Gewerbenachweis)
 * Ordnet hochgeladene Dateien einer Prüfung zu, damit das Team sie in der Konsole ansehen kann.
 * Nur hinter Admin-/Staff-Rechten lesen; keine eigenen öffentlichen Routen hier. */
import { all, one, run, now } from './db.ts';
import { config } from './config.ts';
import { fail } from './domain.ts';

export type DocKind = 'id_front' | 'id_back' | 'selfie' | 'trade_license';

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
