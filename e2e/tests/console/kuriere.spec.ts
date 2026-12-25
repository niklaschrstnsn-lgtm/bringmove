/* Konsole: Liste aller Kuriere mit Online-Stand, aus dem Menü und über „Kuriere online“ im Cockpit */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Kuriere: Liste, nur online, Suche und Sprung ins Konto', async ({ page, request }) => {
  const tag = String(Date.now()).slice(-6), name = `Kurier${[...tag].map(d => "abcdefghij"[+d]).join("")}`, mail = `kurier${tag}@e2e.test`;
  const reg = await request.post('/api/auth/register', { data: { role: 'driver', firstName: 'Kai', lastName: name, email: mail, password: 'Sicher!Passwort1', acceptTerms: true, phone: `0151 7${tag}` } });
  expect(reg.ok(), await reg.text()).toBeTruthy();

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Kuriere', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kuriere' })).toBeVisible();
  await page.getByLabel('Kuriere suchen').fill(mail); await page.getByLabel('Kuriere suchen').press('Enter');
  const row = page.getByRole('row', { name: new RegExp(`Kai ${name}`) });
  await expect(row.getByText('offline', { exact: true })).toBeVisible();
  await expect(row.getByText('Einzelkurier')).toBeVisible();

  await page.getByRole('button', { name: 'Nur online' }).click();
  await expect(page.getByText('Gerade ist kein Kurier online.')).toBeVisible();
  await page.getByRole('button', { name: 'Alle' }).click();
  await row.click();
  await expect(page.getByRole('link', { name: '← Alle Nutzer' })).toBeVisible();

  // Cockpit: „Kuriere online“ öffnet die Liste gleich gefiltert
  await page.goto('/console/#/cockpit');
  await page.getByRole('link', { name: /Kuriere online/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Kuriere' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nur online' })).toHaveAttribute('aria-pressed', 'true');
});
