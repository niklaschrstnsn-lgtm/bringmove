/* Angefangene Abholung oder Übergabe auf diesem Gerät merken: Code, Fotos und Haken bleiben stehen, auch wenn das Handy die Seite
 * neu lädt oder man kurz woanders hinschaut. Die Fotos selbst liegen schon auf dem Server, hier stehen nur Kennung und Adresse.
 * Gelöscht wird nach dem Bestätigen, sonst nach 12 Stunden. */
import { storage } from './api';

export type HandoverPhoto = { id: string; local: string | null };
export type Handover = { code: string; photos: (HandoverPhoto | null)[]; checked: string[]; /** Kamera war offen, ein Foto kam noch nicht an */ waiting?: boolean };
const KEEP = 12 * 3600_000;
const key = (kind: string, orderId: string) => `bringmove.handover.${kind}.${orderId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export async function loadHandover(kind: string, orderId: string): Promise<Handover | null> {
  try {
    const h = JSON.parse((await storage.get(key(kind, orderId))) ?? 'null') as (Handover & { at: number }) | null;
    if (!h || typeof h.code !== 'string' || !Array.isArray(h.photos) || h.photos.length !== 2 || !Array.isArray(h.checked)) return null;
    if (!(Date.now() - h.at < KEEP)) { await forgetHandover(kind, orderId); return null; }
    return h;
  } catch { return null; }
}
export const saveHandover = (kind: string, orderId: string, h: Handover) => storage.set(key(kind, orderId), JSON.stringify({ ...h, at: Date.now() })).catch(() => {});
export const forgetHandover = (kind: string, orderId: string) => storage.del(key(kind, orderId)).catch(() => {});
