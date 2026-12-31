/* Anderweitig verkaufte Artikel stehen unter „Verkäufe“, nicht mehr bei den laufenden Inseraten (Wunsch Eigentümer 31.12.2026) */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, sell, itemBasics, skipBoost, marketPreview, back } from './helpers.ts';

test('Verkauft: Artikel wandert von „Inserate“ zu „Verkäufe“', async ({ page }) => {
  const errors = watchErrors(page), visible = (t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).first()).toBeVisible();
  await marketPreview(page); await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('verkauft') }); await verifyCustomer(page);
  await sell(page);
  await fill(page, 'Titel', 'Stehlampe Messing');
  await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click();
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page); await fill(page, 'Preis', '25'); await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click(); await skipBoost(page);
  await btn(page, 'Anderweitig verkauft').click();
  await page.getByRole('button', { name: /^Ja|Als verkauft/ }).filter({ visible: true }).last().click();
  await visible('Du findest den Artikel unter „Verkäufe“.');
  await back(page); await btn(page, 'Mein Marktplatz').click();
  await visible('Gerade nichts online');
  await btn(page, 'Verkäufe').click();
  await visible('Verkauft (1)'); await visible(/^Inseriert für 25,00\s€ · /);
  await page.getByRole('button', { name: 'Stehlampe Messing, Verkauft' }).filter({ visible: true }).click(); await visible('Inserat');
  expect(errors).toEqual([]);
});
