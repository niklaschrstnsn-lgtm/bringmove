import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, createRequest, tap, publish, goOnline } from './helpers';

// Transportarten (backend/src/modes.ts): Fahrradfahrer ohne Führerschein sieht nur kleine Aufträge,
// der Kunde sieht im Angebot „Kommt mit dem Fahrrad“
test('Transportarten: Fahrrad-Fahrer ohne Führerschein, nur passende Aufträge, Angebot mit Fahrrad', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('rad');
  await open(page);
  await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Schlüsselbund', { size: /^Sehr klein/ });
  await expect(page.getByText('Liefern können:').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Fahrrad', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await publish(page);
  await expect(page.getByText('Schlüsselbund').first()).toBeVisible();
  await createRequest(page, 'Kleiderschrank Eiche', { size: /^Groß/ });
  await publish(page);
  await expect(page.getByText('Kleiderschrank Eiche').first()).toBeVisible();
  await logout(page);

  // Fahrer nur mit Fahrrad: kein Führerschein-, kein Fahrzeug-Schritt
  await register(page, 'driver', { first: 'Rita', last: 'Rad', email: fahrer, phone: '0151 33334444' });
  await onboardDriver(page, 'none', ['Fahrrad']); // privat ohne Gewerbe geht mit jeder Transportart
  await goOnline(page);
  await expect(page.getByText('Schlüsselbund', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Kleiderschrank Eiche', { exact: true })).toHaveCount(0);
  await page.getByText('Schlüsselbund', { exact: true }).last().click();
  await expect(page.getByText('Du lieferst diesen Auftrag mit dem Fahrrad.')).toBeVisible();
  await btn(page, 'Angebot abgeben').click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);

  // Profil: Transportarten ändern (Zu Fuß dazu, ohne neue Prüfung)
  await tap(page, 'Profil');
  await btn(page, /^Transportarten/).click();
  await btn(page, 'Zu Fuß').click();
  await btn(page, 'Speichern').click();
  await expect(page.getByText('Transportarten gespeichert').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Zu Fuß/).filter({ visible: true }).first()).toBeVisible();
  // Mehrere Transportarten: Auftragsliste lässt sich nach einer filtern
  await tap(page, /^Aufträge/);
  await page.getByRole('button', { name: 'Fahrrad', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Schlüsselbund', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zu Fuß', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText(/^Gerade nichts für Zu Fuß|^Schlüsselbund/).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zu Fuß', exact: true }).filter({ visible: true }).click();
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText('Kommt mit dem Fahrrad').first()).toBeVisible();
  expect(errors).toEqual([]);
});
