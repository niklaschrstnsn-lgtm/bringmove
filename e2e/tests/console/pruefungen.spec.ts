/* Prüfungen: Offenes steht oben und trägt eine Zahl (Meldung des Eigentümers 26.12.2026: „Da steht eine Mitteilung, aber es gibt nichts“).
 * Die Antwort des Servers ist hier fest vorgegeben, weil andere Tests gleichzeitig Konten anlegen. PRUEF_BILDER=<Ordner> speichert ein Bild. */
import { test, expect } from '@playwright/test';

test('Handy: die offene Identitätsprüfung steht vor den leeren Kästen', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const list = { private: { requests: [], limits: [] }, selfies: [], drivers: [], identities: [{ id: 'u_test', role: 'customer', name: 'Mona Muster', email: 'mona@e2e.test', since: 1 }] };
  await page.route('**/api/staff/verifications', r => r.fulfill({ json: list }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/console/#/verify');
  await page.getByLabel('E-Mail').fill('inhaber@e2e.test'); await page.getByLabel('Passwort').fill('E2e!Passwort123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Prüfungen', level: 1 })).toBeVisible();
  const heads = page.locator('main').getByRole('heading', { level: 2 });
  await expect(heads).toHaveText(['Identitätsprüfung1', 'Selfie in Prüfung', 'Private Kuriere', 'Kurierprüfung']);
  await expect(page.getByText('Mona Muster')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Bestätigen' })).toBeInViewport();
  if (process.env.PRUEF_BILDER) await page.screenshot({ path: `${process.env.PRUEF_BILDER}/pruefungen.png` });
  list.identities = [];
  await page.reload();
  await expect(heads).toHaveText(['Selfie in Prüfung', 'Private Kuriere', 'Kurierprüfung', 'Identitätsprüfung']);
  expect(errors).toEqual([]);
});
