/* Konsole: eigenes Passwort ändern (Seitenleiste → „Passwort ändern“) */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const NEW_PW = 'Neu!Passwort4567';

test('Mitarbeiter ändert sein Passwort und meldet sich neu an', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const email = `pw${Date.now()}@e2e.test`, start = 'Start!Passwort123';
  const { token } = await (await page.request.post('/api/staff/login', { data: OWNER })).json();
  expect((await page.request.post('/api/staff/team', { data: { email, password: start, firstName: 'Pia', lastName: 'Wechsel', role: 'support' }, headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);

  const signIn = async (pw: string) => {
    await page.getByLabel('E-Mail').fill(email);
    await page.getByLabel('Passwort', { exact: true }).fill(pw);
    await page.getByRole('button', { name: 'Anmelden' }).click();
  };
  await page.goto('/console/');
  await signIn(start);
  await page.getByRole('link', { name: 'Passwort ändern' }).click();
  await expect(page.getByRole('heading', { name: 'Passwort ändern', level: 1 })).toBeVisible();
  await page.getByLabel('Aktuelles Passwort').fill(start);
  await page.getByLabel(/^Neues Passwort \(/).fill(NEW_PW);
  await page.getByLabel('Neues Passwort wiederholen').fill('anders!123456');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByText('stimmen nicht überein')).toBeVisible();
  await page.getByLabel('Neues Passwort wiederholen').fill(NEW_PW);
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByText('Passwort geändert')).toBeVisible();

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await signIn(start);
  await expect(page.getByText('E-Mail oder Passwort ist falsch')).toBeVisible();
  await signIn(NEW_PW);
  await expect(page.getByRole('link', { name: 'Passwort ändern' })).toBeVisible();
  expect(errors).toEqual([]);
});
