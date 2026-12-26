/* Wege durch die Konsole: links (am Handy unter „Mehr“) stehen die Bereiche, oben auf der Seite ihre Unterseiten */
import { expect, type Page } from '@playwright/test';

const AREA: Record<string, string> = {
  'Alle Zahlen': 'Cockpit', Jarvis: 'Cockpit', 'Gemeldete Aufträge': 'Aufträge', 'Support-Chat': 'Nachrichten', Tickets: 'Nachrichten', Textbausteine: 'Nachrichten',
  Prüfungen: 'Personen', Nutzer: 'Personen', Kuriere: 'Personen', 'Gemeldete Nutzer': 'Personen', Bewertungen: 'Personen', Warteliste: 'Personen',
  Läden: 'Geschäfte', Webseiten: 'Geschäfte', Anzeigen: 'Geschäfte', Händler: 'Geschäfte', Zahlungen: 'Geld', Auszahlungen: 'Geld', Rückforderungen: 'Geld', Werbung: 'Statistik',
  Schalter: 'Einstellungen', 'Gebiete & Nachfrage': 'Einstellungen', Team: 'Einstellungen', 'Audit-Protokoll': 'Einstellungen', 'Mein Zugang': 'Einstellungen',
};
/** Name mit oder ohne Zahl dahinter („Tickets 2“) */
export const named = (name: string) => new RegExp(`^${name.replace(/[&-]/g, '\\$&')}(\\s*\\d+)?$`);
export const haupt = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' });
export const unter = (page: Page, name: string) => page.getByRole('navigation', { name: 'Unterbereiche' }).getByRole('link', { name: named(name) });

/** Seite über das Menü öffnen, am Computer erst der Bereich, dann die Unterseite */
export async function zu(page: Page, seite: string) {
  if ((page.viewportSize()?.width ?? 1360) <= 820) {
    await page.getByRole('button', { name: 'Menü öffnen' }).click();
    await haupt(page).getByRole('link', { name: named(seite) }).click();
    return;
  }
  await haupt(page).getByRole('link', { name: named(AREA[seite] ?? seite) }).click();
  if (!AREA[seite]) return;
  await unter(page, seite).click();
  await expect(unter(page, seite)).toHaveAttribute('aria-current', 'page');
}
