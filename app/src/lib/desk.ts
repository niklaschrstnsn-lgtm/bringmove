/* Computer-Ansicht (Wunsch Eigentümer 25.12.2026): Wer am PC sitzt, sieht eine Website in voller Breite und keine Handy-App in der Mitte.
 * Gilt nur im Browser ab 1000 px, für alle Konten und Gäste. Handy, spätere Store-App und die Ansicht „Einfach & groß“ bleiben unverändert. */
import { Platform, useWindowDimensions } from 'react-native';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { shopDoor } from './door';
import { useSession } from './session';
import { easy } from './theme';

export const DESK_MIN = 1000, DESK_W = 1160;
export function useDesk(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESK_MIN && !easy.on;
}
/** Geht es um ein Geschäft? Angemeldet mit Geschäftskonto oder auf dem Weg dorthin (dann ohne Auswahl Kunde/Kurier) */
export function useShopSide(): boolean {
  const { token, me } = useSession(), path = usePathname(), q = useGlobalSearchParams<{ role?: string; ziel?: string }>();
  return token && me ? !!me.shopAccount : shopDoor || path.startsWith('/local') || q.role === 'shop' || q.ziel === 'webseite';
}
/** Vor dem ersten Bild: Am Computer startet BringMove wie eine Website, ohne Logo-Animation */
export const deskStart = () => typeof window !== 'undefined' && window.innerWidth >= DESK_MIN;
