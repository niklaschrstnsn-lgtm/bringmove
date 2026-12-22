/* Demo für Tester (Wunsch Eigentümer 22.12.2026): ohne Bestätigung von E-Mail und Handynummer vom Einstellen bis zum Buchen.
 * Live gilt die Bestätigung weiter – das prüfen die übrigen Tests (open() schaltet sie ein) und backend/test/vermittlung.test.ts. */
import { test, expect } from '@playwright/test';
import { open, register, createRequest, fillRequest, onboardDriver, login, logout, email, watchErrors, btn, back, consentWithdrawal, confirmEmail, fill } from './helpers';

test.use({ actionTimeout: 15_000 });

test('Demo: Anfrage einstellen, Kurier sieht sie und bietet an, Kunde bucht – ohne Bestätigungen, gleiche Handynummer', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page), kunde = email('kunde'), phone = '0151 77778888';
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Tina', last: 'Test', email: kunde, phone });
  await expect(page.getByText('Registrierung abschließen').filter({ visible: true })).toHaveCount(0);
  await createRequest(page, 'Bücherregal');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText(/Anfrage veröffentlicht|Warte auf Angebote|Noch keine Angebote/).filter({ visible: true }).first()).toBeVisible();
  // Bleibt nach dem Neuladen erhalten und steht unter „Aufträge“
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByRole('tab', { name: 'Aufträge' }).filter({ visible: true }).last().click();
  await expect(page.getByText('Bücherregal', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Kai', last: 'Kurier', email: email('kurier'), phone });
  await onboardDriver(page, 'later', ['Auto'], { contact: false });
  await btn(page, 'Online gehen').click();
  await expect(page.getByText('Du bist online').filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Bücherregal', { exact: true }).last().click();
  await btn(page, 'Gegenangebot senden').click();
  await btn(page, 'Gegenangebot senden').click();
  await expect(page.getByText(/Angebot (abgegeben|gesendet|aktiv)|Wartet auf/).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText(/Gebucht|Bestätigt/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Eingangssperre: ohne E-Mail-Link und SMS-Code kommt man nicht in die App; Anfrage von vorher wartet als Entwurf', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // Als Gast ausgefüllte Anfrage liegt als Entwurf auf dem Gerät
  await page.evaluate(() => localStorage.setItem('bringmove.draft', JSON.stringify({ title: 'Bücherregal', category: 'Möbel', size: 'M', value: '', photos: [], pickupStreet: '', pickupZip: '', sellerName: '', sellerPhone: '', dropStreet: '', dropZip: '', notes: '', day: 'Morgen', slot: '' })));
  await page.reload();
  await register(page, 'customer', { first: 'Tina', last: 'Test', email: email('sperre') });
  const gate = page.getByText('Registrierung abschließen').filter({ visible: true }).last();
  await expect(gate).toBeVisible();
  // Neu laden: die Sperre bleibt
  await page.waitForTimeout(1000);
  await page.goto('/'); await expect(gate).toBeVisible({ timeout: 30_000 });
  // Vertippt? Neue Adresse, neuer Link
  await btn(page, 'E-Mail-Adresse ändern').click();
  const neu = email('richtig');
  await fill(page, 'Neue E-Mail-Adresse', neu);
  await btn(page, 'Ändern und Link senden').click();
  await expect(page.getByText(neu, { exact: true }).filter({ visible: true })).toBeVisible();
  await confirmEmail(page);
  await expect(page.getByText('Bestätige noch deine Handynummer, dann kann es losgehen.').filter({ visible: true })).toBeVisible();
  // Falscher Code öffnet nichts
  await btn(page, 'Code per SMS senden').click();
  const code = (await page.getByText(/Dein Code ist \d{6}/).innerText()).match(/\d{6}/)![0];
  await page.getByLabel('6-stelliger Code').fill(code === '111111' ? '222222' : '111111');
  await btn(page, 'Bestätigen').click();
  await expect(page.getByText('Der Code stimmt nicht.').filter({ visible: true }).first()).toBeVisible();
  await page.getByLabel('6-stelliger Code').fill(code);
  await btn(page, 'Bestätigen').click();
  await expect(gate).toHaveCount(0);
  await page.waitForTimeout(1000);
  await page.goto('/');
  await expect(page.getByText('„Bücherregal“ ist noch nicht veröffentlicht').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await btn(page, 'Anfrage prüfen und veröffentlichen').click();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Bücherregal');
  expect(errors).toEqual([]);
});
