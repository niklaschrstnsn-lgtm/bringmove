import { test, expect } from '@playwright/test';
import { open, register, onboardDriver, onboardCompany, email, watchErrors, btn } from './helpers';

test('Fahrer: registrieren, Unterlagen einreichen, online gehen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer'), phone: '0151 11112222' });
  await onboardDriver(page, 'registered');
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('Du bist online').filter({ visible: true }).first()).toBeVisible();
  // Verfügbarkeit: über das Profil feste Zeiten wählen und eine Abwesenheit eintragen
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await btn(page, 'Verfügbarkeit bearbeiten').click();
  await page.getByRole('radio', { name: 'Nur zu festen Zeiten' }).filter({ visible: true }).click();
  await btn(page, '+ Wochenende').click();
  await btn(page, 'Montag 08:00–10:00').click();
  await page.getByRole('checkbox', { name: /eine Zeit lang nicht da/ }).filter({ visible: true }).click();
  await btn(page, 'Speichern').click();
  await expect(page.getByText(/Mo, Sa, So · abwesend/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Transportunternehmen: Firmendaten, Nachweise, Freigabe', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'company', { first: 'Uwe', last: 'Unternehmer', email: email('firma'), phone: '0151 33334444', company: 'E2E Transporte GmbH' });
  await onboardCompany(page);
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
