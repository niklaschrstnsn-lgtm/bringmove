import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, logout, email, watchErrors, btn, fill, createRequest, tap, publish, PASSWORD, goOnline } from './helpers';

// Kurier sieht auch unpassende Aufträge und was ihm dafür fehlt (components/MarketState.tsx);
// eine Anmeldung für alle: die App öffnet je nach Konto den Kurier- oder Kundenbereich (login.tsx)
test('Kurier: sieht alle Aufträge mit Grund, eine Anmeldung öffnet den passenden Bereich', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), kurier = email('fuss');
  await open(page);
  await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Bett 160 x 200', { size: /^Groß/ });
  await publish(page);
  await expect(page.getByText('Bett 160 x 200').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Zoe', last: 'Fuß', email: kurier, phone: '0151 33334455' });
  await onboardDriver(page, 'later', ['Zu Fuß']);
  await goOnline(page);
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

  // gleiche Anmeldung: Kurierkonto → Kurierbereich, Kundenkonto → Kundenbereich, ohne Auswahl vorher
  await tap(page, 'Anmelden');
  await expect(btn(page, 'Als Kurier weiter')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('anmelden.png') });
  await login2(page, kurier);
  await expect(page.getByText('Für Aufträge verfügbar').filter({ visible: true }).first()).toBeVisible();
  await logout(page);
  await tap(page, 'Anmelden');
  await login2(page, kunde);
  await expect(page.getByText('Hallo Kai!').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Das ist dein Kundenkonto').filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

async function login2(page: import('@playwright/test').Page, mail: string) {
  await fill(page, 'E-Mail', mail);
  await fill(page, 'Passwort', PASSWORD);
  await btn(page, 'Anmelden').click();
}
