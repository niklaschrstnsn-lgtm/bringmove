/* Werbung: Eintrag über einen Werbe-Link auf der Website, Auswertung in der Konsole, Ausgabe eintragen, Link-Baukasten – auf dem Handy */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Inhaber: Werbe-Auswertung mit Kosten pro Eintrag', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.setViewportSize({ width: 390, height: 844 });

  // Eintragung wie über die Website mit Instagram-Link
  const r = await page.request.post('/api/waitlist', { data: { role: 'customer', email: `werbung-${Date.now()}@e2e.test`, zip: '64283', consent: true, page: '/',
    utm: { source: 'instagram', medium: 'paid', campaign: 'e2etest' } } });
  expect(r.ok()).toBe(true);

  await page.goto('/console/#/campaigns');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Werbung', level: 1 })).toBeVisible();
  await expect(page.getByText('Instagram', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Plattform').first().fill('instagram');
  await page.getByLabel('Kampagne (optional)').fill('e2etest');
  await page.getByLabel('Betrag in Euro').fill('2,50');
  await page.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page.getByText('Ausgabe eingetragen')).toBeVisible();
  await expect(page.getByText('Gut – weiterlaufen lassen').first()).toBeVisible();

  // Link-Baukasten
  await page.locator('#lk-source').selectOption('tiktok');
  await page.locator('#lk-campaign').fill('Woche 1');
  await expect(page.locator('#lk-url')).toHaveValue('https://bringmove.de/?utm_source=tiktok&utm_medium=paid&utm_campaign=woche-1');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  // Ausgabe wieder löschen
  await page.getByRole('button', { name: /^Ausgabe vom .* löschen$/ }).first().click();
  await expect(page.getByText('Ausgabe gelöscht')).toBeVisible();
  expect(errors).toEqual([]);
});
