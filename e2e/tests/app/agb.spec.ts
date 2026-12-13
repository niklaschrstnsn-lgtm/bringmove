/* AGB-Zustimmung nachholen: Testkonto (Zustimmung nur zur Testphase) muss zum offiziellen Start den AGB zustimmen */
import { test, expect } from '@playwright/test';
import { open, register, btn } from './helpers';

test('Kunde: AGB-Zustimmung nachholen, danach geht es normal weiter', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Ada', last: 'Agb', email: `ada${Date.now()}@e2e.test`, phone: '0151 23456789' });
  // So sieht ein Konto aus der Testphase aus (Demo-Datenbank liegt im Browser)
  await page.evaluate(() => (window as any).__BM_DB.run("UPDATE users SET terms_version = 'testphase'"));
  await expect(page.getByText('Unsere AGB')).toBeVisible({ timeout: 15_000 });
  const weiter = btn(page, 'Zustimmen und weiter');
  await expect(weiter).toBeDisabled();
  await page.getByRole('checkbox', { name: /stimme ihnen zu/ }).click();
  await weiter.click();
  await expect(page.getByText('Unsere AGB')).toBeHidden();
  await expect(page.getByText(/Danke! Viel Spaß/).first()).toBeVisible();
});
