/* Anzeigemodus „Klar & groß“ (lib/view.ts, docs/KLAR_UND_GROSS.md): Schalter im Profil, einfache Startseite,
 * große Knöpfe und Schrift, Hilfe unten, Kunden-Buchung bis zum Übergabe-PIN in großen Ziffern – auf 360 px Breite. */
import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, tap, createRequest, withPhoto, consentWithdrawal } from './helpers';

test.use({ viewport: { width: 360, height: 780 } });

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
const height = async (page: Page, name: string) => (await page.getByRole('button', { name, exact: true }).filter({ visible: true }).last().boundingBox())!.height;
const fontSize = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first().evaluate(e => parseFloat(getComputedStyle(e).fontSize));

async function readCode(page: Page, near: string | RegExp, digits: number) {
  await expect(page.getByText(near).filter({ visible: true }).first()).toBeVisible();
  const text = await page.locator('body').innerText();
  const from = typeof near === 'string' ? text.indexOf(near) : text.search(near);
  const m = text.slice(from).match(new RegExp(`(?:\\d\\s*){${digits}}`));
  expect(m, 'Code gefunden').toBeTruthy();
  return m![0].replace(/\s/g, '');
}
async function handover(page: Page, code: string, button: string) {
  await page.getByLabel(`${code.length}-stelliger Code`).last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await btn(page, button).click();
}

test('Klar & groß: einschalten im Profil, einfache Startseite, Buchung bis zum PIN in großen Ziffern', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Klar', email: kunde });
  await verifyCustomer(page);

  // Normalmodus: dezenter Link auf der Startseite, Schalter im Profil unter Einstellungen
  await expect(page.getByRole('button', { name: 'Ansicht: Klar & groß einschalten' }).filter({ visible: true })).toBeVisible();
  await tap(page, 'Profil');
  const toggle = page.getByRole('switch', { name: 'Ansicht: Klar & groß' }).filter({ visible: true });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();

  // Einfache Startseite: drei große Knöpfe, große Schrift, Tab-Leiste unverändert
  await tap(page, 'Start');
  await expect(page.getByText('Was möchtest du tun?').filter({ visible: true })).toBeVisible();
  for (const b of ['Transport anfragen', 'Meine Aufträge', 'Hilfe']) expect(await height(page, b)).toBeGreaterThanOrEqual(64);
  expect(await fontSize(page, 'Was möchtest du tun?')).toBeGreaterThanOrEqual(18);
  expect(await page.getByRole('tab', { name: 'Aufträge' }).last().locator('text=Aufträge').evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBeLessThan(14);
  await expect(page.getByText('Schnell. Sicher. Lokal.').filter({ visible: true })).toHaveCount(0); // keine Werbekarte
  await noSideScroll(page);

  await createRequest(page, 'Kommode');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Läuft gerade: Kommode').filter({ visible: true })).toBeVisible();
  await logout(page);

  // Kurier: Modus gilt nur für Kunden – normale Ansicht (Zurück ohne Text)
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 33334444' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await page.getByText('Kommode', { exact: true }).last().click();
  await btn(page, /^Auftrag annehmen \(/).click();
  await expect(page.getByText('Angebot abgegeben').first()).toBeVisible();
  await expect(page.getByText('Zurück', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await back(page);
  await logout(page);

  // Kunde bucht über die Aufgabe auf der einfachen Startseite
  await login(page, kunde);
  await expect(page.getByText('Was möchtest du tun?').filter({ visible: true })).toBeVisible();
  await btn(page, 'Angebote vergleichen').click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  expect(await height(page, 'Zahlungspflichtig buchen')).toBeGreaterThanOrEqual(64);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Läuft gerade: Kommode').filter({ visible: true })).toBeVisible();

  // Auftrag: Abholcode groß mit klarem Satz, Hilfe unten fest, Zurück mit Text
  await page.getByRole('button', { name: 'Meine Aufträge', exact: true }).filter({ visible: true }).last().click();
  await page.getByText('Kommode', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Diese Zahl dem Verkäufer schicken. Er sagt sie dem Kurier.').filter({ visible: true })).toBeVisible();
  const pickupCode = await readCode(page, 'Abholcode für den Verkäufer', 6);
  await expect(btn(page, 'Hilfe & Support')).toBeVisible();
  await expect(page.getByText('Zurück', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await noSideScroll(page);
  await back(page);
  await logout(page);

  // Kurier: Abholung und Ankunft am Lieferort
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Ich bin am Abholort').click();
  await handover(page, pickupCode, 'Abholung bestätigen');
  await expect(page.getByText(/Abholung bestätigt/).filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Ich bin am Lieferort').click();
  await expect(page.getByText('Übergabe-PIN des Kunden eingeben')).toBeVisible();
  await back(page);
  await logout(page);

  // Kunde: PIN in großen, einzelnen Ziffern mit klarem Satz
  await login(page, kunde);
  await btn(page, 'Code anzeigen').click();
  await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click();
  await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
  await btn(page, 'Code anzeigen').click();
  await expect(page.getByText('Diese Zahl dem Kurier sagen. Erst, wenn alles in Ordnung ist.').filter({ visible: true })).toBeVisible();
  const pin = await readCode(page, /diesen Code:/, 4);
  const digit = page.getByLabel(new RegExp(`^Code ${[...pin].join(' ')}$`)).filter({ visible: true }).first().getByText(pin[0], { exact: true }).first();
  expect(await digit.evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(40);
  await noSideScroll(page);
  await back(page);
  await logout(page);

  // Kurier bestätigt mit dem PIN
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Übergabe bestätigen').click();
  await handover(page, pin, 'Übergabe bestätigen');
  await expect(page.getByText('Lieferfahrt abgeschlossen!').filter({ visible: true })).toBeVisible();
  await btn(page, 'Nächsten Auftrag finden').click();
  await logout(page);

  // Zurück zur normalen Ansicht über die einfache Startseite
  await login(page, kunde);
  await btn(page, 'Zur normalen Ansicht').click();
  await expect(page.getByText('Was möchtest du transportieren lassen?').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
