/* Marktplatz: Inserieren ohne bestätigte Handynummer, Entwurf speichern, weiterbearbeiten, veröffentlichen, löschen */
import { test, expect, type Page } from '@playwright/test';
import { open, register, back, email, watchErrors, btn, fill, PHOTO, itemBasics, sell, skipBoost, marketPreview } from './helpers';

// Marktplatz ist vorerst aus – für diese Klicktests in der Demo eingeschaltet
test.beforeEach(async ({ page }) => { await marketPreview(page); });

const marketplace = (page: Page) => page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).last().click();
const visible = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();

test('Entwurf speichern und später veröffentlichen – ohne bestätigte Handynummer', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Erna', last: 'Entwurf', email: email('entw') }); // keine Handynummer bestätigt
  await back(page); // Bestätigung überspringen
  await marketplace(page);

  // Erster Entwurf: nur Foto und Titel
  await sell(page);
  const chooser = page.waitForEvent('filechooser');
  await btn(page, 'Fotos hinzufügen').click();
  await (await chooser).setFiles([PHOTO]);
  await expect(page.getByRole('button', { name: 'Foto 1 bearbeiten' }).filter({ visible: true })).toBeVisible();
  await fill(page, 'Titel', 'Stehlampe Messing');
  await btn(page, 'Als Entwurf speichern').click();
  await visible(page, 'Entwurf gespeichert');

  // Zweiter Entwurf, der gelöscht wird
  await sell(page);
  await fill(page, 'Titel', 'Alter Hocker');
  await btn(page, 'Als Entwurf speichern').click();

  await btn(page, 'Mein Marktplatz').click();
  await visible(page, 'Entwürfe (2)');
  await btn(page, 'Entwurf Alter Hocker löschen').click();
  await visible(page, 'Entwürfe (1)');

  // Weiterbearbeiten: Titel und Foto sind wieder da, Rest ergänzen, veröffentlichen
  await btn(page, 'Entwurf Stehlampe Messing weiter bearbeiten').click();
  await expect(page.getByRole('button', { name: 'Foto 1 bearbeiten' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('Titel').filter({ visible: true }).last()).toHaveValue('Stehlampe Messing');
  await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click();
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page);
  await fill(page, 'Preis', '25');
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await skipBoost(page);
  await visible(page, 'Stehlampe Messing');

  expect(errors).toEqual([]);
});
