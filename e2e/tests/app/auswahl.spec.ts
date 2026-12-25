/* „Erst mal umschauen“ auf der Startseite, kürzere Anmeldeseite, X in Fenstern und „Idee oder Feedback“ (Wunsch Eigentümer 25.12.2026) */
import { test, expect, type Page } from '@playwright/test';
import { back, btn, email, marketPreview, open, register, watchErrors } from './helpers';

const see = (page: Page, t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).last()).toBeVisible();
const choice = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true });
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };

test('Gast: Auswahl führt in den passenden Bereich, die Anfrage geht ohne Konto', async ({ page }) => {
  const errors = watchErrors(page);
  await marketPreview(page, { groups: true });
  await open(page); await shot(page, 'start');
  await btn(page, 'Erst mal umschauen').click(); await see(page, 'Was hast du vor?'); await shot(page, 'auswahl');
  for (const n of ['Transport anfragen', 'Kaufen und verkaufen', 'Als Kurier Geld verdienen', 'Mein Geschäft eintragen', 'Community']) await expect(choice(page, n)).toBeVisible();
  await btn(page, 'Fenster schließen').click(); await expect(page.getByText('Was hast du vor?').filter({ visible: true })).toHaveCount(0);

  await btn(page, 'Erst mal umschauen').click(); await choice(page, 'Transport anfragen').click(); await see(page, 'Schritt 1 von 4');
  await page.goto('/'); await btn(page, 'Erst mal umschauen').click(); await choice(page, 'Kaufen und verkaufen').click(); await expect(page).toHaveURL(/\/market$/); await shot(page, 'markt-gast');
  await page.goto('/'); await btn(page, 'Erst mal umschauen').click(); await choice(page, 'Als Kurier Geld verdienen').click();
  await expect(page.getByRole('radio', { name: 'Als Kurier', exact: true }).filter({ visible: true })).toBeChecked();
  await page.goto('/'); await btn(page, 'Erst mal umschauen').click(); await choice(page, 'Mein Geschäft eintragen').click();
  await expect(page.getByRole('radio', { name: 'Als Geschäft', exact: true }).filter({ visible: true })).toBeChecked();
  expect(errors).toEqual([]);
});

test('Gast: Ausgeschaltete Bereiche stehen nicht in der Auswahl', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.groups', '0'));
  await open(page); await btn(page, 'Erst mal umschauen').click(); await expect(choice(page, 'Transport anfragen')).toBeVisible();
  await expect(choice(page, 'Kaufen und verkaufen')).toHaveCount(0); await expect(choice(page, 'Community')).toHaveCount(0);
});

test('Kleines Handy: Auf der Startseite überdeckt sich nichts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 }); await open(page); await shot(page, 'start-klein');
  const slogan = (await page.getByText('Menschen verbinden. Dinge bewegen.').last().boundingBox())!, first = (await btn(page, 'Konto erstellen').boundingBox())!, help = (await page.getByRole('link', { name: 'Hilfe' }).last().boundingBox())!;
  expect(slogan.y + slogan.height).toBeLessThan(first.y); expect(help.y + help.height).toBeLessThanOrEqual(600);
});

test('Anmeldeseite ist kurz und nennt Datenschutz und Impressum; Feedback ist vorausgewählt', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { contact: false }); await btn(page, 'Anmelden').click(); await see(page, 'Willkommen zurück!'); await shot(page, 'anmelden');
  for (const n of ['Hilfe & Support', 'Datenschutz', 'Impressum']) await expect(page.getByRole('link', { name: n, exact: true }).filter({ visible: true })).toBeVisible();
  await back(page); await register(page, 'customer', { first: 'Ida', last: 'Idee', email: email('idee') });
  await page.evaluate(() => { history.pushState({}, '', '/help'); dispatchEvent(new PopStateEvent('popstate')); });
  await btn(page, 'Idee oder Feedback').click(); await see(page, 'Lob & Feedback'); await shot(page, 'feedback');
  await page.getByLabel('Deine Nachricht').filter({ visible: true }).last().fill('Die Auswahl am Anfang gefällt mir gut.');
  await btn(page, 'Nachricht senden').click(); await see(page, /Fall-Nr/);
  expect(errors).toEqual([]);
});
