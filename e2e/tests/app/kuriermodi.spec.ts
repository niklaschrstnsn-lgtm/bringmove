import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, login, email, watchErrors, btn, fill, createRequest, back } from './helpers';

// Wunschpreis + Privat-Fahrer (Mitbring-Fahrt ohne Gewerbe): Wunschpreis über dem Höchstpreis → nur Gegenangebot mit Ampel-Regler
test('Kunde legt Wunschpreis fest, Privat-Fahrer sendet Gegenangebot mit Preisregler', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('wunsch'), fahrer = email('privat');
  await open(page);
  await register(page, 'customer', { first: 'Wanda', last: 'Wunsch', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Stehlampe');
  await expect(page.getByText('Dein Wunschpreis').filter({ visible: true })).toBeVisible();
  await fill(page, 'Wunschpreis (Lieferpreis in €)', '3');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText(/Dein Wunschpreis muss zwischen 5 und 500 €/).filter({ visible: true })).toBeVisible();
  await fill(page, 'Wunschpreis (Lieferpreis in €)', '300');
  await expect(page.getByText('302,00 €').filter({ visible: true }).first()).toBeVisible(); // + 2 € Servicepauschale
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Stehlampe').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Paul', last: 'Privat', email: fahrer, phone: '0151 55556666' });
  await onboardDriver(page, 'none'); // Auto ohne Gewerbe = Privat-Fahrer
  await btn(page, 'Online gehen').click();
  await page.getByText('Stehlampe', { exact: true }).last().click();
  await expect(page.getByText('Wunschpreis des Kunden')).toBeVisible();
  await expect(page.getByText(/über deinem Höchstpreis ohne Gewerbe/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, /^Auftrag annehmen \(/)).toBeDisabled();
  await btn(page, 'Gegenangebot senden').click();
  await expect(page.getByLabel('Preisregler').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Fairer Preis|Mittlerer Preis|Nahe an deinem Höchstpreis/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Gegenangebot senden').click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText('Gegenangebot', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
