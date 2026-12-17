/* Wo eine hochgeladene Datei liegt – öffentlich (uploadDir, unter /uploads/ abrufbar) oder privat (privateDir).
 * Private Dateien (Prüfunterlagen) stehen in uploads.file als „private/<name>“ und haben nie einen öffentlichen Link.
 * Ausgeliefert werden sie nur über /api/staff/files (staff.ts, Recht documents.read). */
import { resolve } from 'node:path';
import { config } from './config.ts';

export const PRIVATE_PREFIX = 'private/';
export const isPrivateFile = (file: string) => file.startsWith(PRIVATE_PREFIX);
export const privateName = (name: string) => PRIVATE_PREFIX + name;
/** Dateiname ohne Kennzeichen (so liegt die Datei im Ordner) */
export const bareName = (file: string) => isPrivateFile(file) ? file.slice(PRIVATE_PREFIX.length) : file;
/** Pfad auf der Festplatte – für öffentliche und private Dateien */
export const filePath = (file: string) => resolve(isPrivateFile(file) ? config.privateDir : config.uploadDir, bareName(file));

/** Startprüfung: der private Ordner darf nie in einem statisch ausgelieferten Ordner liegen (Uploads, Website, Web-App, Konsole) */
export function assertPrivateDirSafe() {
  const priv = resolve(config.privateDir);
  for (const dir of [config.uploadDir, config.websiteDir, config.webAppDir, config.consoleDir]) {
    if (!dir) continue;
    const pub = resolve(dir);
    if (priv === pub || priv.startsWith(pub + '/') || pub.startsWith(priv + '/'))
      throw new Error(`PRIVATE_DIR (${priv}) darf nicht in oder über einem öffentlichen Ordner (${pub}) liegen – Prüfunterlagen dürfen nie öffentlich sein`);
  }
}
