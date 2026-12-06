import { test, expect } from '@playwright/test';
import { open, register, onboardDriver, email, watchErrors, btn, fill, withPhoto, tap } from './helpers';

test('Fahrer: registrieren, Unterlagen einreichen, online gehen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer'), phone: '0151 11112222' });
  await onboardDriver(page);
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('Du bist online').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Transportunternehmen: Firmendaten, Nachweise, Freigabe', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'company', { first: 'Uwe', last: 'Unternehmer', email: email('firma'), phone: '0151 33334444', company: 'E2E Transporte GmbH' });
  await expect(page.getByText(/Schritt 1 von \d/).filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 40');
  await fill(page, 'PLZ', '64283');
  await fill(page, 'Ort', 'Darmstadt');
  await fill(page, 'Steuernummer (falls keine USt-IdNr.)', '007/123/45678');
  await fill(page, 'Handelsregisternummer', 'HRB 12345');
  await fill(page, 'Registergericht', 'Amtsgericht Darmstadt');
  await fill(page, 'Anzahl Fahrzeuge', '2');
  await withPhoto(page, () => tap(page, 'Handelsregisterauszug hochladen'));
  await page.getByRole('checkbox', { name: /Betriebshaftpflicht/ }).filter({ visible: true }).click();
  await btn(page, /^Weiter/).click();
  await onboardDriver(page);
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
