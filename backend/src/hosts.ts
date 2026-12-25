/* Eigene Adressen (Eigentümer 25.12.2026): Website bringmove.de, App app.bringmove.de, Bereich für Geschäfte laden.bringmove.de.
 *
 * Alles läuft weiter auf einem Server. Eingeschaltet mit APP_HOST und SHOP_HOST (beide nötig, nur der Name, z. B. app.bringmove.de); ohne sie bleibt es bei
 * bringmove.de/app und /laden. Innen heißen die Bereiche immer /app/… und /laden/… (Sperre, Dateien, Routen in app.ts): Kommt eine Anfrage auf einer der
 * eigenen Adressen an, wird der Pfad hier umgeschrieben. Alte Links leitet redirectFor weiter.
 * Die App muss dafür ohne EXPO_BASE_URL gebaut sein (scripts/build-prod.sh). Passt der Bau nicht, bleiben die Adressen aus, statt eine leere Seite zu zeigen. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from './config.ts';

type Req = { headers: Record<string, unknown> };
let on = false, siteAssets = new Set<string>(), sitePages = new Set<string>(), siteFiles = new Set<string>();

export const hostsOn = () => on;
const base = (host: string) => `${new URL(config.publicUrl).protocol}//${host}`;
/** Adresse der App bzw. des Bereichs für Geschäfte, ohne Schrägstrich am Ende */
export const appBase = () => (on ? base(config.appHost) : `${config.publicUrl}/app`);
export const shopBase = () => (on ? base(config.shopHost) : `${config.publicUrl}/laden`);

const dir = (p: string) => (p && existsSync(p) ? readdirSync(p) : []);
/** Beim Start aufrufen (buildApp): prüft Einstellungen und Bau */
export function setupHosts() {
  on = false;
  const web = config.webAppDir ? resolve(config.webAppDir) : '', index = web && resolve(web, 'index.html');
  if (!config.appHost && !config.shopHost) return;
  const why = !config.appHost || !config.shopHost ? 'APP_HOST und SHOP_HOST müssen beide gesetzt sein'
    : new Set([config.appHost, config.shopHost, new URL(config.publicUrl).host]).size < 3 ? 'APP_HOST, SHOP_HOST und PUBLIC_URL müssen verschieden sein'
    : !index || !existsSync(index) ? 'die Web-App fehlt (WEBAPP_DIR)'
    : !/"\/_expo\//.test(readFileSync(index, 'utf8')) ? 'die Web-App ist noch für /app gebaut, bitte neu bauen' : '';
  if (why) { console.warn(`Eigene Adressen bleiben aus: ${why}.`); return; }
  const site = config.websiteDir ? resolve(config.websiteDir) : '', own = new Set(dir(web));
  siteAssets = new Set(dir(site && resolve(site, 'assets')).filter(n => !existsSync(resolve(web, 'assets', n))));
  const top = dir(site).filter(n => n !== 'assets' && !own.has(n));
  siteFiles = new Set(top.filter(n => n.includes('.'))); sitePages = new Set([...top.filter(n => !n.includes('.')), 'geschaefte', 'sendung', 'console']);
  on = true;
}

/** Auf welcher eigenen Adresse kommt die Anfrage an? null = Website */
export function hostArea(req: Req): 'app' | 'laden' | null {
  const h = on ? String(req.headers.host ?? '').toLowerCase() : '';
  return !h ? null : h === config.appHost ? 'app' : h === config.shopHost ? 'laden' : null;
}
/** Wurzel des Bereichs, wie der Browser sie sieht (für Cookies und Weiterleitungen) */
export const rootOf = (req: Req, area: 'app' | 'laden' = 'app') => (hostArea(req) ? '/' : `/${area}/`);

const seg = (url: string) => { const [, a = '', b = ''] = url.split(/[?#]/, 1)[0].split('/'); return [a, b]; };
/** Fastify rewriteUrl: app.bringmove.de/login → /app/login; Schnittstelle, Fotos und Dateien der Website bleiben */
export function rewriteHost(req: Req & { url?: string }): string {
  const url = req.url ?? '/', area = hostArea(req);
  if (!area || !url.startsWith('/')) return url;
  const [a, b] = seg(url);
  return a === 'api' || a === 'uploads' || siteFiles.has(a) || (a === 'assets' && siteAssets.has(b)) ? url : `/${area}${url}`;
}
/** Weiterleitung für Pfade, die unter eine andere Adresse gehören (url = so, wie der Browser sie geschickt hat) */
export function redirectFor(req: Req, url: string): string | null {
  if (!on) return null;
  const old = /^\/(app|laden)(?=[/?#]|$)\/?/i.exec(url);
  if (old) return `${old[1].toLowerCase() === 'app' ? appBase() : shopBase()}/${url.slice(old[0].length)}`;
  return hostArea(req) && sitePages.has(seg(url)[0]) ? config.publicUrl + url : null;
}
