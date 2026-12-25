/* Fenster: „Dein Kurier ist da“, „Neue Direktbuchung“, „Änderungen verwerfen?“, „Angebot zurückziehen?“, „Lieferadresse entfernen?“ */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, createRequest, email, fill, logout, onboardDriver, open, publish, register, tap, verifyCustomer, watchErrors, goOnline, account } from './helpers';

const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const gone = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true })).toHaveCount(0);
/** Demo-Datenbank im Browser: Der Kurier ist mit dem neuesten Auftrag am Lieferort, die Meldung dazu ist ungelesen */
const seed = (page: Page) => page.evaluate(() => {
  const db = (globalThis as any).__BM_DB, t = Date.now();
  const first = (q: string) => { const r = db.exec(q)[0]; return Object.fromEntries(r.columns.map((c: string, i: number) => [c, r.values[0][i]])); };
  const ins = (tb: string, r: any) => { const k = Object.keys(r); db.run(`INSERT INTO ${tb} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, k.map(x => r[x])); };
  const me = first("SELECT * FROM users WHERE role IN ('customer','driver') ORDER BY created_at DESC LIMIT 1");
  ins('users', { ...me, id: 'zwei', role: 'driver', email: 'zwei@e2e.test', phone: null, first_name: 'Alex', last_name: 'Berg', created_at: t - 1e6 });
  const o = first('SELECT id FROM orders ORDER BY created_at DESC LIMIT 1');
  db.run("UPDATE orders SET driver_id = 'zwei', status = 'at_dropoff', price_cents = 3500 WHERE id = ?", [o.id]);
  ins('notifications', { id: 'n' + t, user_id: me.id, type: 'at_dropoff', title: 'Übergabe bestätigen', body: 'Alex B. ist am Lieferort. Prüfe deinen Gegenstand und zeige dann den Code.', data: JSON.stringify({ link: { screen: 'customer/code', params: { id: o.id } } }), important: 1, read: 0, created_at: t });
});

test('Kunde: „Dein Kurier ist da“ einmal je Auftrag, nicht beim Ausfüllen; Lieferadresse erst nach Nachfrage entfernt', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Pia', last: 'Popup', email: email('popup') });
  await verifyCustomer(page);
  await createRequest(page, 'Grauer Sessel'); await publish(page);

  // Lieferadresse: erst nachfragen, dann entfernen
  await account(page);
  await tap(page, 'Lieferadresse hinterlegen');
  await fill(page, 'Straße und Hausnummer', 'Teststraße 4'); await fill(page, 'PLZ', '64283');
  await btn(page, 'Speichern').click();
  await tap(page, 'Teststraße 4');
  await btn(page, 'Lieferadresse entfernen').click();
  await see(page, 'Lieferadresse entfernen?');
  await btn(page, 'Abbrechen').click(); await gone(page, 'Lieferadresse entfernen?');
  await expect(page.getByLabel('Straße und Hausnummer', { exact: true }).filter({ visible: true }).last()).toHaveValue('Teststraße 4');
  await btn(page, 'Lieferadresse entfernen').click();
  await btn(page, 'Entfernen').click();
  await see(page, 'Lieferadresse hinterlegen');
  await gone(page, 'Teststraße 4');
  await back(page); await tap(page, 'Start');

  // Beim Ausfüllen einer Anfrage kommt es nicht dazwischen
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click(); await btn(page, 'Transport anfragen').click();
  await see(page, 'Schritt 1 von 4');
  await seed(page);
  await page.waitForTimeout(10_000);
  await gone(page, 'Dein Kurier ist da');
  await back(page);
  if (await btn(page, 'Verwerfen').isVisible()) await btn(page, 'Verwerfen').click();
  await see(page, 'Dein Kurier ist da');
  await btn(page, 'Später').click();
  await gone(page, 'Dein Kurier ist da');
  // Nur einmal: auch nach dem Neuladen nicht noch einmal
  await page.reload();
  await expect(page.getByText('Profil', { exact: true }).filter({ visible: true }).last()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(6000);
  await gone(page, 'Dein Kurier ist da');
  // „Code zeigen“ führt zur Prüfung vor der Übergabe
  await page.evaluate(() => localStorage.removeItem('bringmove.popups'));
  await page.getByText('Profil', { exact: true }).filter({ visible: true }).last().click();
  await see(page, 'Dein Kurier ist da');
  await btn(page, 'Code zeigen').click();
  await see(page, 'Erst prüfen, dann Code zeigen');
  expect(errors).toEqual([]);
});

test('Kurier: Festpreis-Angebot fragt vor dem Verwerfen, auch mit der Zurück-Taste', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fred', last: 'Festpreis', email: email('verwerfen') });
  await onboardDriver(page);
  // Ohne Eingaben geht Zurück sofort
  await btn(page, 'Angebot erstellen').click(); await see(page, 'Neues Angebot'); await back(page);
  await gone(page, 'Änderungen verwerfen?'); await gone(page, 'Neues Angebot');
  await btn(page, 'Angebot erstellen').click();
  await fill(page, 'Titel', 'Kleintransport Test');
  await back(page);
  await see(page, 'Änderungen verwerfen?');
  await btn(page, 'Weiter bearbeiten').click();
  await gone(page, 'Änderungen verwerfen?');
  await expect(page.getByLabel('Titel', { exact: true }).filter({ visible: true }).last()).toHaveValue('Kleintransport Test');
  // Zurück-Taste des Handys bzw. Browsers
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await see(page, 'Änderungen verwerfen?');
  await btn(page, 'Verwerfen').click();
  await gone(page, 'Neues Angebot');
  // Sitzung abgelaufen: Die Nachfrage hält niemanden auf der Seite fest
  await btn(page, 'Angebot erstellen').click();
  await fill(page, 'Titel', 'Noch ein Test');
  await page.evaluate(() => (globalThis as any).__BM_DB.run('DELETE FROM sessions'));
  await see(page, 'Du hast Fragen?');
  await gone(page, 'Änderungen verwerfen?');
  expect(errors).toEqual([]);
});

test('Kurier: Angebot wird erst nach Nachfrage zurückgezogen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Kira', last: 'Kunde', email: email('zurueck-k') });
  await verifyCustomer(page);
  await createRequest(page, 'Rollschrank'); await publish(page);
  await logout(page);
  await register(page, 'driver', { first: 'Fred', last: 'Fahrer', email: email('zurueck-f') });
  await onboardDriver(page);
  // Schon offline auf der Startseite sichtbar, Angebote erst online
  await see(page, 'Rollschrank');
  await page.screenshot({ path: test.info().outputPath('offline-auftraege.png') });
  await goOnline(page);
  await tap(page, 'Rollschrank');
  await btn(page, 'Angebot abgeben').click();
  await see(page, 'Angebot abgegeben');
  await btn(page, 'Angebot zurückziehen').click();
  await see(page, 'Angebot zurückziehen?');
  await btn(page, 'Abbrechen').click(); await gone(page, 'Angebot zurückziehen?');
  await see(page, 'Angebot abgegeben');
  await btn(page, 'Angebot zurückziehen').click();
  await btn(page, 'Zurückziehen').click();
  await see(page, 'Angebot zurückgezogen');
  await gone(page, 'Angebot abgegeben');
  expect(errors).toEqual([]);
});
