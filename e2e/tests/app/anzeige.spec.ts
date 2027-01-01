/* Anzeigen-Ausbau: mehrere Fotos auf einmal, Foto bearbeiten (drehen, zuschneiden, Titelbild), Angaben je Kategorie,
 * Anzahl, Gewicht, Werbung (Top-Anzeige, Testzahlung), Gesuch aufgeben und beantworten */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, logout, email, watchErrors, btn, fill, back, PHOTO, itemBasics, sell, skipBoost, marketPreview } from './helpers';

// Marktplatz ist vorerst aus – für diese Klicktests in der Demo eingeschaltet
test.beforeEach(async ({ page }) => { await marketPreview(page); });

async function press(page: Page, name: string | RegExp) {
  for (let i = 0; ; i++) {
    try { await page.getByRole('button', { name }).filter({ visible: true }).last().click({ timeout: 3000 }); return; }
    catch (e) { if (i >= 5) throw e; }
  }
}
const marketplace = (page: Page) => page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).last().click();
const visible = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();

test('Inserat mit mehreren Fotos, Bearbeiten, Angaben und Top-Anzeige; Gesuch aufgeben und beantworten', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('anz') });
  await verifyCustomer(page, '0151 44445555');
  await marketplace(page);
  // Marktplatz ist ein Tab: die untere Leiste bleibt sichtbar
  await expect(page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Profil' }).filter({ visible: true })).toBeVisible();
  await sell(page);

  // Zwei Fotos auf einmal auswählen
  const chooser = page.waitForEvent('filechooser');
  await btn(page, 'Fotos hinzufügen').click();
  const fc = await chooser;
  expect(fc.isMultiple()).toBe(true);
  await fc.setFiles([PHOTO, PHOTO]);
  await expect(page.getByRole('button', { name: 'Foto 2 bearbeiten' }).filter({ visible: true })).toBeVisible();
  await visible(page, 'Fotos (2/10)');

  // Foto 2: drehen, quadratisch zuschneiden, übernehmen; danach zum Titelbild machen
  await press(page, 'Foto 2 bearbeiten');
  await visible(page, 'Foto 2 von 2');
  await press(page, 'Drehen ↻');
  await press(page, 'Quadrat');
  await press(page, 'Übernehmen');
  await expect(page.getByText('Foto 2 von 2').filter({ visible: true })).toHaveCount(0);
  await press(page, 'Foto 2 bearbeiten');
  await press(page, 'Als Titelbild');
  await visible(page, 'Foto 1 von 2');
  await press(page, 'Fertig');

  // Angaben
  await fill(page, 'Titel', 'Kleiderschrank Eiche, zwei Türen');
  await press(page, /Kategorie/);
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page);
  await fill(page, 'Breite', '120');
  await fill(page, 'Höhe', '190');
  await fill(page, 'Tiefe', '60');
  await fill(page, 'Material', 'Eiche');
  await fill(page, 'Anzahl', '1');
  await fill(page, 'Preis', '150');
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await press(page, 'Schwer');
  await btn(page, 'Veröffentlichen').click();
  await visible(page, '150,00 €');
  await visible(page, 'Eingestellt: Heute');
  await visible(page, '120 × 190 × 60 cm (B × H × T)');
  await visible(page, 'Eiche');
  await visible(page, 'Schwer');

  // Werbung direkt nach dem Veröffentlichen: Top-Anzeige ist vorausgewählt (Testzahlung)
  await visible(page, 'Dein Inserat ist online');
  await expect(page.getByRole('radio', { name: 'Top-Anzeige für 4,99 €' }).filter({ visible: true }).last()).toBeChecked();
  await visible(page, /Testzahlung/);
  await press(page, 'Top-Anzeige buchen · 4,99 €');
  await visible(page, 'Top-Anzeige gebucht');
  await visible(page, /Top-Anzeige bis/);
  await press(page, /^Beleg Top-Anzeige vom/);
  await visible(page, /^BM-W-\d{4}-/);
  await visible(page, /Für diesen Kauf wurde kein echtes Geld abgebucht/);
  await back(page);
  await back(page);

  // Gesuch aufgeben (ohne Foto, ohne Budget)
  await sell(page, 'Gesuch aufgeben');
  await visible(page, 'Ich suche');
  await fill(page, 'Titel', 'Suche Kinderbett 70 × 140');
  await press(page, /Kategorie/);
  await page.getByText('Kinder & Baby', { exact: true }).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: 'Mittel', exact: true }).filter({ visible: true }).first().click();
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await visible(page, 'Gesuch veröffentlicht');
  await skipBoost(page);
  await visible(page, 'Preis offen');
  await back(page);
  await logout(page);

  // Andere Person: Gesuche filtern, Gesuch öffnen, Nachricht schreiben; Top-Anzeige steht als „Anzeige“ oben
  await register(page, 'customer', { first: 'Karl', last: 'Kauf', email: email('anz2') });
  await verifyCustomer(page, '0151 66667777');
  await marketplace(page);
  await visible(page, 'Anzeige');
  await page.getByRole('button', { name: 'Filter', exact: true }).filter({ visible: true }).last().click();
  await press(page, 'Gesuche');
  await visible(page, '1 Inserat');
  await press(page, /Suche Kinderbett/);
  await press(page, 'Ich habe das – Nachricht schreiben');
  await expect(page.getByLabel('Nachricht schreiben').filter({ visible: true }).last()).toBeVisible();
  // Gesprächspartner melden (Fahne oben rechts)
  await page.getByLabel('Nachricht schreiben').filter({ visible: true }).last().fill('Hallo, ich hätte ein Bett.');
  await page.getByRole('button', { name: 'Senden' }).filter({ visible: true }).last().click();
  await press(page, 'Gesprächspartner melden');
  await page.getByRole('radio', { name: 'Spam oder Werbung' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Melden', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText(/Gemeldet – danke!/).filter({ visible: true })).toBeVisible();
  // Schnellantworten passen zum Marktplatz (keine Transport-Sätze wie „Bitte klingeln.“)
  await expect(page.getByRole('button', { name: 'Ist das noch aktuell?' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bitte klingeln.' }).filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
