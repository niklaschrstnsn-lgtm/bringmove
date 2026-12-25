/* Direkt bezahlen (backend/src/directpay.ts, docs/DIREKT_BEZAHLEN.md): Kunde zahlt den Kurier selbst, keine Gebühren.
 * Die Abo-Bestellung per Überweisung prüft laeden.spec.ts. DIREKT_SHOTS=<Ordner> speichert Bilder. */
import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, createRequest, withPhoto, consentWithdrawal, publish, goOnline } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.DIREKT_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.DIREKT_SHOTS}/${name}.png` }); } };
async function readCode(page: Page, near: string | RegExp, digits = 6) {
  await expect(text(page, near)).toBeVisible();
  const all = await page.locator('body').innerText(), from = typeof near === 'string' ? all.indexOf(near) : all.search(near);
  return all.slice(from).match(new RegExp(`(?:\\d\\s*){${digits}}`))![0].replace(/\s/g, '');
}
async function handover(page: Page, code: string, button: string) {
  await page.getByLabel(`${code.length}-stelliger Code`).last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await btn(page, button).click();
}

test('Direkt bezahlen: Kunde sieht nur den Lieferpreis, Kurier bestätigt das Geld, keine Provision', async ({ page }) => {
  const errors = watchErrors(page), kunde = email('kunde'), fahrer = email('fahrer');
  await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Kommode', {});
  await expect(text(page, /Du zahlst erst bei der Übergabe, direkt an den Kurier/)).toBeVisible();
  await publish(page); await logout(page);

  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 11112222' });
  await onboardDriver(page);
  // Kurier stellt ein, womit Kunden bezahlen können
  await page.getByText('Profil', { exact: true }).last().click();
  await btn(page, 'Meine Einnahmen').click();
  await expect(page.getByRole('checkbox', { name: 'Bar' }).filter({ visible: true })).toBeChecked();
  await page.getByRole('checkbox', { name: 'PayPal' }).filter({ visible: true }).click();
  await btn(page, 'Speichern').click();
  await expect(btn(page, 'Speichern')).toHaveCount(0);
  await expect(page.getByText(/Auszahlung|Guthaben|Provision/).filter({ visible: true })).toHaveCount(0);
  await shot(page, '3-kurier-einnahmen');
  await back(page); await page.getByText('Start', { exact: true }).last().click();
  await goOnline(page);
  await page.getByText('Kommode', { exact: true }).last().click();
  await expect(text(page, /BringMove zieht nichts ab/)).toBeVisible();
  await expect(page.getByText(/Provision|Servicegebühr/).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Angebot abgeben').click();
  await expect(text(page, /Dein Angebot/)).toBeVisible();
  await back(page); await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(text(page, 'Bezahlung: Bar oder PayPal')).toBeVisible();
  await btn(page, 'Angebot wählen').click();
  await expect(text(page, /bei der Übergabe\. Möglich: Bar oder PayPal\./)).toBeVisible();
  await expect(page.getByText(/Servicegebühr|Testzahlung|vollen Betrag/).filter({ visible: true })).toHaveCount(0);
  await shot(page, '1-kunde-buchen');
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(text(page, 'Bestätigt')).toBeVisible();
  const pickup = await readCode(page, 'Abholcode für den Verkäufer');
  await back(page); await logout(page);

  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Ich bin am Abholort').click();
  await btn(page, 'Ja, ich bin schon da').click(); // Termin ist erst morgen
  await handover(page, pickup, 'Abholung bestätigen');
  await btn(page, 'Ich bin am Lieferort').click();
  await expect(text(page, /Lass dir zuerst .* geben \(Bar oder PayPal\)/)).toBeVisible();
  await back(page); await logout(page);

  await login(page, kunde);
  await btn(page, 'Code zeigen').click();
  await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click();
  await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
  await btn(page, 'Code anzeigen').click();
  await expect(text(page, /Gib Fiona zuerst/)).toBeVisible();
  const pin = await readCode(page, /diesen Code:/, 4);
  await shot(page, '2-kunde-pin');
  await back(page); await logout(page);

  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Übergabe bestätigen').click();
  await handover(page, pin, 'Übergabe bestätigen');
  await expect(text(page, /^Hast du .* bekommen\?$/)).toBeVisible();
  await shot(page, '4-kurier-geld');
  await btn(page, 'Ja, Geld erhalten').click();
  await expect(text(page, 'Lieferfahrt abgeschlossen!')).toBeVisible();
  await expect(text(page, 'Direkt vom Kunden, ohne Abzug.')).toBeVisible();
  await btn(page, 'Nächsten Auftrag finden').click();
  await logout(page);

  await login(page, kunde);
  await page.getByText('Aufträge', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Vergangen' }).filter({ visible: true }).last().click();
  await page.getByText('Kommode', { exact: true }).filter({ visible: true }).first().click();
  await expect(text(page, /hat bestätigt, dass das Geld da ist/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Trinkgeld geben$/ })).toHaveCount(0);
  await page.getByText('Beleg ansehen', { exact: true }).filter({ visible: true }).first().click();
  await expect(text(page, 'Lieferpreis')).toBeVisible();
  await expect(page.getByText(/Servicegebühr|Testmodus/).filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
