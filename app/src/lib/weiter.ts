/* Marktplatz als Gast (Wunsch Eigentümer 25.12.2026, wie bei Kleinanzeigen): Ansehen und Suchen geht ohne Konto, alles andere erst nach dem Anmelden.
 * weiter = Seite, auf der es nach Anmeldung oder Registrierung weitergeht. Steht in der Adresse, damit sie ein Neuladen übersteht. */
import { router } from 'expo-router';
import { homePath, marketPath } from '@/lib/session';
import type { Me } from '@/lib/api';

/** Nur eigene Marktplatz-Seiten, nie eine fremde Adresse */
const OWN = /^\/market(\/(sell(\?kind=wanted)?|mine|searches|business|payouts|(item|seller|purchase|receipt|kaufbeleg)\/[\w-]+))?$/;
export const backTo = (v?: string | string[]) => (typeof v === 'string' && OWN.test(v) ? v : undefined);

/** Startseite des Kontos öffnen und darüber die gemerkte Seite: „Zurück“ führt dann in den eigenen Bereich */
export function openAfterLogin(me: Me, weiter?: string | string[], ziel?: string) {
  const to = backTo(weiter);
  router.replace(homePath(me, ziel));
  if (to === '/market') router.navigate(marketPath(me) as any); else if (to) router.push(to as any);
}
