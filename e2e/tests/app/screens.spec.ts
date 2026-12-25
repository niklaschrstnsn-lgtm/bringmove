/* Durchlauf der übrigen Bildschirme: Profil, Datenschutz/Datenauskunft, Benachrichtigungen, Hilfe, Support-Chat, Stornieren, Fahrer-Unterseiten */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, tap, back, createRequest, inbox, home, publish, orders, account } from './helpers';

const heading = (page: Page, text: string) => expect(page.getByText(text, { exact: true }).filter({ visible: true }).first()).toBeVisible();
const tab = (page: Page, name: string) => page.getByText(name, { exact: true }).filter({ visible: true }).last().click();

test('Kunde: Profil, Datenauskunft, Hilfe, Benachrichtigungen, Support-Chat, Anfrage zurückziehen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);

  // Plus in der Leiste: Auswahl Transport oder Verkauf
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click();
  await expect(page.getByText('Was möchtest du machen?').filter({ visible: true })).toBeVisible();
  await btn(page, 'Transport anfragen').click();
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await back(page);

  await account(page);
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
  // Hilfe & Support (neues Design): Hub → Ich bin Kunde → Zahlung & Gebühren, Häufige Fragen, Problem melden
  await tap(page, 'Hilfe & Support');
  await heading(page, 'Wir sind für dich da!');
  await btn(page, 'Ich bin Kunde').click();
  await btn(page, 'Zahlung & Gebühren').click();
  await expect(page.getByText('Was kostet ein Transport?').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await back(page);
  await btn(page, 'Häufige Fragen').click();
  await btn(page, 'Wie kann ich meine Bestellung stornieren?').click();
  await expect(page.getByText(/Auftrag stornieren/).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await btn(page, 'Problem mit einem Auftrag melden').click();
  await heading(page, 'Art des Problems');
  await back(page);
  await back(page);

  // Postfach oben rechts: Benachrichtigungen
  await inbox(page, 'Benachrichtigungen');
  await heading(page, 'Keine Benachrichtigungen');
  await back(page); await back(page); // aus den Einstellungen zurück zu „Mein Profil“
  // Support-Chat über „Nachrichten“ in der Leiste: keine Schnellantworten für Lieferungen („Bitte klingeln“)
  await page.getByRole('tab', { name: /^Nachrichten/ }).filter({ visible: true }).last().click();
  await tap(page, 'BringMove Support');
  await expect(page.getByRole('button', { name: 'Bitte klingeln.' })).toHaveCount(0);
  await page.getByPlaceholder('Nachricht schreiben …').filter({ visible: true }).fill('Hallo, kurze Frage');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Hallo, kurze Frage').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Wobei kann ich dir helfen\?/).filter({ visible: true })).toBeVisible(); // der Assistent antwortet sofort
  await back(page);

  // Offene Anfrage ohne Angebote zurückziehen – von der Übersicht aus (Nachrichten erneut antippen)
  await home(page);
  await expect(page.getByText('Was möchtest du transportieren?').filter({ visible: true })).toBeVisible();
  await createRequest(page, 'Regal');
  await publish(page);
  await page.getByText('Regal', { exact: true }).filter({ visible: true }).last().click();
  await btn(page, 'Anfrage zurückziehen').click();
  await expect(page.getByText('Anfrage zurückziehen?').filter({ visible: true })).toBeVisible();
  await btn(page, /^Anfrage zurückziehen$/).click(); // ohne Grund, die Angabe ist freiwillig
  await expect(page.getByText('Anfrage zurückgezogen').filter({ visible: true }).first()).toBeVisible();
  await orders(page);
  await btn(page, 'Vergangen').click();
  await expect(page.getByText('Storniert', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Fahrer: Einnahmen, Fahrzeug, Einsatzgebiet', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer'), phone: '0151 11112222' });
  await onboardDriver(page);
  await tab(page, 'Profil');
  for (const [row, expectText] of [['Meine Einnahmen', /8 % Provision vom Lieferpreis gehen an BringMove/], ['Fahrzeug', /Kennzeichen/], ['Einsatzgebiet', /Umkreis/], ['Live-Standort & Datenschutz', /wird gerade nicht geteilt/]] as const) {
    await tap(page, row);
    await expect(page.getByText(expectText).filter({ visible: true }).first()).toBeVisible();
    await back(page);
  }
  await tap(page, 'Datenschutz & meine Daten');
  await heading(page, 'Meine Daten');
  await back(page);
  expect(errors).toEqual([]);
});
