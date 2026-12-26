import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, tap } from './helpers';

// Anzeigen-Link als Startpunkt: Titel, Kategorie und Größe kommen als Vorschlag aus der Adresse (Anzeige wird nicht abgerufen)
test('Kunde fügt Kleinanzeigen-Link ein → Bezeichnung, Kategorie und Größe vorgeschlagen, Link in der Übersicht', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Lia', last: 'Link', email: email('link') });
  await verifyCustomer(page);
  await btn(page, 'Anfrage starten').click();
  await btn(page, 'Online gekauft? Link einfügen').click();
  await fill(page, 'Link zur Anzeige (optional)', 'https://www.kleinanzeigen.de/s-anzeige/ecksofa-grau-mit-schlaffunktion/2934567890-88-4973');
  await expect(page.getByText(/^Ausgefüllt: Bezeichnung, Kategorie, Größe, Gewicht \(schwer\), 1 Helfer\. Bitte prüfen\.$/).filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Ecksofa grau mit schlaffunktion');
  await expect(page.getByText(/^Groß \(z\. B\. Waschmaschine\)/).filter({ visible: true }).first()).toBeVisible();
  // Eigene Bezeichnung bleibt, auch wenn der Link danach geändert wird
  await fill(page, 'Bezeichnung', 'Ecksofa');
  await fill(page, 'Link zur Anzeige (optional)', 'https://www.ebay.de/itm/Waschmaschine-Bosch/1234567');
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Ecksofa');
  await expect(page.getByText(/^Link von eBay erkannt\.|^Ausgefüllt/).filter({ visible: true })).toBeVisible();
  // Fremde Links werden abgelehnt
  await fill(page, 'Link zur Anzeige (optional)', 'https://example.com/sofa');
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Erlaubt sind Links zu Kleinanzeigen, eBay, Facebook Marketplace, Vinted und markt.de.').filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kunde fügt den Anzeigentext dazu → Preis, Maße, Ort und Stockwerk sind ausgefüllt, eigene Eingaben bleiben', async ({ page }) => {
  const errors = watchErrors(page);
  const field = (l: string) => page.getByLabel(l, { exact: true }).filter({ visible: true }).last();
  await open(page);
  await register(page, 'customer', { first: 'Tom', last: 'Text', email: email('text') });
  await verifyCustomer(page);
  // Link schon im Suchfeld der Startseite
  await field('Was soll transportiert werden?').fill('https://www.kleinanzeigen.de/s-anzeige/kuehlschrank-neuwertig/2934567890-88-4973');
  await btn(page, 'Anfrage starten').click();
  await expect(field('Bezeichnung')).toHaveValue('Kühlschrank neuwertig');
  await expect(page.getByRole('radio', { name: 'Kategorie Elektrogeräte' }).filter({ visible: true })).toBeChecked();
  await field('Text der Anzeige (optional)').fill('VB 120 €\n64285 Darmstadt - Bessungen\nNeupreis 499 €. Steht im 3. OG ohne Aufzug. Maße: 60 x 65 x 185 cm.\nAbholung: Heidelberger Straße 12');
  await expect(page.getByText(/^Ausgefüllt: .*Warenwert 120,00\s€.*Maße 60 × 65 × 185 cm/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/^Noch offen: Lieferadresse, Zeit$/).filter({ visible: true })).toBeVisible();
  // Eigene Angaben gewinnen, auch wenn der Text danach noch einmal geändert wird
  await fill(page, 'Bezeichnung', 'Mein Kühlschrank');
  await page.getByRole('radio', { name: /^Mittel – / }).filter({ visible: true }).click();
  await field('Text der Anzeige (optional)').fill('VB 100 €\n64285 Darmstadt - Bessungen\nSteht im 2. OG mit Aufzug.');
  await expect(field('Bezeichnung')).toHaveValue('Mein Kühlschrank');
  await expect(page.getByRole('radio', { name: /^Mittel – / }).filter({ visible: true })).toBeChecked();
  await btn(page, /Weiter$/).click();
  await expect(page.getByText('Schritt 2 von 4').filter({ visible: true })).toBeVisible();
  await expect(field('PLZ')).toHaveValue('64285');
  await expect(field('Straße und Hausnummer')).toHaveValue('Heidelberger Straße 12');
  await expect(page.getByText('2. OG', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
