/* Mehrere Gegenstände in einem Transport: Liste in der Anfrage, Anzeige für Kunde und Fahrer, Abhaken bei der Abholung */
import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, tap, withPhoto, consentWithdrawal, pickSlot } from './helpers';

async function readCode(page: Page, near: string, digits = 6) {
  await expect(page.getByText(near).filter({ visible: true }).first()).toBeVisible();
  const text = await page.locator('body').innerText();
  const m = text.slice(text.indexOf(near)).match(new RegExp(`(?:\\d\\s*){${digits}}`));
  expect(m, 'Code gefunden').toBeTruthy();
  return m![0].replace(/\s/g, '');
}

test('Kunde fragt Sessel, 3 Stühle und 2 Kartons in einem Transport an; Fahrer hakt beim Abholen alles ab', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);
  await register(page, 'customer', { first: 'Mia', last: 'Mehr', email: kunde });
  await verifyCustomer(page);
  const start = await page.getByText(/^(Jetzt Lieferung buchen|Transport anfragen)$/).filter({ visible: true }).all();
  for (const el of start) if (await el.click({ trial: true, timeout: 1500 }).then(() => true, () => false)) { await el.click(); break; }
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();

  // Liste statt Bezeichnung: die erste Position übernimmt, was schon eingetragen war
  await fill(page, 'Bezeichnung', 'Sessel');
  await page.getByRole('checkbox', { name: 'Mehrere Gegenstände in einem Transport' }).filter({ visible: true }).click();
  await expect(page.getByText('Gegenstand 2').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mittel', exact: true }).filter({ visible: true }).first().click();
  // Der Test-Fahrer fährt einen Kombi: passt bis Größe „Mittel“
  // Weiter ohne Bezeichnung für Position 2 → Fehler an der Position
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Bitte gib eine Bezeichnung ein.').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).nth(1).fill('Stuhl');
  await page.getByRole('button', { name: 'Mittel', exact: true }).filter({ visible: true }).nth(1).click();
  await btn(page, 'Anzahl Gegenstand 2 erhöhen').click();
  await btn(page, 'Anzahl Gegenstand 2 erhöhen').click();
  await btn(page, 'Weiteren Gegenstand hinzufügen').click();
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).nth(2).fill('Umzugskarton');
  await btn(page, 'Anzahl Gegenstand 3 erhöhen').click();
  await expect(page.getByLabel('Anzahl 3')).toBeVisible();
  await expect(page.getByLabel('Anzahl 2')).toBeVisible();
  await btn(page, /Weiter/).click();

  await expect(page.getByText('Schritt 2 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12');
  await fill(page, 'PLZ', '64285');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 3 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  await tap(page, 'Morgen');
  await pickSlot(page);
  await btn(page, /Weiter/).click();

  // Übersicht: Liste, größtes Teil, Richtwert
  await expect(page.getByText('Gegenstände (6 Teile)').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/1 × Sessel \(Mittel\)/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/3 × Stuhl \(Mittel\)/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Größtes Teil: Mittel/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/^Richtwert: ca\. /).filter({ visible: true })).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Sessel + 5 weitere').first()).toBeVisible();
  await page.getByText('Sessel + 5 weitere', { exact: true }).first().click();
  await expect(page.getByText('6 Teile', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('2 × Umzugskarton (Klein)').filter({ visible: true })).toBeVisible();
  await back(page);
  await logout(page);

  // Fahrer: Karte zeigt die Stückzahl, Auftrag zeigt die Liste
  await register(page, 'driver', { first: 'Finn', last: 'Fahrer', email: fahrer, phone: '0151 55556666' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('6 Teile').filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Sessel + 5 weitere', { exact: true }).last().click();
  await expect(page.getByText('3 × Stuhl (Mittel)').filter({ visible: true })).toBeVisible();
  await btn(page, /^Auftrag annehmen \(/).click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();
  await page.getByText('Sessel + 5 weitere', { exact: true }).last().click();
  const code = await readCode(page, 'Abholcode für den Verkäufer');
  await back(page);
  await logout(page);

  // Abholung: Bestätigen erst, wenn alle Positionen abgehakt sind
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await expect(page.getByText('Gegenstände (6 Teile)').filter({ visible: true })).toBeVisible();
  await btn(page, 'Ich bin am Abholort').click(); // öffnet direkt die Bestätigung
  await expect(page.getByText('Alle 6 Teile eingeladen?').filter({ visible: true })).toBeVisible();
  await page.getByLabel('6-stelliger Code').last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await page.getByRole('checkbox', { name: /1 × Sessel \(Mittel\) eingeladen/ }).click();
  await page.getByRole('checkbox', { name: /3 × Stuhl \(Mittel\) eingeladen/ }).click();
  await expect(btn(page, 'Abholung bestätigen')).toBeDisabled();
  await page.getByRole('checkbox', { name: /2 × Umzugskarton \(Klein\) eingeladen/ }).click();
  await expect(btn(page, 'Abholung bestätigen')).toBeEnabled();
  await btn(page, 'Abholung bestätigen').click();
  await expect(page.getByText(/Abholung bestätigt/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
