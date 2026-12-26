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
  await expect(page.getByRole('heading', { name: /^Hallo/, level: 1 })).toBeVisible();
  for (const h of ['Heute', 'Wartet auf dich', 'Servicegebiete', 'Schnellaktionen', 'Aktivität', 'Aktuelle Aufträge', 'Community', 'Ein und aus', 'Was gerade passiert']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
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
  await expect(page2.getByRole('heading', { name: /^Hallo/, level: 1 })).toBeVisible();
  await page2.locator('main').getByRole('link', { name: /^Prüfungen/ }).click();
  await expect(page2.getByRole('heading', { name: 'Prüfungen', level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Computer: Suche, offene Punkte, Verlauf und Schalter direkt im Cockpit', async ({ page, request }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const kunde = await (await request.post('/api/auth/register', { data: { role: 'customer', email: `suche-${Date.now()}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Siglinde', lastName: 'Suchbar', phone: '0151 70000888' } })).json();
  expect((await request.post('/api/cases', { headers: { authorization: 'Bearer ' + kunde.token }, data: { type: 'Frage zur Buchung', description: 'Cockpittest: Wo steht mein Auftrag?' } })).ok()).toBeTruthy();
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password); await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: /^Hallo/, level: 1 })).toBeVisible();

  // Suche: Seiten sofort, Personen vom Server
  const suche = page.getByLabel('Suche in der Konsole'), treffer = page.getByRole('region', { name: 'Suchergebnisse' });
  await suche.fill('gebiet'); await expect(treffer.getByRole('link', { name: /Gebiete & Nachfrage/ })).toBeVisible();
  await suche.fill('Siglinde'); await treffer.getByRole('link', { name: /Siglinde Suchbar/ }).first().click();
  await expect(page.getByRole('heading', { name: /Siglinde Suchbar/, level: 1 })).toBeVisible();

  // Glocke: offene Punkte mit Zahl
  await page.getByRole('button', { name: 'Offene Punkte' }).click();
  await page.getByRole('region', { name: 'Offene Punkte' }).getByRole('link', { name: /Offene Tickets/ }).click();
  await expect(page.getByRole('heading', { name: 'Tickets', level: 1 })).toBeVisible();

  // Verlauf: Zeitraum wechseln, Tabelle als Alternative
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Cockpit' }).click();
  await page.getByLabel('Zeitraum').selectOption('7');
  await expect(page.getByRole('img', { name: /letzte 7 Tage/ })).toBeVisible();
  await page.getByText('Als Tabelle anzeigen').click();
  await expect(page.locator('.s-chart tbody tr')).toHaveCount(7);

  // Schalter mit Rückfrage; abbrechen ändert nichts
  let asked = ''; page.once('dialog', d => { asked = d.message(); return d.dismiss(); });
  await page.getByRole('button', { name: 'Community ausschalten' }).click();
  expect(asked).toContain('nichts gelöscht');
  expect((await (await request.get('/api/meta')).json()).groups).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
