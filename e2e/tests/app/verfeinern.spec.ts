/* Anfrage verfeinern: Zusatzangaben des Kunden; der Kurier sieht vor der Buchung die Art und den Umgang, aber nicht Zugang und Ansprechpartner */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, back, fill, tap, pickSlot, publish, goOnline } from './helpers';

test('Kunde macht genaue Angaben, sieht sie in der Übersicht und im Auftrag; der Kurier sieht vor der Buchung nur, was er zum Anbieten braucht', async ({ page }) => {
  const errors = watchErrors(page);
  const seen = (t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
  await open(page);
  await register(page, 'customer', { first: 'Fina', last: 'Genau', email: email('kunde') });
  await verifyCustomer(page);
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  // Art des Möbelstücks füllt die leere Bezeichnung
  await btn(page, 'Kommode').click();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Kommode');
  await page.getByRole('button', { name: /^Größe/ }).filter({ visible: true }).first().click();
  await page.getByText(/^Mittel \(z\. B\. Stuhl\)/).last().click();
  await btn(page, 'Weitere Angaben').click();
  await page.getByRole('checkbox', { name: /^Zerbrechlich/ }).filter({ visible: true }).click();
  await btn(page, /Weiter$/).click();
  await expect(page.getByText('Schritt 2 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12');
  await fill(page, 'PLZ', '64285');
  await btn(page, 'Übergabeort und Zugang').click();
  await btn(page, 'Aus der Wohnung').click();
  await fill(page, 'Zugang bei der Abholung (optional)', 'Hinterhaus, Klingel unten links');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await btn(page, /Weiter$/).click();
  await expect(page.getByText('Schritt 3 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  await btn(page, 'Übergabeort, Zugang und Ansprechpartner').click();
  await btn(page, 'In die Wohnung').click();
  await fill(page, 'Ansprechpartner vor Ort (optional)', 'Moritz Nachbar');
  await tap(page, 'Morgen'); await pickSlot(page);
  await btn(page, /Weiter$/).click();
  await expect(page.getByText('Schritt 4 von 4').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Prüfe deine Anfrage.').filter({ visible: true })).toBeInViewport(); // jeder Schritt beginnt oben
  await expect(seen(/Zerbrechlich/i)).toBeVisible();
  await expect(seen('Moritz Nachbar')).toBeVisible();
  await publish(page);
  // Kunde sieht im Auftrag alles
  await page.getByText('Kommode', { exact: true }).filter({ visible: true }).first().click();
  await expect(seen('Hinterhaus, Klingel unten links')).toBeVisible();
  await expect(seen('Moritz Nachbar')).toBeVisible();
  await back(page);
  await logout(page);

  await register(page, 'driver', { first: 'Kim', last: 'Kurier', email: email('fahrer'), phone: '0151 77778888' });
  await onboardDriver(page);
  await goOnline(page);
  await page.getByText('Kommode', { exact: true }).last().click();
  await expect(seen(/Kommode · zerbrechlich/)).toBeVisible();
  await expect(seen(/Abholung: Aus der Wohnung/)).toBeVisible();
  await expect(page.getByText(/Hinterhaus/)).toHaveCount(0);
  await expect(page.getByText(/Moritz/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
