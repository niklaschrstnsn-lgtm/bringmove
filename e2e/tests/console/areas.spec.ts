/* Konsole: Gebiete & Nachfrage – neue Stadt als Gebiet anlegen, freischalten, pausieren, löschen; Umkreis-Vorschau */
import { test, expect, type Page } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
async function login(page: Page) {
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name, exact: true });

test('Inhaber: Stadt freischalten und Nachfrage sehen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  // Nachfrage aus der App: jemand prüft eine Leipziger PLZ
  await page.request.get('/api/places/04109?source=app');
  await login(page);
  await nav(page, 'Gebiete & Nachfrage').click();
  await expect(page.getByRole('heading', { name: 'Wo warten Leute auf BringMove?' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Leipzig/ })).toBeVisible();

  await page.getByLabel('Ort', { exact: true }).fill('Leipzig');
  await page.getByRole('button', { name: 'Vorschau' }).click();
  await expect(page.getByText(/Leipzig: \d+ PLZ/)).toBeVisible();
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByText('Gebiet angelegt – noch pausiert')).toBeVisible();
  await page.getByRole('button', { name: 'Leipzig freischalten' }).click();
  await expect(page.getByText('Gebiet freigeschaltet')).toBeVisible();
  expect((await (await page.request.get('/api/places/04109')).json()).serviced).toBe(true);
  await expect(page.getByRole('heading', { name: 'In aktiven Gebieten' })).toBeVisible();
  await page.getByRole('button', { name: 'Leipzig pausieren' }).click();
  await expect(page.getByText('Gebiet pausiert')).toBeVisible();
  await page.getByRole('button', { name: 'Leipzig löschen' }).click();
  await expect(page.getByText('Gebiet gelöscht')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Leipzig freischalten' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Umkreis um PLZ' }).click();
  await page.getByLabel('PLZ (Mittelpunkt)').fill('80331');
  await page.getByLabel('Umkreis').selectOption('15');
  await page.getByRole('button', { name: 'Vorschau' }).click();
  await expect(page.getByText(/München \+ 15 km: \d+ PLZ/)).toBeVisible();
  expect(errors).toEqual([]);
});
