import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, back, tap } from './helpers';

// Startseiten nach dem Entwurf des Eigentümers (21.12.2026)
test('Kunde: Suchfeld der Startseite öffnet die Anfrage mit dem Gegenstand', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Stella', last: 'Start', email: email('start-kunde') });
  await verifyCustomer(page, '0151 44443334');
  await expect(page.getByText('Hallo Stella!').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Schnell. Sicher. Lokal.').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Was soll transportiert werden?').filter({ visible: true }).fill('Fahrrad blau');
  await btn(page, 'Anfrage starten').click();
  await expect(page.getByLabel('Bezeichnung', { exact: false }).filter({ visible: true }).first()).toHaveValue('Fahrrad blau');
  await expect(page.getByText('Fahrrad & Sport').filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zurück', exact: true }).filter({ visible: true }).last().click();
  // Widerrufsbelehrung im Profil (Demo: als Entwurf gekennzeichnet) und Texte im Anfragen-Sheet
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await tap(page, 'Widerrufsbelehrung');
  await expect(page.getByText(/Entwurf – noch nicht rechtlich geprüft/).filter({ visible: true })).toBeVisible();
  await back(page);
  await btn(page, /^Anfragen:/).click();
  await expect(page.getByText(/verifizierte Kuriere und Nachbarn aus deiner Nähe/).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kurier-Angebote durchstöbern' }).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kunde: Suchfeld – unbekannter Gegenstand, Text bleibt über die Handynummer-Bestätigung erhalten', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Rosa', last: 'Start', email: email('start-rosen') });
  await expect(page.getByText('Registrierung abschließen').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await page.getByLabel('Was soll transportiert werden?').filter({ visible: true }).fill('20 Rosen');
  await btn(page, 'Anfrage starten').click();
  await verifyCustomer(page, '0151 44443335');
  await expect(page.getByLabel('Bezeichnung', { exact: false }).filter({ visible: true }).first()).toHaveValue('20 Rosen');
  // Nichts Falsches vorausgewählt: Kategorie und Größe sind Pflicht
  await expect(page.getByText('Bitte wählen', { exact: true }).filter({ visible: true })).toHaveCount(2);
  await btn(page, 'Weiter').click();
  await expect(page.getByText('Bitte wähle eine Kategorie.').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Bitte wähle eine Größe.').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: /^Kategorie/ }).filter({ visible: true }).click();
  await tap(page, 'Sonstiges');
  await page.getByRole('button', { name: /^Größe/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /^(Klein|S\b)/ }).filter({ visible: true }).first().click();
  await btn(page, 'Weiter').click();
  await expect(page.getByText('Abholung', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kurier: Online-Schalter, Aufträge ansehen, Übersicht, Sicherheit', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Konrad', last: 'Kurier', email: email('start-kurier'), phone: '0151 11112244' });
  await onboardDriver(page, 'registered');
  await expect(page.getByText('Hallo Konrad!').filter({ visible: true }).first()).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Für Aufträge verfügbar' }).filter({ visible: true });
  await expect(sw).not.toBeChecked();
  await sw.click();
  await expect(page.getByText('Du bist für Aufträge verfügbar').filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('Ø Bewertung: –').filter({ visible: true })).toBeVisible();
  await btn(page, 'Sicher & zuverlässig').click();
  await expect(page.getByText('Sicherheit', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await btn(page, 'Aufträge ansehen').click();
  await expect(page.getByText(/Transportaufträge/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
