/* Marktplatz: Paket „Galerie“ buchen, große Bilder zum Wischen ganz oben. GAL_SHOTS=<Ordner> speichert Bilder */
import { test, expect, type Page } from '@playwright/test';
import { btn, email, fill, itemBasics, marketPreview, open, register, sell, verifyCustomer, watchErrors, withPhoto } from './helpers';

const shot = async (page: Page, name: string) => { if (process.env.GAL_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.GAL_SHOTS}/${name}.png` }); } };

test('Galerie: nach dem Einstellen buchen, oben gekennzeichnet zum Wischen, beim Suchen weg', async ({ page }) => {
  const errors = watchErrors(page); await marketPreview(page); await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('gal') }); await verifyCustomer(page, '0151 33330011');
  await page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).last().click(); await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await fill(page, 'Titel', 'Sessel in Grün'); await btn(page, /Kategorie/).click(); await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page); await fill(page, 'Preis', '40'); await fill(page, 'PLZ', '64285'); await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible(); await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('Dein Inserat ist online').last()).toBeVisible();
  // Zwei weitere Inserate mit demselben Foto, damit es etwas zu wischen gibt
  await page.evaluate(() => { const db = (globalThis as any).__BM_DB, cols = db.exec('PRAGMA table_info(items)')[0].values.map((c: string[]) => c[1]);
    for (const [k, title] of [['b', 'Rennrad'], ['c', 'Kommode']]) { db.run(`INSERT INTO items (${cols.join(',')}) SELECT ${cols.map((c: string) => c === 'id' ? `id || '${k}'` : c === 'title' ? `'${title}'` : c === 'gallery_until' ? 'expires_at' : c).join(',')} FROM items WHERE title = 'Sessel in Grün'`); db.run(`INSERT INTO item_images (item_id, upload_id, position) SELECT item_id || '${k}', upload_id, position FROM item_images WHERE item_id IN (SELECT id FROM items WHERE title = 'Sessel in Grün')`); } });
  await page.getByRole('radio', { name: 'Galerie für 7,99 €' }).filter({ visible: true }).last().click(); await shot(page, '1-buchen'); await btn(page, 'Galerie buchen · 7,99 €').click();
  await expect(page.getByText(/In der Galerie bis/).filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Zurück').click(); const slides = page.getByRole('button', { name: /^Anzeige: / }).filter({ visible: true }); await expect(slides).toHaveCount(3); await shot(page, '2-galerie');
  const search = page.getByPlaceholder(/^(Suchen|Was suchst)/).filter({ visible: true }).last(); await search.fill('Sessel'); await expect(slides).toHaveCount(0); await search.fill(''); await expect(slides).toHaveCount(3);
  await slides.first().click(); await expect(page).toHaveURL(/\/market\/item\//); expect(errors).toEqual([]);
});
