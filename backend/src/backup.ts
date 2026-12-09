/* Tägliche Datensicherung der Datenbank (Job `db.backup`).
 *
 * Kopiert die SQLite-Datenbank mit `VACUUM INTO` in einen konsistenten Schnappschuss neben der Datenbank
 * (`<Datenbank-Ordner>/backups/bringmove-JJJJ-MM-TT.db`) und behält die letzten `BACKUP_DAYS` Tage (Standard 7).
 * Schützt vor versehentlich gelöschten oder kaputten Daten. Gegen den Verlust der ganzen Festplatte helfen nur
 * Kopien an einem anderen Ort (Render-Snapshots / externer Speicher, siehe HUMAN_TASKS). Fotos werden nicht gesichert.
 * Läuft nicht in Tests und nicht in der Browser-Demo (dort gibt es keine Datei). */
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { db } from './db.ts';
import { config } from './config.ts';

export const backupDir = () => join(dirname(config.dbPath), 'backups');
export const backupEnabled = () => !process.env.NODE_TEST_CONTEXT && config.dbPath !== ':memory:' && config.backupDays > 0 && existsSync(config.dbPath);

/** Sicherung für heute anlegen (falls noch nicht vorhanden) und alte löschen. Gibt den Dateinamen zurück. */
export function backupDatabase(dir = backupDir(), keep = config.backupDays, today = new Date()) {
  mkdirSync(dir, { recursive: true });
  const name = `bringmove-${today.toISOString().slice(0, 10)}.db`, path = join(dir, name);
  if (!existsSync(path)) db.exec(`VACUUM INTO '${path.replace(/'/g, "''")}'`);
  const files = readdirSync(dir).filter(f => /^bringmove-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - keep))) unlinkSync(join(dir, f));
  return name;
}
/** Vorhandene Sicherungen (neueste zuerst) – für die Konsole */
export function listBackups(dir = backupDir()) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => /^bringmove-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse();
}
