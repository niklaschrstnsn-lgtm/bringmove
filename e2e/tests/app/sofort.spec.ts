/* Sofort-Transport: Kunde wählt „Sofort“ statt Zeitfenster; Kurier sieht die Angebotsfrist (Uhr fest auf 10:00 Uhr) */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, createRequest } from './helpers';

test('Kunde fragt einen Sofort-Transport an – der Kurier sieht „Sofort“ mit Angebotsfrist', async ({ page }) => {
  // 10:00 Uhr Berliner Zeit: Lieferung bis 12:00 Uhr, Angebote bis 10:15 Uhr
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+01:00'));
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Sofie', last: 'Schnell', email: email('kunde') });
  await verifyCustomer(page);
  await createRequest(page, 'Stehlampe', { size: /^Mittel/, express: true });
  await expect(page.getByText('Sofort · heute bis ca. 12:00 Uhr').filter({ visible: true })).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Stehlampe').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Kim', last: 'Kurier', email: email('fahrer'), phone: '0151 66667777' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('Stehlampe', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Sofort · Angebote bis 10:15 Uhr').filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Stehlampe', { exact: true }).last().click();
  await expect(page.getByText('Sofort · heute bis 12:00 Uhr').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
