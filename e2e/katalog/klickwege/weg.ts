/* Klickwege: Jeder Schritt bekommt ein Bild. Das Element, auf das als Nächstes getippt wird, ist im Bild rot umrandet.
 * Protokoll: katalog-out/klickwege/klickwege.jsonl (eine Zeile je Schritt). Daraus baut bericht-klickwege.mjs die Übersicht. */
import { type Locator, type Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';

export const OUT = (process.env.KATALOG_OUT ?? new URL('../../katalog-out/', import.meta.url).pathname) + 'klickwege/';
mkdirSync(OUT, { recursive: true });

export type Schritt = { weg: string; titel: string; rolle: string; nr: number; datei: string; url: string; zeigt: string; aktion?: string; fehler?: string };

export class Weg {
  private nr = 0;
  constructor(private page: Page, public id: string, public titel: string, public rolle: string) {}

  /** Bild der aktuellen Seite. `ziel`: Element, auf das als Nächstes getippt wird (wird rot umrandet). */
  async bild(zeigt: string, aktion?: string, ziel?: Locator) {
    await this.page.waitForTimeout(800);
    this.nr++;
    const datei = `${this.id}/${String(this.nr).padStart(2, '0')}.jpg`;
    mkdirSync(OUT + this.id, { recursive: true });
    let markiert = false;
    if (ziel) {
      markiert = await ziel.evaluate((el: HTMLElement) => {
        el.scrollIntoView({ block: 'center' });
        el.dataset.kwOutline = el.style.outline; el.dataset.kwOffset = el.style.outlineOffset;
        el.style.outline = '4px solid #e11d48'; el.style.outlineOffset = '2px';
        return true;
      }, undefined, { timeout: 5000 }).catch(() => false);
      await this.page.waitForTimeout(250);
    }
    await this.page.screenshot({ path: OUT + datei, type: 'jpeg', quality: 72 });
    if (markiert) await ziel!.evaluate((el: HTMLElement) => { el.style.outline = el.dataset.kwOutline ?? ''; el.style.outlineOffset = el.dataset.kwOffset ?? ''; }).catch(() => {});
    const u = new URL(this.page.url());
    this.log({ nr: this.nr, datei, url: u.pathname + u.search, zeigt, aktion });
  }

  /** Bild mit markiertem Ziel, dann darauf tippen */
  async tippe(zeigt: string, aktion: string, ziel: Locator) {
    const el = await klickbar(ziel);
    await this.bild(zeigt, aktion, el);
    // Verdeckt ein gestapelter Bildschirm das Element nur scheinbar, löst ein direktes Klick-Ereignis den Knopf aus
    await el.click({ timeout: 6000 }).catch(() => el.dispatchEvent('click'));
  }

  fehler(e: unknown) { this.log({ nr: this.nr + 1, datei: '', url: this.page.url(), zeigt: '', fehler: String(e).split('\n')[0].slice(0, 300) }); }

  private log(s: Omit<Schritt, 'weg' | 'titel' | 'rolle'>) {
    appendFileSync(OUT + 'klickwege.jsonl', JSON.stringify({ weg: this.id, titel: this.titel, rolle: this.rolle, ...s }) + '\n');
  }
}

/** Unter mehreren Treffern (gestapelte Bildschirme) das Element, das wirklich angetippt werden kann */
export async function klickbar(loc: Locator) {
  for (let runde = 0; runde < 6; runde++) {
    const alle = (await loc.all()).reverse();
    for (const el of alle) if (await el.click({ trial: true, timeout: 800 }).then(() => true, () => false)) return el;
    await loc.page().waitForTimeout(500);
  }
  return loc.last();
}
