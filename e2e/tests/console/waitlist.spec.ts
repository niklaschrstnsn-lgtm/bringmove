/* Warteliste: vier Gruppen getrennt gezählt und filterbar (Kunden, Fahrer, Unternehmen, Marktplatz) */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Inhaber: Warteliste zeigt die Marktplatz-Gruppe getrennt', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const email = `markt-${Date.now()}@e2e.test`;
  const r = await page.request.post('/api/waitlist', { data: { role: 'market', email, zip: '64289', consent: true, page: '/' } });
  expect(r.ok()).toBe(true);

  await page.goto('/console/#/waitlist');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Warteliste', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Marktplatz', exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'Kunden', exact: true }).click();
  await expect(page.getByText(email)).toHaveCount(0);
  expect(errors).toEqual([]);
});
