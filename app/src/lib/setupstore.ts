/* Zwischenstand der Laden-Einrichtung auf diesem Gerät, je Konto. Er verschwindet nach dem Absenden, beim Abmelden und nach 30 Tagen.
 * Eigene Datei, weil session.tsx beim Abmelden löscht und selbst von lib/shops.ts gebraucht wird (sonst entsteht ein Import-Kreis). */
import { storage } from './api';

const KEEP = 30 * 86400_000;
// Zwei Einträge: Die langen Texte sollen am Handy nicht verhindern, dass der Rest gemerkt wird
const key = (uid: string, part = '') => `bringmove.laden.${uid.replace(/[^A-Za-z0-9._-]/g, '_')}${part}`;
export async function readSetup(uid: string): Promise<unknown> {
  try {
    const x = JSON.parse((await storage.get(key(uid))) ?? 'null'); if (!x?.f) return null;
    if (!(Date.now() - x.at < KEEP)) { await forgetSetup(uid); return null; }
    return { step: x.step, f: { ...x.f, ...JSON.parse((await storage.get(key(uid, '.text'))) ?? '{}') } };
  } catch { return null; }
}
export async function writeSetup(uid: string, main: object, text: object) {
  await storage.set(key(uid), JSON.stringify({ ...main, at: Date.now() })).catch(() => {});
  await storage.set(key(uid, '.text'), JSON.stringify(text)).catch(() => {});
}
export async function forgetSetup(uid: string) { await storage.del(key(uid)).catch(() => {}); await storage.del(key(uid, '.text')).catch(() => {}); }
