/* Computer-Ansicht (25.12.2026): ab 1000 px Menü oben und volle Breite für Kunden, Kuriere und Gäste; am Handy bleibt alles wie vorher */
import { expect, test, type Page } from '@playwright/test';
import { btn, email, fillRequest, goOnline, login, onboardDriver, open, publish, register, verifyCustomer, watchErrors } from './helpers';

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
const menu = (page: Page) => page.getByRole('tablist', { name: 'Hauptmenü' });
const low = (page: Page) => page.getByRole('tablist', { name: 'Hauptnavigation' }).filter({ visible: true });
/** Klick im Menü, danach ist der Punkt aktiv */
async function pick(page: Page, name: string | RegExp) { const t = menu(page).getByRole('tab', { name }); await t.click(); await expect(t).toHaveAttribute('aria-selected', 'true'); }
const shot = async (page: Page, name: string) => { if (process.env.PCSHOT) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.PCSHOT}/${name}.png` }); } };

test('Kunde und Kurier nutzen BringMove am Computer wie eine Website', async ({ page }) => {
  const errors = watchErrors(page), mail = email('pc');
  await open(page); await expect(low(page)).toHaveCount(0); await expect(menu(page).getByRole('tab')).toHaveCount(0);
  await register(page, 'customer', { first: 'Lea', last: 'Muster', email: mail, phone: '0151 23456789' });
  await expect(page.getByText('Registrierung abschließen').filter({ visible: true }).last()).toBeVisible(); await expect(menu(page).getByRole('tab')).toHaveCount(0); // gesperrt: kein Menü
  await shot(page, 'sperre'); await verifyCustomer(page);
  await expect(menu(page).getByRole('tab', { name: 'Start' })).toHaveAttribute('aria-selected', 'true'); await expect(low(page)).toHaveCount(0);
  // Anfrage über den Knopf oben: beim Ausfüllen verschwindet das Menü
  await btn(page, 'Transport anfragen').click(); await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible(); await expect(menu(page).getByRole('tab')).toHaveCount(0);
  await fillRequest(page, 'Bücherregal'); await publish(page);
  // Auftragsliste → Auftrag → Menü: Seiten stapeln sich nicht
  await pick(page, 'Aufträge'); await page.getByText('Bücherregal', { exact: true }).filter({ visible: true }).last().click();
  await expect(btn(page, 'Anfrage bearbeiten')).toBeVisible(); await expect(menu(page).getByRole('tab', { name: 'Aufträge' })).toHaveAttribute('aria-selected', 'true');
  for (const n of ['Profil', /^Nachrichten/, 'Start', 'Aufträge']) await pick(page, n);
  await expect(btn(page, 'Anfrage bearbeiten')).toHaveCount(0); await expect(page).toHaveTitle('Aufträge | BringMove');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Schmales Fenster: wieder die App-Ansicht mit Leiste unten
  await page.setViewportSize({ width: 390, height: 844 }); await expect(menu(page)).toHaveCount(0); await expect(low(page)).toHaveCount(1);
  await page.setViewportSize({ width: 1440, height: 900 }); await expect(low(page)).toHaveCount(0);
  await pick(page, 'Profil'); await page.getByText('Abmelden', { exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast Fragen?').filter({ visible: true }).last()).toBeVisible();

  await register(page, 'driver', { first: 'Max', last: 'Kurier', email: email('pcd'), phone: '0151 23456780' });
  await onboardDriver(page, 'registered'); await pick(page, 'Start'); await goOnline(page); await shot(page, 'kurier-start');
  await pick(page, 'Aufträge'); await shot(page, 'kurier-liste'); await page.getByText(/^Bücherregal/).filter({ visible: true }).last().click();
  await expect(menu(page).getByRole('tab', { name: 'Aufträge' })).toHaveAttribute('aria-selected', 'true'); await shot(page, 'kurier-auftrag');
  for (const n of ['Lieferfahrt', /^Nachrichten/, 'Profil', 'Aufträge']) await pick(page, n);
  await expect(low(page)).toHaveCount(0); expect(errors).toEqual([]);
});

test('Einfache Ansicht bleibt am Computer, wie sie ist', async ({ page }) => {
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Erna', last: 'Alt', email: email('pce'), phone: '0151 23456781' }, { easy: true });
  await expect(menu(page)).toHaveCount(0); await expect(page.getByText('Guten Tag!').filter({ visible: true }).first()).toBeVisible();
});

test('Anmelden am Computer führt in den eigenen Bereich', async ({ page }) => {
  const mail = email('pcl');
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Lea', last: 'Muster', email: mail, phone: '0151 23456782' });
  await pick(page, 'Profil'); await page.getByText('Abmelden', { exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast Fragen?').filter({ visible: true }).last()).toBeVisible();
  await login(page, mail); await expect(menu(page).getByRole('tab', { name: 'Start' })).toHaveAttribute('aria-selected', 'true');
});
