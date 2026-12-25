/* Geschäfte am Computer (Wunsch Eigentümer 25.12.2026): Wer am PC sitzt, bleibt auf einer Website in voller Breite und landet nicht in einer Handy-App.
 * Gilt nur im Browser ab 1000 px und nur für Geschäfte (angemeldet mit Geschäftskonto oder auf dem Weg dorthin); Handy, Kunden und Kuriere bleiben unverändert. */
import { Platform, useWindowDimensions } from 'react-native';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { shopDoor } from './door';
import { useSession } from './session';

export const DESK_MIN = 1000, DESK_W = 1160;
export function useDesk(): boolean {
  const { width } = useWindowDimensions(), { token, me } = useSession(), path = usePathname(), q = useGlobalSearchParams<{ role?: string; ziel?: string }>();
  if (Platform.OS !== 'web' || width < DESK_MIN) return false;
  return token && me ? !!me.shopAccount : shopDoor || path.startsWith('/local') || q.role === 'shop' || q.ziel === 'webseite';
}
/** Vor dem ersten Bild: Am Computer startet der Bereich für Geschäfte wie eine Website, ohne Logo-Animation */
export const deskStart = () => shopDoor && typeof window !== 'undefined' && window.innerWidth >= DESK_MIN;
