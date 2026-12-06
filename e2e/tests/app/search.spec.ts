/* Marktplatz: Filter (Preis, Zustand, Umkreis), Suchauftrag speichern, Benachrichtigung bei neuem Treffer,
 * Kontaktdaten-Hinweis im Marktplatz-Chat */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, login, logout, email, watchErrors, btn, fill, tap, withPhoto, back } from './helpers';

async function press(page: Page, name: string | RegExp) {
  for (let i = 0; ; i++) {
    try { await page.getByRole('button', { name }).filter({ visible: true }).last().click({ timeout: 3000 }); return; }
    catch (e) { if (i >= 5) throw e; }
  }
}
// Über den Tab „Markt“ in der unteren Leiste
const marketplace = (page: Page) => page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).last().click();

test('Suchauftrag: mit Filtern speichern, neuer Treffer wird gemeldet, Chat warnt bei Telefonnummer', async ({ page }) => {
  const errors = watchErrors(page);
  const sucher = email('such'), verkaeufer = email('verk');
  await open(page);

  // Käuferin speichert eine Suche: „sofa“, bis 100 €, 5 km um Darmstadt-Mitte
  await register(page, 'customer', { first: 'Sina', last: 'Such', email: sucher });
  await verifyCustomer(page, '0151 77778888');
  await marketplace(page);
  await page.getByLabel('Marktplatz durchsuchen').filter({ visible: true }).fill('sofa');
  await btn(page, 'Suchen').click();
  await expect(page.getByText('Nichts gefunden').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filter', exact: true }).filter({ visible: true }).last().click();
  await fill(page, 'bis', '100');
  await press(page, /Von Stadtteil aus/);
  await page.getByText(/Darmstadt-Mitte \(64283\)/).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: '5 km', exact: true }).filter({ visible: true }).last().click();
  await expect(btn(page, 'Nähe')).toBeVisible();
  await btn(page, 'Suche speichern').click();
  await expect(page.getByText('Suchauftrag gespeichert').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Meine Suchaufträge').click();
  await expect(page.getByText('„sofa“').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/bis 100 € · 5 km um Darmstadt-Mitte/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Keine neuen Treffer').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  // Verkäufer stellt ein passendes Sofa ein (Bessungen, 90 €)
  await register(page, 'customer', { first: 'Volker', last: 'Verkauf', email: verkaeufer });
  await verifyCustomer(page, '0151 99990000');
  await marketplace(page);
  await btn(page, 'Artikel verkaufen').click();
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
  await expect(page.getByText('Titelbild').filter({ visible: true })).toBeVisible();
  await fill(page, 'Titel', 'Sofa grau, drei Sitze');
  await press(page, /Kategorie/);
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await fill(page, 'Preis', '90');
  await press(page, /Stadtteil/);
  await page.getByText(/Bessungen \(64285\)/).filter({ visible: true }).last().click();
  await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('90,00 €').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  // Käuferin: Benachrichtigung → gespeicherte Suche mit Filtern → Inserat → Chat mit Telefonnummer
  await login(page, sucher);
  await page.getByRole('button', { name: 'Benachrichtigungen', exact: true }).filter({ visible: true }).last().click();
  await tap(page, 'Neuer Treffer für „sofa“');
  await expect(page.getByText('1 Inserat').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Filter (2): Lieferung, Gesuche, Preis, Umkreis …').filter({ visible: true })).toBeVisible();
  await press(page, /Sofa grau/);
  await btn(page, 'Nachricht').click();
  const box = page.getByLabel('Nachricht schreiben').filter({ visible: true }).last();
  await box.fill('Gern! Ruf mich an: 0151 2345 6789');
  await expect(page.getByText(/Telefonnummer erkannt/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Bleib für deinen Schutz in BringMove/).filter({ visible: true }).first()).toBeVisible();
  await box.fill('Ist das Sofa noch da?');
  await expect(page.getByText(/Telefonnummer erkannt/).filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
