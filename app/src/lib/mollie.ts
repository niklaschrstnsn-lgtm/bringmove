/* Weiterleitung zu Mollie (Bezahlseite, Kontoeinrichtung) – Eigentümer 22.12.2026, Schritt 3 + 4.
 * Im Browser in derselben Registerkarte (danach kommt Mollie auf unsere Rückkehrseite zurück), in der Store-App per Linking.
 * Demo/Klicktests (bringmove.preview.mollie = 1): „demo-mollie:…“-Adressen öffnen eine eigene Demo-Seite statt mollie.com. */
import { Linking, Platform } from 'react-native';
import { router } from 'expo-router';

export function openMollie(url: string) {
  if (url.startsWith('demo-mollie:')) { router.push(`/demo-mollie?u=${encodeURIComponent(url)}` as any); return; }
  if (Platform.OS === 'web') window.location.assign(url);
  else Linking.openURL(url).catch(() => {});
}
/** Rücksprung-Adresse des Servers (…/app/<pfad>) → Pfad in der App */
export const appPath = (redirect: string) => redirect.replace(/^.*?\/app(?=\/)/, '') || '/';
