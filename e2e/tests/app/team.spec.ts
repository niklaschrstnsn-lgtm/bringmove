import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, onboardCompany, login, logout, email, watchErrors, btn, fill, createRequest, consentWithdrawal } from './helpers';

const profile = (page: Page) => page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();

test('Unternehmen mit Team: Fahrer einladen, Code einlösen, Fahrt zuweisen – Teamfahrer und Kunde sehen es', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const firma = email('firma'), mia = email('teamfahrer'), kunde = email('kunde');
  await open(page);

  // Unternehmen: registrieren, prüfen lassen, Einladung erstellen
  await register(page, 'company', { first: 'Uwe', last: 'Unternehmer', email: firma, phone: '0151 33334444', company: 'Team Transporte GmbH' });
  await onboardCompany(page);
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  await profile(page);
  await btn(page, 'Team verwalten').click();
  await expect(page.getByText('Dein Team').filter({ visible: true })).toBeVisible();
  await fill(page, 'Name des Kuriers', 'Mia Muster');
  await btn(page, 'Einladungscode erstellen').click();
  const codeEl = page.getByLabel(/^Einladungscode [A-Z0-9]{8}$/).filter({ visible: true }).first();
  await expect(codeEl).toBeVisible();
  const code = (await codeEl.innerText()).trim();
  await back(page);
  await logout(page);

  // Fahrer: registrieren, prüfen lassen, Code einlösen
  await register(page, 'driver', { first: 'Mia', last: 'Muster', email: mia, phone: '0151 55556666' });
  await onboardDriver(page);
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible();
  await profile(page);
  await btn(page, 'Einladungscode eingeben').click();
  await fill(page, 'Einladungscode', code);
  await btn(page, 'Team beitreten').click();
  await expect(page.getByText('Du fährst für Team Transporte GmbH').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Verdienst & Auszahlung').filter({ visible: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Start' }).filter({ visible: true }).last().click();
  await expect(page.getByText('Keine Fahrt eingeteilt').filter({ visible: true })).toBeVisible();
  await logout(page);

  // Kunde: Anfrage
  await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: kunde });
  await verifyCustomer(page, '0151 77778888');
  await createRequest(page, 'Teamschrank');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Teamschrank').first()).toBeVisible();
  await logout(page);

  // Unternehmen: Angebot abgeben
  await login(page, firma);
  await btn(page, 'Online gehen').click();
  await page.getByText('Teamschrank', { exact: true }).last().click();
  await btn(page, /^Auftrag annehmen \(/).click(); // zum Wunschpreis des Kunden
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  // Kunde: annehmen
  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();
  await logout(page);

  // Unternehmen: Fahrt an Mia geben
  await login(page, firma);
  await profile(page);
  await expect(page.getByText('1 Kurier im Team').filter({ visible: true })).toBeVisible();
  await btn(page, 'Team verwalten').click();
  await expect(page.getByText('Einsatzbereit', { exact: true }).filter({ visible: true })).toBeVisible();
  await btn(page, /Kurier für „Teamschrank“/).click();
  await btn(page, 'Mia Muster').click();
  await expect(page.getByText('Kurier eingeteilt').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Teamfahrerin sieht die Fahrt
  await login(page, mia);
  await expect(page.getByText('Teamschrank').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  // Kunde sieht, wer kommt
  await login(page, kunde);
  await page.getByText('Teamschrank', { exact: true }).last().click();
  await expect(page.getByText(/Mia M\./).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
