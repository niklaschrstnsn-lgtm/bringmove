/* Durchlauf der übrigen Bildschirme: Profil, Datenschutz/Datenauskunft, Benachrichtigungen, Hilfe, Support-Chat, Stornieren, Fahrer-Unterseiten */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, tap, back, createRequest } from './helpers';

const heading = (page: Page, text: string) => expect(page.getByText(text, { exact: true }).filter({ visible: true }).first()).toBeVisible();
const tab = (page: Page, name: string) => page.getByText(name, { exact: true }).filter({ visible: true }).last().click();

test('Kunde: Profil, Datenauskunft, Hilfe, Benachrichtigungen, Support-Chat, Anfrage zurückziehen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);

  await tab(page, 'Profil');
  await tap(page, 'Datenschutz & meine Daten');
  await heading(page, 'Meine Daten');
  const download = page.waitForEvent('download');
  await tap(page, 'Meine Daten herunterladen');
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^bringmove-daten-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await (await file.createReadStream()).toArray().then(c => Buffer.concat(c).toString('utf8')));
  expect(data.konto.vorname).toBe('Kim');
  expect(JSON.stringify(data)).not.toMatch(/scrypt\$|password/i);
  await back(page);

  await tap(page, 'Benachrichtigungen einstellen');
  await heading(page, 'Immer aktiv');
  await back(page);
  await tap(page, 'Sicherheit & Sitzungen');
  await heading(page, 'Aktive Sitzungen');
  await back(page);
  await tap(page, 'Hilfe');
  await tap(page, 'Bezahlung');
  await back(page);
  await btn(page, 'Problem melden').click();
  await heading(page, 'Art des Problems');
  await back(page);
  await back(page);

  await page.getByRole('button', { name: 'Benachrichtigungen', exact: true }).filter({ visible: true }).last().click();
  await heading(page, 'Keine Benachrichtigungen');
  await back(page);

  // Support-Chat: keine Schnellantworten für Lieferungen („Bitte klingeln“)
  await tab(page, 'Nachrichten');
  await tap(page, 'BringMove Support');
  await expect(page.getByRole('button', { name: 'Bitte klingeln.' })).toHaveCount(0);
  await page.getByPlaceholder('Nachricht schreiben …').filter({ visible: true }).fill('Hallo, kurze Frage');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Hallo, kurze Frage').filter({ visible: true })).toBeVisible();
  await back(page);

  // Offene Anfrage ohne Angebote zurückziehen
  await tab(page, 'Start');
  await createRequest(page, 'Regal');
  await btn(page, 'Anfrage veröffentlichen').click();
  await page.getByText('Regal', { exact: true }).filter({ visible: true }).last().click();
  await btn(page, 'Anfrage zurückziehen').click();
  await expect(page.getByText('Anfrage zurückziehen?').filter({ visible: true })).toBeVisible();
  await btn(page, 'Stornieren').click();
  await expect(page.getByText('Anfrage zurückgezogen').filter({ visible: true }).first()).toBeVisible();
  await tab(page, 'Aufträge');
  await expect(page.getByText('Storniert', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Fahrer: Verdienst, Auszahlungskonto, Fahrzeug, Einsatzgebiet', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer'), phone: '0151 11112222' });
  await onboardDriver(page);
  await tab(page, 'Profil');
  for (const [row, expectText] of [['Verdienst & Auszahlungen', /Verdienst/], ['Auszahlungskonto', /IBAN/], ['Bearbeiten', /Kennzeichen/], ['Kein fester Standort', /Umkreis/]] as const) {
    await tap(page, row);
    await expect(page.getByText(expectText).filter({ visible: true }).first()).toBeVisible();
    await back(page);
  }
  await tap(page, 'Datenschutz & meine Daten');
  await heading(page, 'Meine Daten');
  await back(page);
  expect(errors).toEqual([]);
});
