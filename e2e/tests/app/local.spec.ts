/* Eigene Webseite für Geschäfte (app/local): Testseite, Editor mit Vorschau, Bilder, Abschnitte, Veröffentlichen nur mit Bestätigung */
import { expect, test, type Page } from '@playwright/test';
import { fill, open, PHOTO, register, watchErrors } from './helpers';

const SHOTS = process.env.LOCAL_SHOTS, shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const frame = (page: Page) => page.frameLocator('iframe[title="Vorschau deiner Webseite"]').last();
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
/** team = wie im echten Betrieb prüft das Team, sonst gibt die Demo sofort frei */
async function start(page: Page, email: string, team = false) {
  await open(page, { contact: false, autoBusiness: !team }); await register(page, 'customer', { first: 'Erika', last: 'Muster', email });
  await btn(page, 'Menü öffnen').click(); await btn(page, 'Webseite für mein Geschäft').click();
  await expect(page.getByText('Deine eigene Webseite, kostenlos')).toBeVisible();
  if (SHOTS) await btn(page, 'Schließen').click({ timeout: 2000 }).catch(() => {}); // Meldung „Konto erstellt“ verdeckt sonst das Bild
}
const saved = (page: Page) => expect(page.getByText('Entwurf gespeichert').filter({ visible: true }).first()).toBeVisible();

test('Testseite öffnen, ändern und nur mit Bestätigung veröffentlichen', async ({ page }) => {
  const errors = watchErrors(page); await start(page, 'local1@test.de'); await shot(page, 'handy-start');
  await btn(page, 'Testseite öffnen').click();
  await expect(page.getByText('Beispielzahlen der Testseite, letzte 30 Tage')).toBeVisible(); await shot(page, 'handy-uebersicht');
  await btn(page, 'Bearbeiten').click(); await expect(page.getByText('Testseite zum Ausprobieren')).toBeVisible(); await shot(page, 'handy-editor');
  // Name und Farbe
  await btn(page, 'Name, Logo und Titelbild bearbeiten').click(); await fill(page, 'Name deines Geschäfts', 'Blumenhaus Sonnenschein'); await saved(page);
  await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Farben und Aufbau bearbeiten').click(); await btn(page, 'Farbe Rosé').click(); await saved(page); await shot(page, 'handy-farben');
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('h1')).toHaveText('Blumenhaus Sonnenschein'); await expect(frame(page).locator('.flag')).toContainText('frei erfunden');
  expect(await frame(page).locator('.btn.on').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(168, 50, 88)'); await shot(page, 'handy-vorschau');
  // Abschnitt verschieben und ausblenden
  await btn(page, 'Bearbeiten').click(); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Bildergalerie nach oben').click(); await page.getByRole('switch', { name: 'Produkt-Highlights anzeigen' }).filter({ visible: true }).last().click(); await saved(page);
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('#highlights')).toHaveCount(0);
  const ids = await frame(page).locator('section[data-part]').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.part)); expect(ids.indexOf('gallery')).toBeLessThan(ids.indexOf('services'));
  // Veröffentlichen: ohne Haken gesperrt
  await btn(page, 'Veröffentlichen').click(); await expect(btn(page, 'Jetzt veröffentlichen')).toBeDisabled(); await shot(page, 'handy-veroeffentlichen');
  await page.getByText('Meine Angaben stimmen, und ich darf alle Texte und Bilder verwenden.').click(); await btn(page, 'Jetzt veröffentlichen').click();
  await expect(btn(page, 'Alles veröffentlicht')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Eigene Seite von null: Vorlage, Vorschläge, Bild, fehlende Angaben, Prüfung', async ({ page }) => {
  await start(page, 'local2@test.de', true);
  await btn(page, 'Fahrradladen').click(); await fill(page, 'Name deines Geschäfts', 'Radwerk Test'); await fill(page, 'Postleitzahl', '64283'); await btn(page, 'Seite anlegen').click();
  await btn(page, 'Leistungen bearbeiten').click(); await btn(page, 'Fahrradreparatur hinzufügen').click(); await saved(page); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Bildergalerie bearbeiten').click(); const pick = page.waitForEvent('filechooser'); await btn(page, 'Bilder hinzufügen').click(); await (await pick).setFiles([PHOTO]); await expect(btn(page, 'Bild 1 löschen')).toBeVisible(); await saved(page);
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('#services h3')).toHaveText('Fahrradreparatur'); await expect(frame(page).locator('#gallery img')).toHaveCount(1); await expect(frame(page).locator('#about .hint')).toBeVisible();
  await btn(page, 'Bearbeiten').click(); await btn(page, 'Bild 1 löschen').click(); await saved(page); await expect(frame(page).locator('#gallery img')).toHaveCount(0);
  await btn(page, 'Veröffentlichen').click(); await expect(page.getByText('Das fehlt noch', { exact: true })).toBeVisible(); await shot(page, 'handy-fehlt');
  await btn(page, 'Ein paar Sätze „Über uns“ (mindestens 80 Zeichen) ergänzen').click(); await fill(page, 'Dein Text', 'Wir reparieren Räder aller Marken und beraten dich in Ruhe. Komm einfach mit deinem Rad vorbei, wir schauen es uns an.'); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Adresse und Kontakt bearbeiten').click(); await fill(page, 'Straße und Hausnummer', 'Musterweg 1'); await fill(page, 'Telefon', '06151 1234567'); await fill(page, 'E-Mail', 'rad@test.de'); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Impressum bearbeiten').click(); await fill(page, 'Firma oder Inhaber', 'Radwerk Test'); await page.getByRole('button', { name: /^Rechtsform/ }).filter({ visible: true }).last().click(); await page.getByText('Einzelunternehmen', { exact: true }).filter({ visible: true }).last().click(); await fill(page, 'Vertreten durch (Vor- und Nachname)', 'Erika Muster'); await saved(page);
  await btn(page, 'Veröffentlichen').click(); await page.getByText('Meine Angaben stimmen, und ich darf alle Texte und Bilder verwenden.').click(); await btn(page, 'Zur Prüfung senden').click();
  await expect(btn(page, 'Zur Prüfung senden')).toBeHidden(); await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Zurück').click(); await expect(page.getByText('Wird geprüft', { exact: true })).toBeVisible();
});

test.describe('am Computer', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  test('Editor zeigt Bereiche und Seite nebeneinander, ein Klick auf die Seite öffnet den Bereich', async ({ page }) => {
    const errors = watchErrors(page); await start(page, 'local3@test.de'); await btn(page, 'Testseite öffnen').click(); await expect(page.getByText('Beispielzahlen der Testseite, letzte 30 Tage')).toBeVisible(); await shot(page, 'computer-uebersicht');
    await btn(page, 'Bearbeiten').click(); await expect(frame(page).locator('h1')).toHaveText('Blumenhaus Müller'); await shot(page, 'computer-editor');
    const box = (await page.getByTestId('vorschau-flaeche').last().boundingBox())!; await page.mouse.click(box.x + 200, box.y + 300);
    await expect(page.getByText('Name, Logo und Titelbild')).toBeVisible(); await expect(page.getByLabel('Kurzer Spruch').last()).toBeVisible(); await shot(page, 'computer-kopf');
    await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Produkt-Highlights bearbeiten').click(); await shot(page, 'computer-highlights');
    await btn(page, 'Highlight 1 löschen').click(); await expect(frame(page).locator('#highlights h3')).toHaveCount(3);
    await btn(page, 'Handy').click(); await shot(page, 'computer-handyansicht'); expect(errors).toEqual([]);
  });
});
