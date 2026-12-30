/* Laden einrichten (app/shop/start): Schritt für Schritt, aufhören und weitermachen, erst am Ende senden */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
/** Genau „Weiter“, nicht „Später weitermachen“ darunter */
const next = (page: Page) => btn(page, /^Weiter$/);
const day = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true }).filter({ visible: true }).last();
const shot = async (page: Page, name: string) => { if (process.env.EINR_SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.EINR_SHOTS}/${name}.png` }); } };
const WITHDRAWAL = 'Widerrufsrecht: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.';
const sql = (page: Page, q: string) => page.evaluate(x => (globalThis as any).__BM_DB.exec(x)[0]?.values ?? [], q);
const saved = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bringmove.laden.')).length);

async function start(page: Page, tag: string, autoBusiness = false) {
  await open(page, { autoBusiness });
  await register(page, 'shop', { first: 'Lena', last: 'Laden', email: email(tag), phone: '0151 77776666' });
  await verifyCustomer(page, '0151 77776666');
  await expect(text(page, 'Richte deinen Laden ein')).toBeVisible(); await shot(page, '0-start');
  await btn(page, 'Laden einrichten').click();
  await expect(text(page, 'Das solltest du bereithalten')).toBeVisible(); await shot(page, '1-willkommen');
  await btn(page, 'Los geht’s').click();
}
async function shopStep(page: Page, about = 'Frische Sträuße, jeden Tag selbst gebunden.') {
  await fill(page, 'Name des Ladens', 'Lenas Blumen'); await btn(page, /^Kategorie/).click(); await btn(page, 'Blumen & Pflanzen').click();
  await fill(page, 'Kurz beschrieben (freiwillig)', about); await shot(page, '2-laden'); await next(page).click();
}
async function contactStep(page: Page) {
  await fill(page, 'Straße und Hausnummer', 'Marktplatz 1'); await fill(page, 'PLZ', '64283');
  await expect(page.getByLabel('Ort', { exact: true }).filter({ visible: true }).last()).toHaveValue('Darmstadt'); // aus der Postleitzahl
  await fill(page, 'Telefon', '06151 112233'); await fill(page, 'E-Mail für Kundenanfragen', 'laden@e2e.test'); await shot(page, '3-adresse'); await next(page).click();
}
async function legalStep(page: Page) {
  await expect(page.getByLabel('Firma', { exact: true }).filter({ visible: true }).last()).toHaveValue('Lenas Blumen'); // Vorschlag aus Schritt 1
  await btn(page, /^Rechtsform/).click(); await btn(page, 'Einzelunternehmen').click();
  await fill(page, 'Vertretungsberechtigte Person', 'Lena Laden (Inhaberin)');
  await page.getByRole('checkbox', { name: /Kleinunternehmer/ }).filter({ visible: true }).click();
  await fill(page, 'Widerrufsbelehrung', WITHDRAWAL); await shot(page, '5-recht'); await next(page).click();
}

test('Laden einrichten: Fehler am Feld, aufhören und weitermachen, Zeiten für mehrere Tage, prüfen, senden', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, 'einr');
  await next(page).click();
  await expect(text(page, 'Bitte gib deinem Laden einen Namen.')).toBeVisible(); await expect(text(page, 'Bitte wähle eine Kategorie.')).toBeVisible(); await shot(page, '2-fehler');
  await shopStep(page); await contactStep(page);

  // Aufhören und nach dem Neuladen genau dort weitermachen, gesendet ist noch nichts
  await expect(text(page, 'Schritt 3 von 5')).toBeVisible();
  await btn(page, 'Später weitermachen').click(); await expect(btn(page, 'Weitermachen: Schritt 3 von 5')).toBeVisible(); await shot(page, '0-weiter');
  await page.waitForTimeout(500); await page.goto('/'); await btn(page, 'Weitermachen: Schritt 3 von 5').click();
  expect(await sql(page, 'SELECT * FROM business_sellers WHERE company_name = \'Lenas Blumen\'')).toEqual([]);

  // Eine Zeit für Montag bis Freitag, eine andere für Samstag
  await btn(page, 'Montag bis Freitag auswählen').click();
  await page.getByRole('checkbox', { name: 'Mit Mittagspause' }).filter({ visible: true }).click();
  await expect(text(page, 'Montag bis Freitag')).toBeVisible(); await expect(text(page, '09:00–13:00 und 14:00–18:00')).toBeVisible();
  await btn(page, 'Andere Zeiten für weitere Tage').click();
  await day(page, 'Samstag (2)').click(); await fill(page, 'Bis (2)', '8'); await next(page).click();
  await expect(text(page, 'Die Zeiten passen nicht zusammen.')).toBeVisible();
  await fill(page, 'Bis (2)', '14'); await expect(text(page, '09:00–14:00')).toBeVisible(); await shot(page, '4-zeiten'); await next(page).click();

  await next(page).click(); await expect(text(page, 'Bitte wähle die Rechtsform.')).toBeVisible();
  await btn(page, /^Rechtsform/).click(); await btn(page, 'GmbH').click(); await next(page).click(); await expect(text(page, 'Bitte das Registergericht angeben.')).toBeVisible();
  await legalStep(page);

  // Übersicht: ändern führt direkt zurück, ohne alle Schritte noch einmal
  await expect(text(page, 'Stimmt alles?')).toBeVisible(); await expect(text(page, 'Kleinunternehmer nach § 19 UStG')).toBeVisible(); await shot(page, '6-pruefen');
  await btn(page, 'Dein Laden ändern').click(); await fill(page, 'Name des Ladens', 'Lenas Blumenladen'); await btn(page, 'Übernehmen').click();
  await expect(text(page, 'Lenas Blumenladen')).toBeVisible();
  await page.getByRole('checkbox', { name: /Ich verkaufe gewerblich/ }).filter({ visible: true }).click(); await btn(page, 'Zur Prüfung senden').click();
  await expect(text(page, 'Alles abgeschickt')).toBeVisible(); await expect(text(page, /Unser Team prüft jetzt/)).toBeVisible(); await shot(page, '7-fertig');

  const [[name, category, street, hours, status]] = await sql(page, 'SELECT name, category, street, hours, status FROM shops WHERE name LIKE \'Lenas%\'');
  expect([name, category, street, status]).toEqual(['Lenas Blumenladen', 'flowers', 'Marktplatz 1', 'active']);
  expect(JSON.parse(hours)).toEqual({ ...Object.fromEntries(['mo', 'di', 'mi', 'do', 'fr'].map(d => [d, [['09:00', '13:00'], ['14:00', '18:00']]])), sa: [['09:00', '14:00']] });
  expect(await sql(page, 'SELECT company_name, status, small_business FROM business_sellers WHERE company_name = \'Lenas Blumen\'')).toEqual([['Lenas Blumen', 'pending', 1]]);
  expect(await saved(page)).toBe(0);
  await btn(page, 'Ersten Artikel anlegen').click(); await expect(btn(page, 'Artikel hinzufügen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Laden einrichten: lehnt der Server etwas ab, geht es zum richtigen Schritt und nichts wird doppelt geschickt', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, 'einrfehler');
  await shopStep(page, 'Ruf uns an: 0151 23456789'); await contactStep(page);
  await next(page).click(); // ohne Öffnungszeiten geht es auch
  await legalStep(page);
  await page.getByRole('checkbox', { name: /Ich verkaufe gewerblich/ }).filter({ visible: true }).click(); await btn(page, 'Zur Prüfung senden').click();
  await expect(text(page, /Bitte entferne aus der Beschreibung/)).toBeVisible(); await expect(text(page, 'Schritt 1 von 5')).toBeVisible();
  const [[sent]] = await sql(page, 'SELECT submitted_at FROM business_sellers WHERE company_name = \'Lenas Blumen\'');
  await fill(page, 'Kurz beschrieben (freiwillig)', 'Frische Sträuße.'); await btn(page, 'Übernehmen').click();
  await btn(page, 'Zur Prüfung senden').click(); await expect(text(page, 'Alles abgeschickt')).toBeVisible();
  expect(await sql(page, 'SELECT submitted_at FROM business_sellers WHERE company_name = \'Lenas Blumen\'')).toEqual([[sent]]);
  expect(errors).toEqual([]);
});

test('Laden einrichten: beim Abmelden verschwindet der Zwischenstand vom Gerät', async ({ page }) => {
  await start(page, 'einrweg'); await shopStep(page); await expect.poll(() => saved(page)).toBe(2);
  await btn(page, 'Später weitermachen').click();
  await page.getByRole('tab', { name: 'Mein Laden' }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click(); await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast Fragen?').last()).toBeVisible(); expect(await saved(page)).toBe(0);
});
