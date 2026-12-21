import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, tap } from './helpers';

// Anzeigen-Link als Startpunkt: Titel, Kategorie und Größe kommen als Vorschlag aus der Adresse (Anzeige wird nicht abgerufen)
test('Kunde fügt Kleinanzeigen-Link ein → Bezeichnung, Kategorie und Größe vorgeschlagen, Link in der Übersicht', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Lia', last: 'Link', email: email('link') });
  await verifyCustomer(page);
  await tap(page, 'Transport anfragen');
  await expect(page.getByText('Online gekauft? Link einfügen').filter({ visible: true })).toBeVisible();
  await fill(page, 'Link zur Anzeige (optional)', 'https://www.kleinanzeigen.de/s-anzeige/ecksofa-grau-mit-schlaffunktion/2934567890-88-4973');
  await expect(page.getByText(/Link von Kleinanzeigen erkannt\. Bezeichnung, Kategorie und Größe haben wir vorgeschlagen/).filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Ecksofa grau mit schlaffunktion');
  await expect(page.getByText(/^Groß \(z\. B\. Waschmaschine\)/).filter({ visible: true }).first()).toBeVisible();
  // Eigene Bezeichnung bleibt, auch wenn der Link danach geändert wird
  await fill(page, 'Bezeichnung', 'Ecksofa');
  await fill(page, 'Link zur Anzeige (optional)', 'https://www.ebay.de/itm/Waschmaschine-Bosch/1234567');
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Ecksofa');
  await expect(page.getByText(/^Link von eBay erkannt\. Der Kurier/).filter({ visible: true })).toBeVisible();
  // Fremde Links werden abgelehnt
  await fill(page, 'Link zur Anzeige (optional)', 'https://example.com/sofa');
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Erlaubt sind Links zu Kleinanzeigen, eBay, Facebook Marketplace, Vinted und markt.de.').filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});
