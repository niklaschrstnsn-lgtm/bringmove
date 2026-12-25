/* Suchanimationen: nach dem Veröffentlichen (echte Zahl der Kuriere), beim Warten auf Angebote, in der Auftragsliste des Kuriers */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, createRequest, email, goOnline, home, login, logout, onboardDriver, open, orders, register, verifyCustomer, watchErrors } from './helpers';

const SHOTS = process.env.SUCHE_BILDER, shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const see = (page: Page, t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).last()).toBeVisible();

test('Suche: ohne Kurier ehrlich, mit Kurier echte Zahl, Warten, gefundene Aufträge', async ({ page }) => {
  const errors = watchErrors(page), kunde = email('suchkunde'), kurier = email('suchkurier');
  await open(page);
  await register(page, 'customer', { first: 'Sina', last: 'Such', email: kunde }); await verifyCustomer(page);
  // Es gibt noch keinen Kurier: das steht auch so da
  await createRequest(page, 'Lampe'); await btn(page, 'Anfrage veröffentlichen').click();
  await see(page, 'Wir suchen passende Kuriere'); await see(page, 'Passende Kuriere werden gesucht'); await see(page, /^Gerade ist kein passender Kurier verfügbar/); await see(page, /erfolgreich erstellt!$/);
  await btn(page, 'Zur Übersicht').click(); await logout(page);

  await register(page, 'driver', { first: 'Kira', last: 'Kurier', email: kurier, phone: '0151 11113333' }); await onboardDriver(page); await goOnline(page);
  await logout(page);

  await login(page, kunde); await createRequest(page, 'Sessel'); await btn(page, 'Anfrage veröffentlichen').click();
  await see(page, 'Passende Kuriere werden gesucht'); await page.waitForTimeout(700); await shot(page, '1-suche');
  await see(page, '1 Kurier benachrichtigt'); await page.waitForTimeout(500); await shot(page, '2-gefunden');
  await see(page, /erfolgreich erstellt!$/); await see(page, '1 Kurier benachrichtigt'); await shot(page, '3-fertig'); await btn(page, 'Zur Übersicht').click();
  await orders(page); await btn(page, /Sessel Darmstadt-Bessungen/).click();
  await expect(page.getByRole('progressbar', { name: 'Warten auf Angebote' }).filter({ visible: true }).last()).toBeVisible(); await page.waitForTimeout(1200); await shot(page, '4-warten');
  // Direkt überspringen geht auch
  await back(page); await home(page); await createRequest(page, 'Tisch'); await btn(page, 'Anfrage veröffentlichen').click(); await btn(page, 'Suche überspringen').click(); await see(page, /erfolgreich erstellt!$/); await btn(page, 'Zur Übersicht').click(); await logout(page);

  await login(page, kurier); await page.getByRole('tab', { name: /^Aufträge/ }).filter({ visible: true }).last().click();
  await see(page, 'Passende Aufträge werden gesucht'); await shot(page, '5-kurier-sucht');
  await see(page, /^3 passende Aufträge gefunden$/); await page.waitForTimeout(700); await shot(page, '6-kurier-gefunden');
  expect(errors).toEqual([]);
});
