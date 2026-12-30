/* Helfer & Handwerker (backend/src/services.ts, docs/HELFER.md): Anfrage, Helfer-Profil, Angebot, Buchung, Chat, Abschluss, Bewertung.
 * HELFER_SHOTS=<Ordner> speichert Bilder. */
import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, withPhoto } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.HELFER_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.HELFER_SHOTS}/${name}.png` }); } };
const bar = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) }).filter({ visible: true }).last().click();

test('Kunde fragt Möbelaufbau an, Helfer nennt den Preis, Buchung, Abschluss und Bewertung', async ({ page }) => {
  test.setTimeout(90_000); page.setDefaultTimeout(12_000);
  const errors = watchErrors(page), kunde = email('kunde'), helfer = email('helfer');
  await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde }); await verifyCustomer(page);
  await btn(page, /^Helfer & Handwerker/).click(); await expect(text(page, 'Wobei brauchst du Hilfe?')).toBeVisible(); await shot(page, '1-kunde');
  await btn(page, 'Möbelaufbau anfragen').click();
  await expect(btn(page, 'Anfrage kostenlos senden')).toBeDisabled(); await expect(text(page, /Es fehlt noch: Titel, Beschreibung/)).toBeVisible();
  await fill(page, 'Was soll gemacht werden?', 'Lampe anschließen'); await fill(page, 'Beschreibung', 'Schrank mit drei Türen, 2 Meter breit, Anleitung ist da.');
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 12'); await fill(page, 'PLZ', '64283'); await expect(text(page, /im Servicegebiet/)).toBeVisible();
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(page.getByLabel('Foto 1', { exact: true })).toBeVisible();
  await btn(page, 'Übermorgen').click(); await btn(page, '10:00–12:00').click(); await shot(page, '2-anfrage');
  await btn(page, 'Anfrage kostenlos senden').click(); await expect(text(page, /Strom, Gas und Wasser vermitteln wir nicht/)).toBeVisible(); // Sperrliste
  await fill(page, 'Was soll gemacht werden?', 'Kleiderschrank aufbauen'); await btn(page, 'Anfrage kostenlos senden').click();
  await expect(text(page, /Helfer aus der Nähe sind informiert/)).toBeVisible();
  await back(page); await back(page); await expect(text(page, 'Entdecken')).toBeVisible(); await logout(page);

  await register(page, 'driver', { first: 'Hugo', last: 'Helfer', email: helfer }); await onboardDriver(page, 'registered');
  await bar(page, 'Start'); await btn(page, /^Helfer & Handwerker/).click(); await btn(page, 'Als Helfer eintragen').click();
  await page.getByRole('switch', { name: 'Möbelaufbau' }).click(); await expect(btn(page, 'Speichern')).toBeDisabled();
  await page.getByRole('checkbox', { name: /^Ich biete nur Arbeiten an/ }).click(); await shot(page, '3-profil'); await btn(page, 'Speichern').click();
  await page.getByRole('button', { name: /^Kleiderschrank aufbauen/ }).filter({ visible: true }).last().click();
  await expect(text(page, 'Kleiderschrank aufbauen')).toBeVisible(); await expect(page.getByText(/Rheinstraße/).filter({ visible: true })).toHaveCount(0); // Adresse erst nach der Buchung
  await fill(page, 'Festpreis für alles', '60'); await fill(page, 'Nachricht (freiwillig)', 'Werkzeug bringe ich mit.'); await btn(page, 'Angebot senden').click();
  await expect(text(page, /Dein Angebot: 60/)).toBeVisible(); await shot(page, '4-angebot');
  await back(page); await back(page); await logout(page);

  await login(page, kunde); await expect(text(page, '1 Angebot')).toBeVisible(); await shot(page, '5-startseite');
  await btn(page, /^1 Angebot|^Kleiderschrank/).click(); await shot(page, '6-angebote'); await btn(page, 'Hugo H. auswählen').click();
  const buy = btn(page, 'Zahlungspflichtig buchen'); await expect(buy).toBeDisabled(); await page.getByRole('checkbox').filter({ visible: true }).last().click(); await shot(page, '7-buchen'); await buy.click();
  await expect(text(page, 'Dein Helfer')).toBeVisible(); await expect(text(page, /direkt an den Helfer/)).toBeVisible(); await expect(page.getByRole('button', { name: 'Arbeit ist erledigt' }).filter({ visible: true })).toHaveCount(0); await shot(page, '8-gebucht');
  await btn(page, 'Nachricht schreiben').click(); await expect(text(page, /^Gebucht:/)).toBeVisible();

  // drei Tage später
  await page.clock.setSystemTime(Date.now() + 3 * 86400_000); await page.goto('/'); await expect(text(page, 'Gebucht')).toBeVisible(); await btn(page, /^Kleiderschrank|^Gebucht|^Ansehen/).click();
  await btn(page, 'Arbeit ist erledigt').click(); await btn(page, 'Ja, alles erledigt').click();
  await expect(text(page, 'Wie war die Arbeit?')).toBeVisible(); await page.getByRole('button', { name: '5 Sterne', exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Bewertung abgeben').click();
  await expect(text(page, 'Deine Bewertung')).toBeVisible(); await shot(page, '9-fertig');
  expect(errors).toEqual([]);
});
