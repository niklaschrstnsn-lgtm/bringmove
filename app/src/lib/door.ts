/* Eigener Eingang für Geschäfte im Vorstart (backend/src/appgate.ts): Kunden und Kuriere stehen noch auf der Warteliste, Geschäfte dürfen schon hinein.
 * Der Server setzt dann das Cookie bm_laden (nur /app) und löscht es, sobald jemand Zugang zur ganzen App hat oder die App für alle offen ist. */
import { Platform } from 'react-native';

const web = Platform.OS === 'web' && typeof document !== 'undefined';
/** Eigene Adresse für Geschäfte (laden.bringmove.de oder bringmove.de/laden, backend/src/hosts.ts; der Server kennzeichnet die Seite): bleibt im Browser, auch wenn BringMove als App installiert ist */
export const shopSite = web && (/^\/laden(\/|$)/.test(location.pathname) || !!document.querySelector('meta[name="bm-laden"]'));
/** true = nur der Bereich für Geschäfte ist offen */
export const shopDoor = shopSite || (web && /(?:^|;\s*)bm_laden=\d/.test(document.cookie));
/** Auf diesem Gerät ist ein Geschäft angemeldet: bringmove.de/app führt künftig direkt dorthin statt auf „Die App startet bald“ */
export const rememberShop = () => { if (shopDoor) document.cookie = `bm_laden=2; Path=${/^\/(app|laden)(\/|$)/.test(location.pathname) ? '/app' : '/'}; Max-Age=${90 * 86400}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; };
/** Zurück zur Website: die Startseite der App ist noch zu */
export const leaveToSite = () => { if (web) location.assign('/geschaeft-eintragen/'); };
/** Seiten, die im Eingang ohne Anmeldung offen sind */
export const doorPath = (p: string) => /^\/(login|register|forgot|reset|email-confirm|help|local|shop)(\/|$)/.test(p);
