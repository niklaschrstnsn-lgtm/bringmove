/* Warteliste: sechs Gruppen getrennt gezählt und filterbar (Kunden, Fahrer, Unternehmen, Marktplatz, Monteure & Dienstleister, Geschäfte) */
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

test('Inhaber: Monteure & Dienstleister und Geschäfte als eigene Gruppen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const stamp = Date.now();
  const provider = `monteur-${stamp}@e2e.test`, shop = `laden-${stamp}@e2e.test`;
  expect((await page.request.post('/api/waitlist', { data: { role: 'provider', email: provider, firstName: 'Mo', zip: '64283', consent: true, page: '/partner/' } })).ok()).toBe(true);
  expect((await page.request.post('/api/waitlist', { data: { role: 'shop', email: shop, firstName: 'Sina', companyName: 'Blumen Sina', zip: '64289', consent: true, page: '/partner/' } })).ok()).toBe(true);
  // Geschäft ohne Namen wird abgelehnt
  expect((await page.request.post('/api/waitlist', { data: { role: 'shop', email: `x-${stamp}@e2e.test`, firstName: 'X', zip: '64289', consent: true } })).status()).toBe(400);

  await page.goto('/console/#/waitlist');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Warteliste', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Monteure & Dienstleister', exact: true }).click();
  await expect(page.getByText(provider)).toBeVisible();
  await expect(page.getByText(shop)).toHaveCount(0);
  await page.getByRole('button', { name: 'Geschäfte', exact: true }).click();
  await expect(page.getByText(shop)).toBeVisible();
  await expect(page.getByText(provider)).toHaveCount(0);
  expect(errors).toEqual([]);
});
