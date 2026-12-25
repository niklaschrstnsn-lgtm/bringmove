/* Cockpit auf dem Handy: angemeldet bleiben, direkt ins Cockpit, Kennzahlen, Aufgaben, Gebiete steuern, kein seitliches Scrollen */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Inhaber: Cockpit auf dem Handy, bleibt angemeldet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.setViewportSize({ width: 390, height: 844 });
  const manifest = await page.request.get('/console/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).start_url).toBe('/console/#/cockpit');

  await page.goto('/console/#/cockpit');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  // Kästchen sitzt links neben dem Text, nicht darüber
  const keep = page.getByLabel(/angemeldet bleiben/), box = (await keep.boundingBox())!, label = (await page.locator('label[for=keep]').boundingBox())!;
  expect(box.width).toBeLessThan(24); expect(Math.abs(box.x - label.x)).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - label.y - label.height / 2)).toBeLessThan(3);
  await page.getByLabel(/angemeldet bleiben/).check();
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Cockpit', level: 1 })).toBeVisible();
  for (const h of ['Heute', 'Wartet auf dich', 'Servicegebiete', 'Schnellzugriff', 'Was gerade passiert']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
  await expect(page.getByText('Einnahmen BringMove')).toBeVisible();
  await expect(page.getByText('Kuriere online')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  // Gebiet direkt im Cockpit pausieren und wieder freischalten
  await page.getByRole('button', { name: 'Darmstadt und Umgebung pausieren' }).click();
  await expect(page.getByText('Gebiet pausiert')).toBeVisible();
  await page.getByRole('button', { name: 'Darmstadt und Umgebung freischalten' }).click();
  await expect(page.getByText('Gebiet freigeschaltet')).toBeVisible();

  // Neu öffnen (wie die App vom Startbildschirm): weiter angemeldet
  const page2 = await page.context().newPage();
  await page2.goto('/console/#/cockpit');
  await expect(page2.getByRole('heading', { name: 'Cockpit', level: 1 })).toBeVisible();
  await page2.getByRole('link', { name: 'Prüfungen' }).last().click();
  await expect(page2.getByRole('heading', { name: 'Prüfungen', level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
