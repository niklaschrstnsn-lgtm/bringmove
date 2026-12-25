/* Klicktests der Support-Konsole gegen das echte Backend (frische Datenbank, siehe scripts/console-server.mjs) */
import { test, expect, type Page } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const SUPPORT = { email: 'support@e2e.test', password: 'Support!Pass123' };

async function login(page: Page, who: { email: string; password: string }) {
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(who.email);
  await page.getByLabel('Passwort').fill(who.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  // am Computer steht das Menü links, auf dem Handy die Leiste unten (das Menü öffnet dort „Mehr“)
  await expect(page.getByRole('navigation', { name: (page.viewportSize()?.width ?? 1360) > 820 ? 'Hauptnavigation' : 'Schnellleiste' })).toBeVisible();
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name, exact: true });

test.describe.configure({ mode: 'serial' });

test('Inhaber: Übersicht, Selfie-Warteschlange, Textbausteine, Team', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page, OWNER);
  await expect(page.getByText('Selfies in Prüfung')).toBeVisible();

  await nav(page, 'Prüfungen').click();
  await expect(page.getByRole('heading', { name: 'Selfie in Prüfung' })).toBeVisible();
  await expect(page.getByText('Keine Selfies in Prüfung.')).toBeVisible();

  await nav(page, 'Textbausteine').click();
  await expect(page.getByRole('heading', { name: 'Neuer Textbaustein' })).toBeVisible();
  await page.getByLabel('Titel').fill('E2E Gruß');
  await page.getByLabel('Kategorie').selectOption('Abschluss');
  await page.getByLabel('Text').fill('Hallo {vorname}, danke für deine Geduld!');
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByText('E2E Gruß')).toBeVisible();
  await page.locator('.card', { hasText: 'E2E Gruß' }).getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Titel').fill('E2E Gruß 2');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('E2E Gruß 2')).toBeVisible();

  await nav(page, 'Team').click();
  await page.getByLabel('Vorname').fill('Sam');
  await page.getByLabel('Nachname').fill('Support');
  await page.getByLabel('E-Mail').fill(SUPPORT.email);
  await page.getByLabel(/Startpasswort/).fill(SUPPORT.password);
  await page.getByLabel('Rolle', { exact: true }).selectOption('support');
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByRole('cell', { name: SUPPORT.email })).toBeVisible();

  await nav(page, 'Audit-Protokoll').click();
  await expect(page.getByText('Textbaustein angelegt')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Support: sieht Textbausteine, aber keine Admin-Bereiche', async ({ page }) => {
  await login(page, SUPPORT);
  await expect(nav(page, 'Textbausteine')).toBeVisible();
  for (const hidden of ['Zahlungen', 'Auszahlungen', 'Audit-Protokoll']) await expect(nav(page, hidden)).toHaveCount(0);
  await nav(page, 'Textbausteine').click();
  await expect(page.getByText('E2E Gruß 2')).toBeVisible();
  await expect(page.getByText(/Ändern dürfen nur Administration und Inhaber/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
});

test('Handy-Breite: kein seitliches Scrollen, Menü klappt auf', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, OWNER);
  for (const p of ['Prüfungen', 'Textbausteine', 'Schalter', 'Team', 'Audit-Protokoll']) {
    await page.getByRole('button', { name: 'Menü öffnen' }).click();
    await nav(page, p).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `seitliches Scrollen auf ${p}`).toBeLessThanOrEqual(1);
  }
});

test('Handy: Leiste unten, Zurück oben, Listen statt abgeschnittener Tabellen', async ({ page, request }) => {
  const kunde = await (await request.post('/api/auth/register', { data: { role: 'customer', email: `handy-${Date.now()}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Hanna', lastName: 'Handy', phone: '0151 70000999' } })).json();
  expect((await request.post('/api/cases', { headers: { authorization: 'Bearer ' + kunde.token }, data: { type: 'Frage zur Buchung', description: 'Handytest: Wie ändere ich mein Zeitfenster?' } })).ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, OWNER);
  const leiste = page.getByRole('navigation', { name: 'Schnellleiste' }), haupt = page.getByRole('navigation', { name: 'Hauptnavigation' }), mehr = page.getByRole('button', { name: 'Menü öffnen' });
  for (const n of ['Cockpit', 'Aufträge', 'Prüfungen', 'Chat']) await expect(leiste.getByRole('link', { name: n })).toBeVisible();
  await expect(haupt).toBeHidden(); // geschlossen ist es auch für Vorleseprogramme weg
  await leiste.getByRole('link', { name: 'Aufträge' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aufträge' })).toBeVisible();
  await expect(leiste.getByRole('link', { name: 'Aufträge' })).toHaveAttribute('aria-current', 'page');

  await mehr.click();
  await expect(haupt).toBeVisible();
  await expect(haupt.getByRole('button', { name: 'Abmelden' })).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(haupt).toBeHidden();
  await mehr.click();
  await haupt.getByRole('link', { name: /^Tickets/ }).click(); // mit Zahl: „Tickets 1“
  await expect(haupt).toBeHidden();

  const fall = page.getByRole('row').filter({ hasText: 'Handytest: Wie ändere ich mein Zeitfenster?' });
  await expect(fall).toBeVisible();
  const box = (await fall.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(fall.getByText('Hanna Handy')).toBeInViewport();
  await fall.click();
  await expect(page.getByRole('heading', { level: 1, name: /Frage zur Buchung/ })).toBeVisible();
  // Tippflächen: kein Knopf unter 40 px (Umschalter 40, sonst 44)
  const klein = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button, .tab-bar a, .tab-bar button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).map(e => e.textContent));
  expect(klein).toEqual([]);
  await page.getByRole('link', { name: 'Zurück: Tickets' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tickets' })).toBeVisible();
});
