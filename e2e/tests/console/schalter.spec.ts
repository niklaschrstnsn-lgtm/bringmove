/* Konsole: Community aus- und wieder einschalten, mit Rückfrage */
import { test, expect } from '@playwright/test';

test('Inhaber schaltet die Community aus und wieder ein', async ({ page }) => {
  const live = async () => (await (await page.request.get('/api/meta')).json()).groups;
  let yes = false, asked = '';
  page.on('dialog', d => { asked = d.message(); return yes ? d.accept() : d.dismiss(); });
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill('inhaber@e2e.test'); await page.getByLabel('Passwort').fill('E2e!Passwort123'); await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Schalter' }).click();
  await expect(page.getByRole('heading', { name: 'Community' })).toBeVisible();
  await page.getByRole('button', { name: 'Community ausschalten' }).click(); expect(asked).toContain('nichts gelöscht'); expect(await live()).toBe(true); // abgebrochen
  yes = true;
  try {
    await page.getByRole('button', { name: 'Community ausschalten' }).click(); await expect(page.getByText('Community: ausgeschaltet')).toBeVisible(); expect(await live()).toBe(false);
  } finally {
    await page.getByRole('button', { name: 'Community einschalten' }).click(); await expect(page.getByRole('button', { name: 'Community ausschalten' })).toBeVisible();
  }
  expect(await live()).toBe(true); await expect(page.getByText(/Zuletzt geändert/)).toBeVisible();
  if (process.env.SCHALTER_BILD) { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(3800); await page.screenshot({ path: process.env.SCHALTER_BILD }); }
});
