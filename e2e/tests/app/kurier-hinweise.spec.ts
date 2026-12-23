import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, fill, createRequest, tap, publish, PASSWORD } from './helpers';

// Kurier sieht nicht nur eine leere Liste, sondern den Grund (components/MarketState.tsx);
// wer sich im Kurierbereich mit einem Kundenkonto anmeldet, bekommt es erklärt (CustomerHome.tsx, ?kurier=1)
test('Kurier: leere Auftragsliste nennt den Grund, Kundenkonto im Kurierbereich wird erklärt', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde');
  await open(page);
  await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Bett 160 x 200', { size: /^Groß/ });
  await publish(page);
  await expect(page.getByText('Bett 160 x 200').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Zoe', last: 'Fuß', email: email('fuss'), phone: '0151 33334455' });
  await onboardDriver(page, 'later', ['Zu Fuß']);
  await btn(page, 'Online gehen').click();
  const why = page.getByText(/passt nicht zu dem, womit du lieferst \(Zu Fuß\)/).filter({ visible: true });
  await expect(why.first()).toBeVisible();
  await tap(page, 'Aufträge');
  await expect(page.getByText('Keine passenden Anfragen').filter({ visible: true })).toBeVisible();
  await expect(why.last()).toBeVisible();
  await expect(page.getByText('Bett 160 x 200', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('leer.png') });
  await btn(page, 'Meine Transportarten ansehen').click();
  await expect(page.getByText('Du siehst nur Aufträge, die dazu passen.', { exact: false }).filter({ visible: true })).toBeVisible();
  await back(page);
  await logout(page);

  await tap(page, 'Anmelden');
  await btn(page, 'Als Kurier weiter').click();
  await fill(page, 'E-Mail', kunde);
  await fill(page, 'Passwort', PASSWORD);
  await btn(page, 'Anmelden').click();
  await expect(page.getByText('Das ist dein Kundenkonto').filter({ visible: true })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('konto.png') });
  await btn(page, 'Als Kunde weiter').click();
  await expect(page.getByText('Das ist dein Kundenkonto').filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
