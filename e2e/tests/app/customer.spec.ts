import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, createRequest, tap, btn, back } from './helpers';

test('Kunde: registrieren, Identität bestätigen, Transport anfragen (ohne Warenwert-Grenze)', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);
  await expect(page.getByText('Alles bestätigt').filter({ visible: true }).first()).toBeVisible();
  await createRequest(page, 'Sessel', { helpers: 2, value: '250' });
  await expect(page.getByText(/^250,00/)).toBeVisible();
  await expect(page.getByText(/2 Helfer zum Tragen/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('Registrieren: sagt, was fehlt; E-Mail lässt sich in der Demo direkt bestätigen; Montage buchen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await btn(page, 'Konto erstellen').click();
  await expect(page.getByText('Werde Teil unserer Community').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Jetzt registrieren').click();
  await expect(page.getByText('Es fehlt noch: Vorname, Nachname, E-Mail, Passwort, Zustimmung zu AGB und Datenschutz.')).toBeVisible();
  await expect(page.getByText('Bitte Vornamen angeben.')).toBeVisible();
  await back(page);
  await register(page, 'customer', { first: 'Mona', last: 'Montage', email: email('kunde') });
  await expect(page.getByText('E-Mail noch nicht bestätigt').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Erneut senden').click();
  await btn(page, 'E-Mail jetzt bestätigen').click();
  // gleiche Seite wie der Link aus der Mail: bestätigt und führt ins Profil
  await expect(page.getByText('E-Mail-Adresse bestätigt').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Weiter').click();
  await expect(page.getByText('E-Mail noch nicht bestätigt').filter({ visible: true })).toHaveCount(0);
  await verifyCustomer(page, undefined, { mail: false });
  await createRequest(page, 'Kleiderschrank', { assembly: 'Abbau + Aufbau' });
  await expect(page.getByText('Abbau und Aufbau').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Kleiderschrank').first()).toBeVisible();
  expect(errors).toEqual([]);
});
