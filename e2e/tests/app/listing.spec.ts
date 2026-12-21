import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, tap, withPhoto, fillRequest, inbox, consentWithdrawal } from './helpers';

test('Festpreis-Angebot: Fahrer legt an, Kunde schreibt an, bucht direkt, Fahrer bestätigt', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);

  // Fahrer: Angebot „Kleintransport“ für 40 € (Kunde sieht 42 € inkl. Servicepauschale)
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 11112222' });
  await onboardDriver(page);
  await btn(page, 'Angebot erstellen').click();
  await withPhoto(page, () => btn(page, 'Foto von dir').click());
  await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
  await fill(page, 'Titel', 'Kleintransport Darmstadt');
  await fill(page, 'Festpreis', '40');
  await expect(page.getByText('Du erhältst 36,80 € nach 8 % Vermittlungsprovision.')).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('Meine Festpreis-Angebote').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  // Kunde: Angebot finden, Fahrer anschreiben
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await tap(page, 'Kurier-Angebote durchstöbern');
  await expect(page.getByText('42,00 €').filter({ visible: true }).first()).toBeVisible();
  await tap(page, 'Kleintransport Darmstadt');
  await btn(page, 'Fahrer anschreiben').click();
  await btn(page, 'Passt mein Gegenstand?').click();
  await expect(page.getByText('Passt mein Gegenstand?').filter({ visible: true }).first()).toBeVisible();
  await back(page);

  // Direkt buchen → nur dieser Fahrer sieht die Anfrage
  await btn(page, 'Zum Festpreis 42,00 € buchen').click();
  await fillRequest(page, 'Stehlampe');
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen · 42,00 €').click();
  await expect(page.getByText('Direktbuchung · Warte auf Bestätigung').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Fahrer: Nachricht lesen, Buchung bestätigen
  await login(page, fahrer);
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
