/* Marktplatz in „Einfach & groß“ (Wunsch Eigentümer 25.12.2026): Karte auf dem Start, suchen, Bereich wählen, ansehen, kaufen, verkaufen */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, watchErrors, btn, account, back, email, marketPreview, logout } from './helpers';

const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const shot = async (page: Page, name: string) => { if (process.env.EINFACH_BILDER) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.EINFACH_BILDER}/${name}.png` }); } };
const turnOn = async (page: Page) => { await account(page); await page.getByRole('switch', { name: 'Ansicht Einfach und groß' }).filter({ visible: true }).last().click(); await btn(page, 'Einfache Ansicht einschalten').click(); await see(page, 'Guten Tag!'); };
/** Inserate direkt in die Demo-Datenbank: 12 Stück, damit „Mehr Artikel zeigen“ erscheint */
const seed = (page: Page) => page.evaluate(() => {
  const db = (globalThis as any).__BM_DB, t = Date.now();
  const put = (n: number, title: string, cat: string, price: number, type: string) => db.run(`INSERT INTO items (id, seller_id, category, title, description, condition, price_cents, price_type, zip, size, status, bringmove, created_at, updated_at, published_at, expires_at, search_text) SELECT 'it_e${n}', id, '${cat}', '${title}', 'Gut erhalten.', 'good', ${price}, '${type}', '64285', 'M', 'active', 1, ${t}, ${t}, ${t - n}, ${t + 9e9}, '${title.toLowerCase()}' FROM users WHERE first_name = 'Vera'`);
  put(0, 'Esstisch aus Eiche', 'moebel', 9000, 'negotiable'); put(1, 'Stehlampe', 'moebel', 0, 'free'); for (let n = 2; n < 12; n++) put(n, `Stuhl Nummer ${n}`, 'moebel', 1500, 'fixed');
});

test('Einfach & groß: Marktplatz vom Start öffnen, suchen, ansehen, Kaufanfrage, verkaufen', async ({ page }) => {
  const errors = watchErrors(page); await marketPreview(page, { groups: true }); await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: email('ev') }); await verifyCustomer(page, '0151 33330031'); await seed(page); await page.waitForTimeout(600);
  await logout(page);
  await register(page, 'customer', { first: 'Erna', last: 'Senior', email: email('ee') }); await verifyCustomer(page, '0151 33330032'); await turnOn(page);
  const card = page.getByRole('button', { name: 'Marktplatz', exact: true }).filter({ visible: true }).first(); // das Profil darunter hat eine gleichnamige Zeile
  await card.scrollIntoViewIfNeeded(); await shot(page, '1-start'); await card.click();
  await see(page, 'Gebrauchtes und Neues von Menschen aus Ihrer Nähe.'); await see(page, '12 Artikel'); await shot(page, '2-markt');
  await expect(page.getByRole('button', { name: 'Filter' }).filter({ visible: true })).toHaveCount(0);
  // Erst zehn, dann mehr
  await expect(page.getByRole('button', { name: /^Stuhl Nummer 11/ })).toHaveCount(0); await btn(page, 'Mehr Artikel zeigen').click(); await expect(btn(page, /^Stuhl Nummer 11/)).toBeVisible();
  // Suchen, nichts gefunden, Bereich
  const search = page.getByPlaceholder('Was suchen Sie?').filter({ visible: true }).last(); await search.fill('Klavier'); await see(page, 'Nichts gefunden');
  await search.fill('Esstisch'); await see(page, '1 Artikel'); await btn(page, /^Esstisch aus Eiche/).scrollIntoViewIfNeeded(); await shot(page, '3-artikel');
  await btn(page, /^Esstisch aus Eiche/).click(); await see(page, 'Beschreibung'); await shot(page, '4-ansehen');
  await btn(page, 'Kaufen für 90,00 €').click(); await see(page, /Zahlung privat/); await shot(page, '5-kaufen'); await btn(page, 'Abbrechen').click(); await page.waitForTimeout(400);
  await back(page); await see(page, '1 Artikel'); await btn(page, 'Meine Käufe und Verkäufe').click(); await shot(page, '6-meine'); await back(page);
  await btn(page, 'Artikel verkaufen').click(); await expect(page.getByLabel('Titel', { exact: true }).filter({ visible: true }).last()).toBeVisible(); await shot(page, '7-verkaufen');
  // nirgends „du“
  await expect(page.getByText(/\b(du|dein|deine|dir|dich)\b/i).filter({ visible: true })).toHaveCount(0); expect(errors).toEqual([]);
});
test('Einfach & groß: Marktplatz aus, dann auch keine Karte', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Erna', last: 'Senior', email: email('ea') }); await turnOn(page);
  await expect(btn(page, /Transport/)).toBeVisible(); await expect(page.getByRole('button', { name: 'Marktplatz', exact: true })).toHaveCount(0);
});
