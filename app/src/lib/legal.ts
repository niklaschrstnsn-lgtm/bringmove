/* Rechtstexte (AGB, Datenschutzerklärung, Impressum) stehen auf der Website und werden von dort geöffnet,
 * damit es nur eine gültige Fassung gibt. Web-App unter bringmove.de/app → gleiche Domain. */
import { Linking, Platform } from 'react-native';

function siteUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv;
  if (process.env.EXPO_PUBLIC_API_URL === 'same-origin' && Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  return 'https://bringmove.de';
}
export const SITE_URL = siteUrl().replace(/\/$/, '');

export const LEGAL = { agb: '/agb/', datenschutz: '/datenschutz/', impressum: '/impressum/' } as const;
export type LegalPage = keyof typeof LEGAL;
export const LEGAL_LABEL: Record<LegalPage, string> = { agb: 'AGB', datenschutz: 'Datenschutzerklärung', impressum: 'Impressum' };

export function openLegal(page: LegalPage) {
  const url = SITE_URL + LEGAL[page];
  if (Platform.OS === 'web' && typeof window !== 'undefined') { window.open(url, '_blank', 'noopener'); return; }
  void Linking.openURL(url);
}
