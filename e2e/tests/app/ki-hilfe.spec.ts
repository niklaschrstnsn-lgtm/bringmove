/* KI-Hilfe (docs/VERSCHMELZEN.md Teil a): ohne Schalter unsichtbar, sonst nur mit Zustimmung und jederzeit wieder aus */
import { test, expect } from '@playwright/test';
import { account, back, btn, email, open, register, watchErrors } from './helpers';

test('Schalter aus: im Profil steht nichts von der KI-Hilfe', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kim', last: 'Ohne', email: email('kiaus') });
  await account(page); await expect(btn(page, /^Design/)).toBeVisible(); await expect(btn(page, /^KI-Hilfe/)).toHaveCount(0);
});
test('Zustimmung: lesen, einschalten, wieder ausschalten', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => { localStorage.setItem('bringmove.preview.ki', '1'); if (!localStorage.getItem('bringmove.kiask')) localStorage.setItem('bringmove.kiask', 'no'); });
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kim', last: 'Mit', email: email('kian') });
  await account(page); await expect(btn(page, 'KI-Hilfe')).toContainText('Aus'); await btn(page, 'KI-Hilfe').click();
  await expect(page.getByText(/Mistral AI in Frankreich/).filter({ visible: true })).toBeVisible(); await expect(page.getByText(/bucht und bezahlt nie/).filter({ visible: true })).toBeVisible();
  if (process.env.KI_BILDER) { await page.waitForTimeout(4000); await page.screenshot({ path: `${process.env.KI_BILDER}/ki-aus.png` }); }
  await btn(page, 'KI-Hilfe einschalten').click(); await expect(page.getByText('Die KI-Hilfe ist an').filter({ visible: true })).toBeVisible();
  if (process.env.KI_BILDER) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.KI_BILDER}/ki-an.png` }); }
  await back(page); await expect(btn(page, 'KI-Hilfe')).toContainText('An'); await btn(page, 'KI-Hilfe').click();
  await btn(page, 'KI-Hilfe ausschalten').click(); await expect(page.getByText('Die KI-Hilfe ist aus').filter({ visible: true })).toBeVisible();
  await back(page); await expect(btn(page, 'KI-Hilfe')).toContainText('Aus'); expect(errors).toEqual([]);
});
