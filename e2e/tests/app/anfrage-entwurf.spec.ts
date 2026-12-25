/* Transportanfrage als Entwurf speichern (Wunsch Eigentümer 23.12.2026): speichern, weitermachen, veröffentlichen, löschen;
 * nur für das eigene Konto, nie automatisch veröffentlicht */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, logout, login, email, watchErrors, btn, fill, tap, publish, pickSlot, home } from './helpers';

test.use({ actionTimeout: 15_000 });
const visible = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const closeForm = (page: Page) => btn(page, 'Abbrechen').click(); // Haus-Symbol im Kopf
const row = (page: Page, name: string) => page.getByRole('button', { name: `Entwurf ${name} weiter bearbeiten` }).filter({ visible: true });
/** Start und Aufträge zeigen denselben Entwurf; die jeweils andere Seite liegt verdeckt dahinter */
async function openDraft(page: Page, name: string) {
  for (let i = 0; ; i++) {
    try { await (i % 2 ? row(page, name).first() : row(page, name).last()).click({ timeout: 2000 }); return; }
    catch (e) { if (i >= 5) throw e; }
  }
}
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true }).last();

async function upToStep3(page: Page, title: string) {
  await fill(page, 'Bezeichnung', title);
  await btn(page, /Weiter/).click();
  await visible(page, 'Schritt 2 von 4');
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12');
  await fill(page, 'PLZ', '64285');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await btn(page, /Weiter/).click();
  await visible(page, 'Schritt 3 von 4');
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
}

test('Entwurf speichern, nach dem Neuladen weitermachen und veröffentlichen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Erna', last: 'Entwurf', email: email('entwurf') });
  await verifyCustomer(page);
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await upToStep3(page, 'Eichenregal');
  await closeForm(page);
  await visible(page, 'Anfrage schließen?');
  await btn(page, 'Als Entwurf speichern').click();
  await visible(page, 'Entwurf gespeichert');
  await expect(row(page, 'Eichenregal')).toBeVisible();

  // Eine zweite Anfrage lässt den Entwurf in Ruhe – auch wenn sie verworfen wird
  await btn(page, 'Einzelner Gegenstand').click();
  await fill(page, 'Bezeichnung', 'Hocker');
  await closeForm(page);
  await btn(page, 'Verwerfen').click();
  await expect(row(page, 'Eichenregal')).toBeVisible();
  await expect(row(page, 'Hocker')).toHaveCount(0);

  // Neu laden, unter „Aufträge“ öffnen: Schritt und Angaben sind wieder da
  await page.reload();
  await page.getByRole('tab', { name: 'Aufträge' }).filter({ visible: true }).last().click();
  await visible(page, 'Keine laufenden Aufträge');
  await openDraft(page, 'Eichenregal');
  await visible(page, 'Schritt 3 von 4');
  await expect(field(page, 'Straße und Hausnummer')).toHaveValue('Rheinstraße 5');
  await tap(page, 'Morgen'); await pickSlot(page);
  await btn(page, /Weiter/).click();
  await visible(page, 'Schritt 4 von 4');

  // Änderungen speichern: weiter nur ein Entwurf, jetzt in Schritt 4
  await closeForm(page);
  await btn(page, 'Änderungen speichern').click();
  await visible(page, /· Schritt 4 von 4/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bringmove.drafts')!).length)).toBe(1);
  await openDraft(page, 'Eichenregal');
  await visible(page, 'Schritt 4 von 4');
  await visible(page, /Heidelberger Straße 12/);
  await publish(page);
  await home(page);
  await expect(row(page, 'Eichenregal')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Entwurf: nur im eigenen Konto, alter Termin wird neu gewählt, löschen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page), erna = email('erna');
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Erna', last: 'Entwurf', email: erna });
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await upToStep3(page, 'Kommode');
  await tap(page, 'Morgen'); await pickSlot(page);
  await btn(page, /Weiter/).click();
  await visible(page, 'Schritt 4 von 4');
  await closeForm(page);
  await btn(page, 'Als Entwurf speichern').click();
  await expect(row(page, 'Kommode')).toBeVisible();
  await logout(page);

  await register(page, 'customer', { first: 'Otto', last: 'Other', email: email('otto'), phone: '0151 22223333' });
  await expect(page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last()).toBeVisible();
  await expect(row(page, 'Kommode')).toHaveCount(0);
  await logout(page);

  // Drei Tage später: „Morgen“ wäre ein anderer Tag → zurück zu Schritt 3, Zeit ist leer
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('bringmove.drafts')!); l[0].at -= 3 * 86400_000; localStorage.setItem('bringmove.drafts', JSON.stringify(l)); });
  await page.reload();
  await login(page, erna);
  await row(page, 'Kommode').click();
  await visible(page, 'Schritt 3 von 4');
  await btn(page, /Weiter/).click();
  await visible(page, 'Schritt 3 von 4');
  await closeForm(page);
  await btn(page, 'Weiter bearbeiten').click();
  await closeForm(page);
  await btn(page, 'Entwurf löschen').click();
  await expect(page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last()).toBeVisible();
  await expect(row(page, 'Kommode')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('bringmove.drafts'))).toBeNull();
  expect(errors).toEqual([]);
});
