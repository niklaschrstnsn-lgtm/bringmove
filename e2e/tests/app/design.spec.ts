/* Design auswählen (Wunsch Eigentümer 26.12.2026): antippen ändert sofort, „Übernehmen“ speichert am Konto, Verlassen ohne Übernehmen setzt zurück */
import { test, expect, type Page } from '@playwright/test';
import { account, back, btn, email, logout, open, register, watchErrors } from './helpers';

const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true }).last();
const scheme = (page: Page) => page.evaluate(() => document.documentElement.style.colorScheme);
const bg = (page: Page, name: string | RegExp) => btn(page, name).evaluate(e => getComputedStyle(e).backgroundColor);

test('Design: Vorschau, zurück ohne Übernehmen, Übernehmen, Neustart, Abmelden', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Dana', last: 'Design', email: email('design') });
  await account(page); await btn(page, /^Design/).click();
  await expect(pick(page, 'Blau')).toBeChecked(); await expect(btn(page, '„Blau“ ist eingestellt')).toBeDisabled();

  // Antippen wirkt sofort, auch mehrmals
  await pick(page, 'Dunkel').click(); await expect(pick(page, 'Dunkel')).toBeChecked(); await expect.poll(() => scheme(page)).toBe('dark');
  await expect.poll(() => bg(page, '„Dunkel“ übernehmen')).toBe('rgb(47, 99, 230)');
  await pick(page, 'Grün').click(); await expect.poll(() => bg(page, '„Grün“ übernehmen')).toBe('rgb(11, 122, 85)'); await expect.poll(() => scheme(page)).toBe('light');
  await btn(page, 'Zurück zu meinem Design').click(); await expect(pick(page, 'Blau')).toBeChecked();

  // Verlassen ohne Übernehmen: alles wie vorher
  await pick(page, 'Dunkel').click(); await expect.poll(() => scheme(page)).toBe('dark'); await back(page); await expect.poll(() => scheme(page)).toBe('light');

  // Übernehmen bleibt, auch nach dem Neuladen
  await btn(page, /^Design/).click(); await pick(page, 'Dunkel').click(); await btn(page, '„Dunkel“ übernehmen').click();
  await expect(page.getByText('Design „Dunkel“ übernommen').filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(600); // die Demo speichert mit kurzer Verzögerung
  await page.goto('/'); await expect(page.getByText('Hallo Dana!').filter({ visible: true }).last()).toBeVisible(); await expect.poll(() => scheme(page)).toBe('dark');

  // Abgemeldet gilt wieder Blau
  await logout(page); await expect.poll(() => scheme(page)).toBe('light');
  expect(errors).toEqual([]);
});
