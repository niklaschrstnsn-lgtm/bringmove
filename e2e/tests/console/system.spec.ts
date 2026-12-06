/* Konsole: Hintergrundaufgaben und Servicegebiete (unter Statistik), Menü-Zahlen aktualisieren sich selbst */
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

test('Inhaber: Hintergrundaufgaben ausführen, Servicegebiet pausieren und wieder aktivieren', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page);
  await nav(page, 'Statistik').click();
  await expect(page.getByRole('heading', { name: 'Hintergrundaufgaben' })).toBeVisible();
  await page.getByRole('button', { name: 'Jetzt ausführen' }).click();
  await expect(page.getByText('Alle Aufgaben ausgeführt')).toBeVisible();
  for (const label of ['Suchaufträge prüfen und benachrichtigen', 'Sammel-E-Mail für Nutzer ohne Push', 'Abgelaufene Anfragen schließen']) await expect(page.getByText(label)).toBeVisible();
  await expect(page.getByText('Fehler', { exact: true })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Servicegebiete' })).toBeVisible();
  await expect(page.getByText('Darmstadt und Umgebung')).toBeVisible();
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Pausieren' }).click();
  await expect(page.getByText('Gebiet pausiert')).toBeVisible();
  await expect(page.getByText('pausiert', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Aktivieren' }).click();
  await expect(page.getByText('Gebiet aktiviert')).toBeVisible();
  await expect(page.getByText('aktiv', { exact: true })).toBeVisible();

  await nav(page, 'Audit-Protokoll').click();
  await expect(page.getByText('Servicegebiet pausiert').first()).toBeVisible();
  expect(errors).toEqual([]);
});
