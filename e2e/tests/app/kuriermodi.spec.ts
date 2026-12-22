import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, logout, login, email, watchErrors, btn, fill, createRequest, back, confirmEmail } from './helpers';

// Freie Preise: Wunschpreis ohne Mindestwert, privater Kurier (gelegentliche Mitnahme) sieht nur einen Fahrtkosten-Richtwert; Auftrag melden
test('Kunde legt Wunschpreis fest, privater Kurier sieht Fahrtkosten-Richtwert, sendet Gegenangebot und kann den Auftrag melden', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('wunsch'), fahrer = email('privat');
  await open(page);
  await register(page, 'customer', { first: 'Wanda', last: 'Wunsch', email: kunde });
  await verifyCustomer(page, undefined, { mail: false }); // E-Mail bewusst noch offen
  await createRequest(page, 'Stehlampe');
  await expect(page.getByText('Dein Wunschpreis').filter({ visible: true })).toBeVisible();
  await fill(page, 'Wunschpreis (Lieferpreis in €)', '3000');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText(/Bitte gib einen Preis zwischen 0 und 2000 €/).filter({ visible: true })).toBeVisible();
  await fill(page, 'Wunschpreis (Lieferpreis in €)', '300');
  await expect(page.getByText('302,99 €').filter({ visible: true }).first()).toBeVisible(); // + 2,99 € Servicegebühr
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Stehlampe').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Paul', last: 'Privat', email: fahrer, phone: '0151 55556666' });
  await onboardDriver(page, 'none'); // nur Auto, Kostenteilung
  await btn(page, 'Online gehen').click();
  await page.getByText('Stehlampe', { exact: true }).last().click();
  await expect(page.getByText('Wunschpreis des Kunden')).toBeVisible();
  await expect(page.getByText(/^Private Mitnahme: Deine Fahrtkosten .* nur ein Richtwert/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, /^Auftrag annehmen \(/)).toBeEnabled();
  await btn(page, 'Nutzer/Auftrag melden').click();
  await page.getByRole('radio', { name: 'Unzulässiger Inhalt' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Melden', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Meldung eingegangen').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Gegenangebot senden').click();
  await btn(page, 'Gegenangebot senden').click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText('Gegenangebot', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  // Buchen geht erst mit bestätigter E-Mail
  await btn(page, 'Angebot wählen').click();
  await expect(btn(page, 'Zahlungspflichtig buchen')).toBeDisabled();
  await expect(page.getByText('E-Mail-Adresse bestätigen').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Jetzt bestätigen').click();
  await confirmEmail(page);
  await back(page);
  await btn(page, 'Angebot wählen').click();
  await expect(page.getByRole('checkbox', { name: /vor Ablauf der Widerrufsfrist/ }).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});
