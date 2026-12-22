/* Konsole: „Passwort vergessen?“ → Link aus der E-Mail → neues Passwort → Anmeldung; Hinweis-Mail nach dem Login */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const NEW_PW = 'Vergessen!Neu789';

test('Passwort über den E-Mail-Link neu festlegen, danach Hinweis-Mail beim Login', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const email = `vergessen${Date.now()}@e2e.test`, start = 'Start!Passwort123';
  const owner = (await (await page.request.post('/api/staff/login', { data: OWNER })).json()).token;
  const auth = { authorization: `Bearer ${owner}` };
  expect((await page.request.post('/api/staff/team', { data: { email, password: start, firstName: 'Vera', lastName: 'Gessen', role: 'support' }, headers: auth })).ok()).toBe(true);
  // Postausgang (Entwicklungsmodus speichert den Text mit Link)
  const outbox = async (template: string) => ((await (await page.request.get('/api/admin/emails', { headers: auth })).json()) as any[])
    .filter(m => m.to_email === email && m.template === template);

  await page.goto('/console/');
  await page.getByRole('link', { name: 'Passwort vergessen?' }).click();
  await expect(page.getByRole('heading', { name: 'Passwort vergessen?' })).toBeVisible();
  await page.getByLabel('E-Mail').fill(email);
  await page.getByRole('button', { name: 'Link schicken' }).click();
  await expect(page.getByText('Wenn es zu dieser Adresse einen Konsolen-Zugang gibt')).toBeVisible();

  await expect.poll(async () => (await outbox('staffPasswordReset')).length).toBe(1);
  const link = /https?:\/\/\S*\/console\/#\/neues-passwort\?token=[^\s)\]>"]+/.exec((await outbox('staffPasswordReset'))[0].body_text)![0];
  await page.goto('/console/' + link.slice(link.indexOf('#')));
  await expect(page.getByRole('heading', { name: 'Neues Passwort festlegen' })).toBeVisible();
  await page.getByLabel('Neues Passwort', { exact: true }).fill(NEW_PW);
  await page.getByLabel('Neues Passwort wiederholen').fill('anders!123456');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByText('stimmen nicht überein')).toBeVisible();
  await page.getByLabel('Neues Passwort wiederholen').fill(NEW_PW);
  await page.getByRole('button', { name: 'Passwort speichern' }).click();

  // zurück auf der Anmeldeseite, Token nicht mehr in der Adresszeile
  await expect(page.getByText('Passwort geändert. Melde dich jetzt mit dem neuen Passwort an.')).toBeVisible();
  expect(page.url()).not.toContain('token=');
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(NEW_PW);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('link', { name: 'Mein Zugang' })).toBeVisible();
  await expect.poll(async () => (await outbox('staffLoginNotice')).length).toBe(1);
  await page.getByRole('link', { name: 'Mein Zugang' }).click();
  await expect(page.getByRole('heading', { name: /Anmelde-Hinweise/ })).toBeVisible();

  // derselbe Link funktioniert kein zweites Mal
  await page.goto('/console/' + link.slice(link.indexOf('#')));
  await page.getByLabel('Neues Passwort', { exact: true }).fill(NEW_PW + 'x');
  await page.getByLabel('Neues Passwort wiederholen').fill(NEW_PW + 'x');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(page.getByText('Dieser Link wurde bereits verwendet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Neuen Link anfordern' })).toBeVisible();
  expect(errors).toEqual([]);
});
