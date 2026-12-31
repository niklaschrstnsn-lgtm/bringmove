/* Marktplatz so, wie er live eingeschaltet ist: zusammen mit der Community und mit direktem Bezahlen (switches.ts, useMarketLive).
 * MARKT_SHOTS=<Ordner> speichert Bilder. */
import { test, expect, type Page } from '@playwright/test';
import { open, marketPreview, register, verifyCustomer, logout, email, watchErrors, btn, fill, back, withPhoto, itemBasics, takeFull } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.MARKT_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.MARKT_SHOTS}/${name}.png` }); } };
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true });

test('Marktplatz und Community zusammen: beides in der Leiste, einstellen über das Plus, finden über Start und Menü', async ({ page }) => {
  const errors = watchErrors(page);
  await marketPreview(page, { groups: true }); await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('mv') }); await verifyCustomer(page, '0151 33336666');
  // „Markt“ steht neben „Community“ in der Leiste, auch auf schmalen Handys passt jedes Wort
  await expect(tab(page, 'Community')).toBeVisible(); await tab(page, 'Marktplatz').click(); await expect(text(page, 'Noch keine Inserate')).toBeVisible(); await expect(tab(page, 'Marktplatz')).toHaveAttribute('aria-selected', 'true'); await tab(page, 'Start').click();
  // genau fünf Punkte, das Profil liegt als Bild oben rechts
  await expect(tab(page, /./)).toHaveCount(5); await expect(tab(page, 'Profil')).toHaveCount(0); await btn(page, 'Mein Profil').click(); await expect(btn(page, 'Konto und Einstellungen')).toBeVisible(); await shot(page, '1-profil'); await tab(page, 'Community').click(); await expect(btn(page, 'Mein Profil')).toBeVisible(); await shot(page, '1-community'); await tab(page, 'Start').click();
  const size = page.viewportSize()!; await page.setViewportSize({ width: 320, height: size.height }); await shot(page, '1-schmal');
  for (const w of ['Start', 'Community', 'Markt', 'Nachrichten']) expect(await page.getByRole('tablist').getByText(w, { exact: true }).filter({ visible: true }).last().evaluate(e => e.scrollWidth <= e.clientWidth + 1), w).toBe(true);
  await page.setViewportSize(size); await shot(page, '1-start');
  await tab(page, /^Anfragen:/).click(); await shot(page, '2-plus'); await btn(page, 'Artikel verkaufen').click();
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(text(page, 'Titelbild')).toBeVisible();
  await fill(page, 'Titel', 'Bücherregal aus Buche');
  await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click(); await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page); await fill(page, 'Preis', '45'); await fill(page, 'PLZ', '64285');
  await expect(text(page, /Käufer bezahlen dich direkt/)).toBeVisible(); await expect(page.getByText(/oder über BringMove/).filter({ visible: true })).toHaveCount(0); await shot(page, '3-verkaufen');
  await expect(text(page, 'Darmstadt-Bessungen – im Servicegebiet')).toBeVisible(); await btn(page, 'Veröffentlichen').click();
  await expect(text(page, '45,00 €')).toBeVisible(); await shot(page, '4-inserat'); await back(page); await logout(page);

  await register(page, 'customer', { first: 'Kai', last: 'Kauf', email: email('mk') }); await verifyCustomer(page, '0151 55557777');
  await btn(page, 'Menü öffnen').click(); await btn(page, 'Marktplatz').click();
  await expect(text(page, 'Bücherregal aus Buche')).toBeVisible(); await expect(tab(page, 'Community')).toBeVisible(); await shot(page, '5-marktplatz');
  await page.getByRole('button', { name: /^Bücherregal aus Buche, 45/ }).filter({ visible: true }).last().click(); // Karte im Marktplatz, nicht die gleiche auf der Startseite darunter
  await takeFull(page); await expect(text(page, /Zahlung privat/)).toBeVisible(); await expect(page.getByText(/Servicegebühr/).filter({ visible: true })).toHaveCount(0); await shot(page, '6-kaufen');
  expect(errors).toEqual([]);
});

test('Marktplatz aus: nirgends zu sehen', async ({ page }) => {
  await open(page); await register(page, 'customer', { first: 'Olli', last: 'Ohne', email: email('mo') }); await verifyCustomer(page, '0151 77778888');
  await expect(page.getByText('Marktplatz').filter({ visible: true })).toHaveCount(0);
  await tab(page, /^Anfragen:/).click(); await expect(text(page, 'Transport anfragen')).toBeVisible(); await expect(page.getByRole('button', { name: 'Artikel verkaufen' })).toHaveCount(0);
});
