/* Werbevideo: Anfrage → Angebote → Buchung als Standbilder. Fotos (Sessel, Fahrer) stammen aus den KI-Clips (clips/ref, nicht im Repo). */
import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { open, register, verifyCustomer, login, logout, email, btn, fill, tap, back, withPhoto, PHOTO } from '../tests/app/helpers';

const CLIPS = fileURLToPath(new URL('../../marketing/werbevideo/clips/', import.meta.url));
const OUT = CLIPS + 'app/';
const SESSEL = CLIPS + 'ref/sessel.jpg', TAREK = CLIPS + 'ref/tarek.jpg';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string) => { await page.waitForTimeout(900); await page.screenshot({ path: OUT + name + '.png' }); };
const pick = async (page: Page, file: string, click: () => Promise<unknown>) => { const c = page.waitForEvent('filechooser'); await click(); await (await c).setFiles(file); };

async function onboard(page: Page, selfie: string, car: string, plate: string) {
  await expect(page.getByText(/Schritt \d von \d/).filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Geburtsdatum (TT.MM.JJJJ)', '01.01.1992');
  await btn(page, /^Weiter/).click();
  for (const doc of ['Ausweis', 'Führerschein']) {
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Vorderseite fotografieren` }).click());
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Rückseite fotografieren` }).click());
    await btn(page, /^Weiter/).click();
  }
  await pick(page, selfie, () => btn(page, 'Selfie aufnehmen').click());
  await btn(page, /^Weiter/).click();
  await page.getByRole('button', { name: /Marke/ }).first().click();
  await page.getByText('Anderes Fahrzeug', { exact: true }).last().click();
  await fill(page, 'Marke und Modell', car);
  await fill(page, 'Kennzeichen', plate);
  await btn(page, 'Zur Prüfung einreichen').click();
}

test('Werbevideo-Bildschirme', async ({ page }) => {
  const kunde = email('lena'), f1 = email('tarek'), f2 = email('jonas');
  await open(page);
  await register(page, 'customer', { first: 'Lena', last: 'Becker', email: kunde });
  await verifyCustomer(page);
  await expect(page.getByText('Jetzt Lieferung anfragen').first()).toBeVisible();
  await shot(page, '01-start');

  await page.getByText('Jetzt Lieferung anfragen', { exact: true }).first().click();
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Bezeichnung', 'Samtsessel');
  await pick(page, SESSEL, () => page.getByText(/Fotos\s*hinzufügen/).filter({ visible: true }).last().click());
  await shot(page, '02-anfrage');
  await btn(page, /Weiter/).click();
  await fill(page, 'Straße und Hausnummer', 'Heinrichstraße 20');
  await fill(page, 'PLZ', '64283');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await btn(page, /Weiter/).click();
  await fill(page, 'Straße und Hausnummer', 'Liebfrauenstraße 8');
  await fill(page, 'PLZ', '64289');
  await tap(page, 'Morgen');
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 4 von 4').filter({ visible: true })).toBeVisible();
  await shot(page, '03-uebersicht');
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Samtsessel').first()).toBeVisible();
  await shot(page, '04-veroeffentlicht');
  await logout(page);

  for (const [mail, first, last, selfie, car, plate, more] of [[f1, 'Tarek', 'Sahin', TAREK, 'Mercedes Sprinter', 'DA-TS 330', 0], [f2, 'Jonas', 'Weber', PHOTO, 'VW Crafter', 'DA-JW 77', 6]] as const) {
    await register(page, 'driver', { first, last, email: mail, phone: first === 'Tarek' ? '0151 33334444' : '0151 55556666' });
    await onboard(page, selfie, car, plate);
    await btn(page, 'Online gehen').click();
    await page.getByText('Samtsessel', { exact: true }).last().click();
    await expect(page.getByText('Dein Angebot')).toBeVisible();
    for (let i = 0; i < more; i++) await page.getByRole('button', { name: 'Mehr', exact: true }).click();
    if (first === 'Tarek') await shot(page, '05-fahrer-angebot');
    await btn(page, 'Angebot abgeben').click();
    await page.waitForTimeout(800);
    await back(page);
    await logout(page);
  }

  await login(page, kunde);
  await expect(page.getByText('Angebote vergleichen').first()).toBeVisible();
  await shot(page, '06-start-angebote');
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText(/Tarek/).first()).toBeVisible();
  await shot(page, '07-angebote');
  await page.getByRole('button', { name: 'Angebot annehmen' }).filter({ visible: true }).first().click();
  await expect(page.getByText('Angebot annehmen?')).toBeVisible();
  await shot(page, '08-annehmen');
  await btn(page, 'Angebot annehmen').click();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();
  await shot(page, '09-bestaetigt');
  await page.getByText('Samtsessel', { exact: true }).last().click();
  await shot(page, '10-auftrag');
});
