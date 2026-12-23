import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, login, email, watchErrors, btn, createRequest, back, publish } from './helpers';

// Freie Preise: Kunde sieht nur den Richtwert, privater Kurier (gelegentliche Mitnahme) sieht einen Fahrtkosten-Richtwert; Auftrag melden
test('Kunde sieht den Richtwert, privater Kurier sieht Fahrtkosten-Richtwert, gibt ein Angebot ab und kann den Auftrag melden', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('wunsch'), fahrer = email('privat');
  await open(page);
  await register(page, 'customer', { first: 'Wanda', last: 'Wunsch', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Stehlampe');
  await expect(page.getByText(/^Richtwert: ca\. /).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Kuriere schicken dir ihre eigenen Preise, du wählst aus/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Wunschpreis|Gesamtpreis/).filter({ visible: true })).toHaveCount(0); // noch kein Angebot, also kein Preis
  await publish(page);
  await expect(page.getByText('Stehlampe').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Paul', last: 'Privat', email: fahrer, phone: '0151 55556666' });
  await onboardDriver(page, 'none'); // nur Auto, Kostenteilung
  await btn(page, 'Online gehen').click();
  await page.getByText('Stehlampe', { exact: true }).last().click();
  await expect(page.getByText(/^Private Mitnahme: Deine Fahrtkosten .* nur ein Richtwert/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Angebot abgeben')).toBeEnabled();
  await btn(page, 'Nutzer/Auftrag melden').click();
  await page.getByRole('radio', { name: 'Unzulässiger Inhalt' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Melden', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Meldung eingegangen').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Angebot abgeben').click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText('Gegenangebot', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Angebot wählen').click();
  await expect(page.getByRole('checkbox', { name: /vor Ablauf der Widerrufsfrist/ }).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});
