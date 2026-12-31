/* Anderweitig verkaufte Artikel stehen unter „Verkäufe“, nicht mehr bei den laufenden Inseraten (Wunsch Eigentümer 31.12.2026) */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, sell, itemBasics, skipBoost, marketPreview, back, withPhoto } from './helpers.ts';

test('Verkauft: Artikel wandert von „Inserate“ zu „Verkäufe“', async ({ page }) => {
  const errors = watchErrors(page), visible = (t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).first()).toBeVisible();
  await marketPreview(page); await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('verkauft') }); await verifyCustomer(page);
  await sell(page); await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
  await fill(page, 'Titel', 'Stehlampe Messing');
  await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click();
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page); await fill(page, 'Preis', '25'); await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  // Typische Käuferfragen: antippen, Zähler steigt, Antwort steht im Inserat
  await visible('0 von 7'); await btn(page, 'Mängel: Keine').click(); await btn(page, 'Steht im: 2. Stock').click(); await btn(page, 'Hilfe beim Tragen: Ja').click(); await visible('3 von 7');
  if (process.env.ABHOL_BILDER) await page.screenshot({ path: `${process.env.ABHOL_BILDER}/fragen.png` });
  await btn(page, 'Veröffentlichen').click(); await skipBoost(page);
  // Marktplatz: ein Artikel je Zeile, über die ganze Breite
  await back(page); await page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).click(); const card = page.getByRole('button', { name: /^Stehlampe Messing, 25,00/ }).filter({ visible: true }).last();
  await expect(card).toBeVisible(); expect((await card.boundingBox())!.width).toBeGreaterThan(page.viewportSize()!.width * 0.8);
  if (process.env.ABHOL_BILDER) await page.screenshot({ path: `${process.env.ABHOL_BILDER}/liste.png` });
  await expect(page.getByRole('button', { name: 'Auf die Merkliste' }).filter({ visible: true })).toHaveCount(0); // eigenes Inserat
  await card.click(); await expect(btn(page, 'Inserat teilen')).toBeVisible();
  if (process.env.ABHOL_BILDER) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.ABHOL_BILDER}/verkaeufer.png` }); }
  await visible('Beschreibung ergänzen'); await visible('2. Stock'); await visible('Hilfe beim Tragen');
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
