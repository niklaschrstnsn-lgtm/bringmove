import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, tap, withPhoto, fillRequest, inbox, consentWithdrawal } from './helpers';

test('Festpreis-Angebot: Fahrer legt an, Kunde schreibt an, bucht direkt, Fahrer bestätigt', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);

  // Fahrer: Angebot „Kleintransport“ für 40 € (Kunde sieht 42 € inkl. Servicegebühr)
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 11112222' });
  await onboardDriver(page);
  await btn(page, 'Angebot erstellen').click();
  await withPhoto(page, () => btn(page, 'Foto von dir').click());
  await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
  await fill(page, 'Titel', 'Kleintransport Darmstadt');
  await fill(page, 'Festpreis', '40');
  await expect(page.getByText(/Du bekommst 36,80\s€ nach 8 % Provision/)).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('Meine Festpreis-Angebote').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  // Kunde: Angebot finden, Fahrer anschreiben
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await tap(page, 'Kurier-Angebote durchstöbern');
  await expect(page.getByText('42,99 €').filter({ visible: true }).first()).toBeVisible();
  await tap(page, 'Kleintransport Darmstadt');
  await btn(page, 'Kurier anschreiben').click();
  // Vor der bezahlten Buchung: Telefonnummern werden nicht zugestellt, der Text bleibt stehen
  const box = page.getByLabel('Nachricht schreiben').filter({ visible: true }).last();
  await box.fill('Ruf mich an: 0151 2345 6789');
  await box.press('Enter');
  await expect(page.getByText(/^Nicht gesendet: Telefonnummer erkannt/).filter({ visible: true })).toBeVisible();
  await expect(box).toHaveValue('Ruf mich an: 0151 2345 6789');
  await btn(page, 'Passt mein Gegenstand?').click();
  await expect(page.getByText('Passt mein Gegenstand?').filter({ visible: true }).first()).toBeVisible();
  await back(page);

  // Direkt buchen → nur dieser Fahrer sieht die Anfrage
  await btn(page, 'Für 42,99 € buchen').click();
  await fillRequest(page, 'Stehlampe');
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Direktbuchung · Warte auf Bestätigung').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Fahrer: Nachricht lesen, Buchung bestätigen
  await login(page, fahrer);
  // Der Kunde wartet auf die Bestätigung → einmaliges Fenster (LivePopups)
  await expect(page.getByText('Neue Direktbuchung', { exact: true }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Später').click();
  await inbox(page, 'Nachrichten');
  await expect(page.getByText(/Passt mein Gegenstand\?/).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await page.getByText('Start', { exact: true }).filter({ visible: true }).last().click();
  await btn(page, 'Online gehen').click();
  await page.getByText('Stehlampe', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Direkt bei dir gebucht').filter({ visible: true })).toBeVisible();
  await btn(page, 'Zum Festpreis 40,00 € bestätigen').click();
  await expect(page.getByText('Buchung bestätigt').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
