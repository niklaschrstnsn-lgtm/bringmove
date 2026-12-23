/* Fahrzeug auswählen: Kunde wählt eine Mindest-Fahrzeugstufe; nur passende Kuriere sehen die Anfrage */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, createRequest } from './helpers';

test('Kunde wählt „Transporter“ und „Mindestens Kombi oder Van“ – der Kombi-Kurier sieht nur die passende Anfrage', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Wagen', email: email('kunde') });
  await verifyCustomer(page);
  // Groß + Transporter
  await createRequest(page, 'Kleiderschrank Eiche', { size: /^Groß/, vehicle: 'Transporter' });
  await expect(page.getByText('Fahrzeug', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Transporter', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Kleiderschrank Eiche').first()).toBeVisible();
  // Mittel + mindestens Kombi
  await createRequest(page, 'Kommode Weiß', { size: /^Mittel/, vehicle: 'Mindestens Kombi oder Van' });
  await expect(page.getByText('Mindestens Kombi oder Van', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Kommode Weiß').first()).toBeVisible();
  await logout(page);

  // Kurier mit Kombi (Test-Fahrzeug): sieht die Kommode mit Fahrzeugwunsch, den Schrank nicht
  await register(page, 'driver', { first: 'Kai', last: 'Kombi', email: email('fahrer'), phone: '0151 77778888' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('Kommode Weiß', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Kleiderschrank Eiche', { exact: true })).toHaveCount(0);
  await page.getByText('Kommode Weiß', { exact: true }).last().click();
  await expect(page.getByText('Fahrzeug (Wunsch)').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Mindestens Kombi oder Van', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});
