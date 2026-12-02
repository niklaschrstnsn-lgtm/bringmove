/* Link zur Verkaufsanzeige (freiwillig) und Gewichtseinschätzung bei der Buchung.
 *
 * Der Kunde kann den Link zur Anzeige einfügen, damit der Fahrer Fotos, Beschreibung und Maße selbst ansieht
 * und der Verkäufer nicht ständig gefragt werden muss. Erlaubt sind nur bekannte Marktplätze (keine fremden
 * oder gefährlichen Links an Fahrer). Inhalte werden NICHT automatisch ausgelesen – der Fahrer öffnet die Anzeige selbst.
 */
import { fail } from './domain.ts';

export const AD_HOSTS: Record<string, string> = {
  'kleinanzeigen.de': 'Kleinanzeigen', 'ebay-kleinanzeigen.de': 'Kleinanzeigen', 'ebay.de': 'eBay', 'ebay.com': 'eBay',
  'facebook.com': 'Facebook Marketplace', 'fb.com': 'Facebook Marketplace', 'vinted.de': 'Vinted', 'markt.de': 'markt.de',
};

/** Prüft und normalisiert den Link; liefert null, wenn leer */
export function adUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (s.length > 500) fail(400, 'ad_url', 'Der Link ist zu lang.');
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return fail(400, 'ad_url', 'Bitte füge einen gültigen Link zur Anzeige ein.'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') fail(400, 'ad_url', 'Bitte füge einen gültigen Link zur Anzeige ein.');
  if (!adSite(u.hostname)) fail(400, 'ad_url', 'Erlaubt sind Links zu Kleinanzeigen, eBay, Facebook Marketplace, Vinted und markt.de.');
  u.protocol = 'https:';
  u.username = ''; u.password = '';
  return u.toString();
}
/** Name des Marktplatzes zu einem Hostnamen (auch Subdomains wie www. oder m.) */
export function adSite(host: string): string | null {
  const h = host.toLowerCase();
  for (const d of Object.keys(AD_HOSTS)) if (h === d || h.endsWith(`.${d}`)) return AD_HOSTS[d];
  return null;
}

export const WEIGHTS = ['light', 'medium', 'heavy', 'unknown'] as const;
export type Weight = typeof WEIGHTS[number];
export function weightFrom(raw: unknown): Weight | null {
  if (raw == null || raw === '') return null;
  if (!(WEIGHTS as readonly string[]).includes(String(raw))) fail(400, 'validation', 'Bitte schätze das Gewicht ein.');
  return raw as Weight;
}
