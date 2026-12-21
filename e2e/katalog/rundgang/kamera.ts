/* Kamera für den Seitenrundgang: jede Route bekommt ein Bild unter ihrem Routennamen und eine Zeile im Protokoll.
 * Seiten werden innerhalb der App angesprungen (history.pushState), weil ein Neuladen die Demo auf die Startseite leitet. */
import { type Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';

export const OUT = process.env.KATALOG_OUT ?? new URL('../../katalog-out/', import.meta.url).pathname;
mkdirSync(OUT + 'app', { recursive: true });
mkdirSync(OUT + 'konsole', { recursive: true });

const slug = (route: string) => route.replace(/[()]/g, '').replace(/\[([^\]]+)\]/g, '_$1_').replace(/[/]+/g, '__').replace(/_+$/, '') || 'start';

export type Eintrag = { bereich: 'app' | 'konsole'; route: string; datei: string; url: string; rolle: string; zustand: string; weg: 'Bedienung' | 'direkt angesprungen'; bedienelemente?: string[]; fehler?: string };
export function protokoll(e: Eintrag) { appendFileSync(OUT + 'rundgang.jsonl', JSON.stringify(e) + '\n'); }

export class Kamera {
  constructor(private page: Page, private bereich: 'app' | 'konsole', public rolle = 'abgemeldet') {}
  /** Aktuelle Seite aufnehmen */
  async bild(route: string, zustand: string, weg: Eintrag['weg'] = 'Bedienung', zusatz = '') {
    await this.page.waitForTimeout(900);
    const datei = `${this.bereich}/${slug(route)}${zusatz ? '--' + zusatz : ''}.jpg`;
    await this.page.screenshot({ path: OUT + datei, type: 'jpeg', quality: 72 });
    const u = new URL(this.page.url());
    // Sichtbare Bedienelemente (Knöpfe, Links, Reiter, Eingabefelder) als Grundlage für den Funktionskatalog
    const bedienelemente = await this.page.evaluate(() => {
      const vis = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const name = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const out = new Set<string>();
      document.querySelectorAll('button,[role=button],a[href],[role=tab],[role=link],[role=checkbox],[role=radio],[role=switch],input,textarea,select').forEach(e => { if (vis(e)) { const n = name(e); if (n) out.add(n); } });
      return [...out].slice(0, 60);
    }).catch(() => [] as string[]);
    protokoll({ bereich: this.bereich, route, datei, url: u.pathname + u.search + u.hash, rolle: this.rolle, zustand, weg, bedienelemente });
  }
  /** App: Seite innerhalb der App anspringen und aufnehmen; Fehler werden protokolliert, der Rundgang läuft weiter */
  async springe(route: string, url: string, zustand: string, zusatz = '') {
    try {
      await this.page.evaluate(x => { history.pushState(null, '', x); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, url);
      await this.page.waitForTimeout(600);
      await this.bild(route, zustand, 'direkt angesprungen', zusatz);
    } catch (e) {
      protokoll({ bereich: this.bereich, route, datei: '', url, rolle: this.rolle, zustand, weg: 'direkt angesprungen', fehler: String(e).slice(0, 300) });
    }
  }
  /** App: innerhalb der App wechseln, ohne Bild */
  async geh(url: string) {
    await this.page.evaluate(x => { history.pushState(null, '', x); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, url);
    await this.page.waitForTimeout(700);
  }
  /** Schritt, der scheitern darf: Fehler ins Protokoll, Rundgang läuft weiter */
  async versuch(route: string, zustand: string, f: () => Promise<unknown>) {
    try { await f(); return true; }
    catch (e) { protokoll({ bereich: this.bereich, route, datei: '', url: this.page.url(), rolle: this.rolle, zustand, weg: 'Bedienung', fehler: String(e).slice(0, 300) }); return false; }
  }
}
