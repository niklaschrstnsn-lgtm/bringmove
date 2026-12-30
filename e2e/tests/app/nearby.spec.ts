/* „In deiner Nähe“ (nearby.ts): Startseite, Liste, Ort, Grund, ausblenden, „Neueste zuerst“. NEAR_SHOTS=<Ordner> speichert Bilder */
import { test, expect, type Page } from '@playwright/test';
import { btn, email, logout, open, register, verifyCustomer, watchErrors } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.NEAR_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.NEAR_SHOTS}/${name}.png` }); } };
const sql = (page: Page, q: string) => page.evaluate(x => { (globalThis as any).__BM_DB.run(x); }, q);

test('In deiner Nähe: erst leer, dann neue Inserate mit Grund, Ort wählen, ausblenden', async ({ page }) => {
  const errors = watchErrors(page); await page.addInitScript(() => localStorage.setItem('bringmove.preview.market', '1')); await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('nv') }); await verifyCustomer(page, '0151 33330001');
  await expect(text(page, 'Was soll transportiert werden?')).toBeVisible(); await expect(page.getByRole('button', { name: 'Alles in deiner Nähe ansehen' })).toHaveCount(0); // nichts da: kein leerer Abschnitt
  const t = Date.now(); for (const [i, [title, zip, ago, type]] of ([['Esstisch aus Eiche', '64285', 0, 'negotiable'], ['Fahrrad 28 Zoll', '64289', 3, 'fixed'], ['Bücherkiste', '10115', 0, 'free'], ['Stehlampe', '64283', 6, 'fixed']] as const).entries())
    await sql(page, `INSERT INTO items (id, seller_id, category, title, description, condition, price_cents, price_type, zip, size, status, created_at, updated_at, published_at, expires_at, search_text) SELECT 'it_near${i}', id, 'moebel', '${title}', '', 'good', ${type === 'free' ? 0 : 4500}, '${type}', '${zip}', 'M', 'active', ${t}, ${t}, ${t - ago * 86400_000 - i * 1000}, ${t + 9e9}, '' FROM users WHERE first_name = 'Vera'`);
  await logout(page); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('nk') }); await verifyCustomer(page, '0151 33330002');
  await btn(page, 'Alles in deiner Nähe ansehen').scrollIntoViewIfNeeded(); await shot(page, '1-start'); await btn(page, 'Alles in deiner Nähe ansehen').click();
  await btn(page, /^Ort: noch keiner/).click(); await page.getByLabel('Postleitzahl').last().fill('64285'); await btn(page, 'Übernehmen').click(); await expect(btn(page, 'Ort: Darmstadt-Bessungen')).toBeVisible();
  const rows = page.getByRole('button', { name: /^(45,00 €|Zu verschenken): / }).filter({ visible: true }); await expect(rows).toHaveCount(4); await expect(rows.first()).toHaveAccessibleName('45,00 €: Esstisch aus Eiche. Ganz in deiner Nähe'); await shot(page, '2-liste');
  await btn(page, 'So sortieren wir').click(); await expect(text(page, /Niemand kann sich hier einen besseren Platz kaufen/)).toBeVisible(); await shot(page, '3-regeln'); await btn(page, 'Verstanden').click();
  await btn(page, 'Mehr zu Stehlampe').click(); await btn(page, 'Diesen Eintrag ausblenden').click(); await expect(rows).toHaveCount(3);
  await text(page, 'Neueste zuerst').click(); await expect(rows.nth(1)).toHaveAccessibleName(/Bücherkiste/);
  await rows.first().click(); await expect(page).toHaveURL(/\/market\/item\//); expect(errors).toEqual([]);
});
