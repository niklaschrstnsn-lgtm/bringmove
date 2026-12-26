/* Jarvis in der Konsole: ohne Anmeldung Hinweis, Anmeldung über die Konsole, Menüpunkt „Jarvis“, Seite bereit (ohne Gespräch zu starten) */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Inhaber: Jarvis über Anmeldung und Menü öffnen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });

  const manifest = await page.request.get('/console/jarvis.webmanifest');
  expect((await manifest.json()).start_url).toBe('/console/jarvis.html');

  // Ohne Anmeldung: Hinweis und Weg zur Anmeldung, danach zurück zu Jarvis
  await page.goto('/console/jarvis.html');
  await expect(page.getByRole('heading', { name: 'Bitte anmelden' })).toBeVisible();
  await page.getByRole('link', { name: 'Zur Anmeldung' }).click();
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByLabel(/angemeldet bleiben/).check();
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/console\/jarvis\.html$/);
  await expect(page.getByText('Bereit, Sir.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jarvis rufen' })).toBeEnabled();

  // Zurück ins Cockpit und über das Menü wieder zu Jarvis
  await page.getByRole('link', { name: 'Cockpit' }).click();
  await expect(page.getByRole('heading', { name: /^Hallo/, level: 1 })).toBeVisible();
  const menu = page.getByRole('button', { name: /Menü/ });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Jarvis', exact: true }).click();
  await expect(page.getByText('Bereit, Sir.')).toBeVisible();
  expect(errors).toEqual([]);
});
