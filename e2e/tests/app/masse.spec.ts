/* Maße und ehrliche Zustände (cargo.ts, lib/orderstate.ts): echte Zahl passender Kuriere vor dem Abschicken,
 * danach „Bei n Kurieren angefragt“, Kurier sieht die Maße. Nie ein „gefundener“ Kurier vor seinem Angebot. */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, email, fill, pickSlot, tap, goOnline, login, logout, onboardDriver, open, orders, register, verifyCustomer, watchErrors } from './helpers';

const see = (page: Page, t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).last()).toBeVisible();

test('Maße: Zahl passender Kuriere vor dem Abschicken, danach „angefragt“, Kurier sieht die Maße', async ({ page }) => {
  const errors = watchErrors(page), kunde = email('massekunde'), kurier = email('massekurier');
  await open(page);
  await register(page, 'driver', { first: 'Kai', last: 'Kombi', email: kurier, phone: '0151 11114444' }); await onboardDriver(page); await goOnline(page);
  await logout(page);

  await register(page, 'customer', { first: 'Mia', last: 'Maß', email: kunde }); await verifyCustomer(page);
  await btn(page, 'Transport selbst anfragen').click();
  await fill(page, 'Bezeichnung', 'Kommode');
  await page.getByRole('button', { name: /Größe \(ca\.\)/ }).filter({ visible: true }).first().click(); await page.getByText(/^Mittel/).last().click();
  await see(page, 'Maße in cm (optional)');
  await fill(page, 'Länge', '120'); await fill(page, 'Breite', '45'); await fill(page, 'Höhe', '80');
  await see(page, 'Damit fragen wir nur Kuriere an, in deren Fahrzeug es passt.');
  await btn(page, /Weiter/).click();
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12'); await fill(page, 'PLZ', '64285');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await btn(page, /Weiter/).click();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5'); await fill(page, 'PLZ', '64283');
  await tap(page, 'Morgen'); await pickSlot(page);
  await btn(page, /Weiter/).click();
  await see(page, /Maße: 120 × 45 × 80 cm/);
  await see(page, '1 Kurier mit passendem Fahrzeug in der Gegend');
  await see(page, /Wenn du abschickst, fragen wir sie an\. Zugesagt hat damit noch niemand\./);
  await expect(page.getByText(/gefunden/i).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Anfrage veröffentlichen').click(); await see(page, /erfolgreich erstellt!$/); await btn(page, 'Zur Übersicht').click();

  await orders(page); await see(page, 'Bei 1 Kurier angefragt');
  await see(page, 'Laufend (1)'); // erst wenn die Liste steht, sonst trifft der Klick die Startseite darunter
  await page.getByText('Bei 1 Kurier angefragt').filter({ visible: true }).last().click(); // die Startseite darunter zeigt „Kommode“ auch
  await see(page, /Wir haben 1 Kurier mit passendem Fahrzeug angefragt\. Zugesagt hat noch keiner\./);
  await see(page, '120 × 45 × 80 cm');
  if (process.env.BILDER) { await page.waitForTimeout(800); await page.screenshot({ path: `${process.env.BILDER}/auftrag-offen.png` }); }
  await back(page); await logout(page);

  await login(page, kurier); await page.getByRole('tab', { name: /^Aufträge/ }).filter({ visible: true }).last().click();
  await expect(page.getByRole('button', { name: 'Angebot abgeben: Kommode', exact: true }).filter({ visible: true })).toBeVisible();
  if (process.env.BILDER) { await page.waitForTimeout(800); await page.screenshot({ path: `${process.env.BILDER}/kurier-liste.png` }); }
  await page.getByText(/^Kommode · Mittel/).filter({ visible: true }).last().click();
  await see(page, 'Maße laut Kunde'); await see(page, '120 × 45 × 80 cm');
  expect(errors).toEqual([]);
});
