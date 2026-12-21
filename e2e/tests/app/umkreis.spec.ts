/* Ganz Deutschland: Fahrer stellt Standort per PLZ und Umkreis mit Karte ein; Marktplatz-Umkreis mit Karte */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, fill, tap, back, marketPreview } from './helpers';

// Marktplatz ist vorerst aus – für diese Klicktests in der Demo eingeschaltet
test.beforeEach(async ({ page }) => { await marketPreview(page); });

const tab = (page: Page, name: string) => page.getByRole('tab', { name }).filter({ visible: true }).last().click();
const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();

test('Fahrer: Einsatzgebiet per PLZ (auch außerhalb Darmstadt) und Umkreis-Karte', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Udo', last: 'Umkreis', email: email('umkreis'), phone: '0151 31313131' });
  await onboardDriver(page);
  await tab(page, 'Profil');
  await tap(page, 'Kein fester Standort');
  await fill(page, 'Mein Standort (PLZ)', '10115');
  await see(page, 'Berlin (Berlin) – BringMove startet hier bald');
  await btn(page, '50 km').click();
  await see(page, /50 km um Berlin · \d+ Orte im Umkreis/);
  await expect(page.getByLabel(/Karte: 50 Kilometer Umkreis um Berlin/).filter({ visible: true }).last()).toBeVisible();
  await see(page, /noch nicht gestartet/);
  await fill(page, 'Mein Standort (PLZ)', '64289');
  await see(page, 'Darmstadt-Kranichstein – im Servicegebiet');
  await btn(page, '10 km').click();
  await see(page, /10 km um Darmstadt-Kranichstein/);
  await btn(page, 'Speichern').click();
  await see(page, 'Einsatzgebiet gespeichert');
  await see(page, 'Darmstadt-Kranichstein');
  await see(page, 'Umkreis 10 km');
  await tap(page, 'Darmstadt-Kranichstein');
  await fill(page, 'Mein Standort (PLZ)', '99999');
  await see(page, 'Diese PLZ gibt es nicht.');
  await expect(btn(page, 'Speichern')).toBeDisabled();
  await back(page);
  expect(errors).toEqual([]);
});

test('Marktplatz: Umkreis um eine PLZ mit Karte', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // Marktplatz gibt es nach der Anmeldung (Gäste-Start ohne Umschauen, 21.12.2026)
  await register(page, 'customer', { first: 'Uma', last: 'Umkreis', email: email('umkreis-markt') });
  await verifyCustomer(page, '0151 77778899');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  // Eigene Seite „Standort & Umkreis“: Ort per Name suchen, Umkreis wählen, Kreis wächst mit
  await btn(page, 'Ort und Umkreis').click();
  await see(page, 'Standort & Umkreis');
  await page.getByLabel('PLZ oder Ort').filter({ visible: true }).last().fill('Darmst');
  await page.getByRole('button', { name: /^Darmstadt, Hessen/ }).filter({ visible: true }).first().click();
  await btn(page, '25 km').click();
  await see(page, /25 km um Darmstadt.* · \d+ Orte im Umkreis/);
  await btn(page, 'Anwenden').click();
  await expect(btn(page, 'Ort und Umkreis')).toContainText('25 km');
  await page.getByRole('button', { name: 'Filter', exact: true }).filter({ visible: true }).first().click();
  await expect(btn(page, 'Nähe')).toBeVisible();
  expect(errors).toEqual([]);
});
