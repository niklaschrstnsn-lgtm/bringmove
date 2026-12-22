/* Mollie in der Demo (Vorschau bringmove.preview.mollie = 1, Attrappe statt mollie.com, kein Geld) – Schritt 3, 4, 5–6 und 7.
 * Kurier richtet sein Mollie-Konto ein (erst dann Angebote), Kunde bezahlt auf der Bezahlseite,
 * erst nach „bezahlt“ ist die Buchung fest und der Kurier sieht die Adresse. Nach dem PIN geht der Anteil an sein
 * Mollie-Konto; das Trinkgeld zahlt der Kunde über eine eigene Bezahlseite, es geht vollständig an den Kurier. */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, back, createRequest, consentWithdrawal, withPhoto } from './helpers';

/** Liest einen Code aus der Anzeige (Ziffern in Einzelkästchen) – wie in flow.spec.ts */
async function readCode(page: Page, near: string | RegExp, digits = 6) {
  await expect(page.getByText(near).filter({ visible: true }).first()).toBeVisible();
  const text = await page.locator('body').innerText();
  const from = typeof near === 'string' ? text.indexOf(near) : text.search(near);
  const m = text.slice(from).match(new RegExp(`(?:\\d\\s*){${digits}}`));
  expect(m, 'Code gefunden').toBeTruthy();
  return m![0].replace(/\s/g, '');
}
async function handover(page: Page, code: string, button: string) {
  await page.getByLabel(`${code.length}-stelliger Code`).last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await btn(page, button).click();
}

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
  const pickupCode = await readCode(page, 'Abholcode für den Verkäufer');
  await back(page);
  await logout(page);

  // Kurier sieht jetzt die genaue Abholadresse; Abholung und Ankunft
  await login(page, kurier);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await expect(page.getByText(/Heidelberger Straße 12/).filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Ich bin am Abholort').click();
  await handover(page, pickupCode, 'Abholung bestätigen');
  await expect(page.getByText(/Abholung bestätigt/).filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Ich bin am Lieferort').click();
  await expect(page.getByText('Übergabe-PIN des Kunden eingeben')).toBeVisible();
  await back(page);
  await logout(page);

  // Kunde gibt den Übergabe-PIN frei
  await login(page, kunde);
  await page.getByText('Vitrine', { exact: true }).last().click();
  await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click({ timeout: 5000 });
  await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
  await btn(page, 'Code anzeigen').click();
  const pin = await readCode(page, /diesen Code:/, 4);
  await back(page);
  await logout(page);

  // Kurier: Übergabe mit PIN → Anteil geht an sein Mollie-Konto
  await login(page, kurier);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Übergabe bestätigen').click();
  await handover(page, pin, 'Übergabe bestätigen');
  await expect(page.getByText('Lieferfahrt abgeschlossen!').filter({ visible: true })).toBeVisible();
  await btn(page, 'Nächsten Auftrag finden').click();
  await logout(page);

  // Kunde: Trinkgeld über die Bezahlseite – erst abbrechen, dann bezahlen
  await login(page, kunde);
  await page.getByText('Aufträge', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Vergangen' }).filter({ visible: true }).last().click();
  await page.getByText('Vitrine', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Die Gebühr des Zahlungsdienstes trägt BringMove.', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await btn(page, /Trinkgeld geben$/).click();
  await btn(page, 'Zahlung abbrechen').click();
  await expect(page.getByText('Die letzte Trinkgeld-Zahlung wurde nicht abgeschlossen.', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await btn(page, /Trinkgeld geben$/).click();
  await btn(page, 'Bezahlen (Demo)').click();
  await expect(page.getByText(/Du hast 3,00\s€ Trinkgeld gegeben/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Testzahlung: Es wurde kein echtes Geld bewegt.').filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Beleg ansehen', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Trinkgeld (100 % an den Kurier, Testzahlung)').filter({ visible: true }).first()).toBeVisible();
  await back(page); await back(page);
  await logout(page);

  // Kurier: Verdienst zeigt Anteil und Trinkgeld bei Mollie, das Trinkgeld als Testzahlung
  await login(page, kurier);
  await page.getByText('Deine Einnahmen (diese Woche)').filter({ visible: true }).first().click();
  await expect(page.getByText('bei Mollie').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Davon 3,00\s€ Testzahlung ohne echtes Geld\./).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
