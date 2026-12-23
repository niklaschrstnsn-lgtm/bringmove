import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, fill, createRequest, tap, publish, PASSWORD } from './helpers';

// Kurier sieht auch unpassende Aufträge und was ihm dafür fehlt (components/MarketState.tsx);
// wer sich im Kurierbereich mit einem Kundenkonto anmeldet, bekommt es erklärt (CustomerHome.tsx, ?kurier=1)
test('Kurier: sieht alle Aufträge mit Grund, Kundenkonto im Kurierbereich wird erklärt', async ({ page }) => {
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
  await expect(page.getByText(/^Ein weiterer Auftrag passt gerade nicht/).filter({ visible: true })).toBeVisible();
  await tap(page, 'Aufträge');
  await expect(page.getByText('Keine passenden Anfragen').filter({ visible: true })).toBeVisible();
  // Ansehen darf jeder, mit Grund – anbieten nur mit passendem Fahrzeug
  await expect(page.getByText('Weitere Aufträge', { exact: true }).filter({ visible: true })).toBeVisible();
  const why = page.getByText('Dafür brauchst du einen Transporter oder Hochdachkombi').filter({ visible: true });
  await expect(why).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('weitere.png') });
  await page.getByText(/^Bett 160 x 200/).filter({ visible: true }).last().click();
  await expect(why.last()).toBeVisible();
  await expect(page.getByText(/^Du kannst den Auftrag ansehen, aber nicht anbieten/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, /Angebot abgeben/)).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('auftrag.png') });
  await btn(page, 'Transportarten und Fahrzeug').click();
  await expect(page.getByText('Benachrichtigt wirst du nur, wenn ein Auftrag dazu passt.', { exact: false }).filter({ visible: true })).toBeVisible();
  await back(page);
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
