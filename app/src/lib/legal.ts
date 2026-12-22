/* Rechtstexte (AGB, Datenschutzerklärung, Impressum) stehen auf der Website und werden von dort geöffnet,
 * damit es nur eine gültige Fassung gibt. Web-App unter bringmove.de/app → gleiche Domain. */
import { Linking, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get, isDemo } from '@/lib/api';

function siteUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv;
  if (process.env.EXPO_PUBLIC_API_URL === 'same-origin' && Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  return 'https://bringmove.de';
}
export const SITE_URL = siteUrl().replace(/\/$/, '');

export const LEGAL = { agb: '/agb/', datenschutz: '/datenschutz/app/', impressum: '/impressum/' } as const;
export type LegalPage = keyof typeof LEGAL;
export const LEGAL_LABEL: Record<LegalPage, string> = { agb: 'AGB', datenschutz: 'Datenschutzerklärung', impressum: 'Impressum' };

export function openLegal(page: LegalPage) {
  const url = SITE_URL + LEGAL[page];
  if (Platform.OS === 'web' && typeof window !== 'undefined') { window.open(url, '_blank', 'noopener'); return; }
  void Linking.openURL(url);
}

/** Widerrufsbelehrung: Text ist noch ein ungeprüfter Entwurf (docs/texte/RECHTSTEXTE_ENTWURF.md Teil B) → nur in der Demo sichtbar.
 * Erst nach anwaltlicher Prüfung und Freigabe des Eigentümers auf true setzen und den Entwurfs-Hinweis in app/withdrawal.tsx entfernen. */
const WITHDRAWAL_APPROVED = false;
export const showWithdrawal = () => WITHDRAWAL_APPROVED || isDemo();

/** Sind die AGB schon veröffentlicht? Solange nicht (LAUNCH_MODE waitlist/open): keine AGB-Links und keine AGB-Zustimmung. */
export function useTermsLive() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ terms?: boolean }>('/meta'), staleTime: 3600_000 });
  return meta.data?.terms !== false;
}
