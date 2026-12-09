/* Werbe-Quellen vereinheitlichen (utm_source aus der Landing-URL).
 * Ohne Abhängigkeiten, damit auch migrations.ts es nutzen kann. */

/** Schreibweisen, die dieselbe Plattform meinen */
const ALIAS: Record<string, string> = {
  ig: 'instagram', insta: 'instagram', 'instagram.com': 'instagram', 'l.instagram.com': 'instagram',
  tt: 'tiktok', 'tiktok.com': 'tiktok', 'tik-tok': 'tiktok',
  fb: 'facebook', 'facebook.com': 'facebook', 'm.facebook.com': 'facebook', 'l.facebook.com': 'facebook', meta: 'facebook',
  wa: 'whatsapp', 'whatsapp.com': 'whatsapp', yt: 'youtube', 'youtube.com': 'youtube', google: 'google', 'google.com': 'google',
};
/** Bezeichnung für Einträge ohne Kampagnen-Link */
export const DIRECT = 'direkt';

export function normalizeSource(v: unknown): string {
  if (typeof v !== 'string') return DIRECT;
  const s = v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').replace(/[^a-z0-9._-]/g, '').slice(0, 40);
  if (!s) return DIRECT;
  return ALIAS[s] ?? s;
}
export function normalizeTag(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 60);
  return s || null;
}
