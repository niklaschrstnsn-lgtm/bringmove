/* Mollie in der Demo (Vorschau bringmove.preview.mollie = 1, Attrappe statt mollie.com, kein Geld) – Schritt 3 + 4.
 * Kurier richtet sein Mollie-Konto ein (erst dann Angebote), Kunde bezahlt auf der Bezahlseite,
 * erst nach „bezahlt“ ist die Buchung fest und der Kurier sieht die Adresse. */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, back, createRequest, consentWithdrawal } from './helpers';

test('Mollie (Demo): Konto des Kuriers, Bezahlseite mit Abbruch und Zahlung, Adresse erst nach der Zahlung', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.mollie', '1'));
  const kunde = email('kunde'), kurier = email('kurier');
  await open(page);
  await register(page, 'customer', { first: 'Mia', last: 'Mollie', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Vitrine');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Vitrine').first()).toBeVisible();
  await logout(page);

  // Kurier: ohne Mollie-Konto erst einrichten (Hinweis auf der Startseite), IBAN-Formular gibt es nicht
  await register(page, 'driver', { first: 'Kai', last: 'Konto', email: kurier, phone: '0151 55556666' });
  await onboardDriver(page);
  await expect(page.getByText('Auszahlungskonto bei Mollie einrichten').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Jetzt einrichten').click();
  await expect(page.getByText('BringMove sieht deine IBAN nicht', { exact: false }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Mollie nimmt für Auszahlungen in der Regel Unternehmen auf', { exact: false }).filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('IBAN', { exact: true })).toHaveCount(0);
  await expect(btn(page, 'Konto bei Mollie einrichten')).toBeDisabled();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  await fill(page, 'Ort', 'Darmstadt');
  await btn(page, 'Konto bei Mollie einrichten').click();
  // „Mollie“ (Demo-Seite): Konto anlegen, es fehlen noch Angaben
  await expect(page.getByText('Konto bei Mollie einrichten').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Konto einrichten – Angaben fehlen noch').click();
  await expect(page.getByText('Dein Konto ist mit BringMove verbunden', { exact: false }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Mollie braucht noch Angaben').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Angaben bei Mollie ergänzen').click();
  await btn(page, 'Angaben ergänzen – Prüfung fertig').click();
  await expect(page.getByText('Dein Konto ist bereit').filter({ visible: true })).toBeVisible();
  await back(page);
  await expect(page.getByText('Auszahlungskonto bei Mollie einrichten')).toHaveCount(0);
  // Jetzt geht ein Angebot
  await btn(page, 'Online gehen').click();
  await page.getByText('Vitrine', { exact: true }).last().click();
  await btn(page, /^Auftrag annehmen \(/).click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  // Kunde: Buchen führt zur Bezahlseite – erst abbrechen, dann bezahlen
  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await btn(page, 'Zahlung abbrechen').click();
  await expect(page.getByText('Zahlung nicht abgeschlossen').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Du hast die Zahlung abgebrochen.', { exact: false }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Zurück zu den Angeboten').click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await btn(page, 'Bezahlen (Demo)').click();
  await expect(page.getByText('Bezahlt – deine Buchung steht').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Testzahlung:', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Auftrag ansehen').click();
  await expect(page.getByText('Bestätigt').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Kurier sieht jetzt die genaue Abholadresse
  await login(page, kurier);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await expect(page.getByText(/Heidelberger Straße 12/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
