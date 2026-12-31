/* Anzeigen von Geschäften (bizads.ts): bestellen, Bankverbindung nach der Freigabe, Anzeige bei Kunden, Zahlen. ADS_SHOTS=<Ordner> speichert Bilder.
 * Die Demo hat keine Konsole: Freigabe und Geldeingang stellt der Test in der Datenbank der Demo nach, die Konsole prüft console/anzeigen.spec.ts. */
import { test, expect, type Page } from '@playwright/test';
import { back, open, marketPreview, register, verifyCustomer, email, watchErrors, btn, fill } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.ADS_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.ADS_SHOTS}/${name}.png` }); } };
const sql = (page: Page, q: string) => page.evaluate(x => { (globalThis as any).__BM_DB.run(x); }, q);

test('Werbung: bestellen, bezahlen, Kunde sieht die gekennzeichnete Anzeige, Geschäft sieht die Zahlen', async ({ page }) => {
  const errors = watchErrors(page), laden = email('werbung');
  await marketPreview(page); await open(page, { paymode: 'direct', autoBusiness: true });
  await register(page, 'shop', { first: 'Erika', last: 'Muster', email: laden }); await verifyCustomer(page, '0151 44443333');
  await btn(page, 'Eigene Webseite (freiwillig)').click(); await btn(page, 'Testseite öffnen').click();
  await btn(page, /^Werbung in der App/).click(); await expect(text(page, 'Neue Anzeige')).toBeVisible();
  await btn(page, /^Weiter/).click(); await expect(text(page, 'Bitte schreib eine kurze Überschrift.')).toBeVisible();
  await fill(page, 'Überschrift', 'Frische Tulpen'); await fill(page, 'Text', 'Diese Woche zehn Stück für fünf Euro, solange der Vorrat reicht.'); await shot(page, '1-bestellen');
  const size = (n: string) => page.getByRole('radio', { name: n }).last();
  await size('Klein, 9,90 €').click(); await expect(btn(page, 'Weiter, 9,90 €')).toBeVisible(); await expect(page.getByLabel('Text', { exact: true }).last()).toHaveValue('Diese Woche zehn Stück für fünf Euro, solange'); await shot(page, '1-klein');
  await size('Groß, 34,90 €').click(); await btn(page, 'Weiter, 34,90 €').scrollIntoViewIfNeeded(); await shot(page, '1-gross');
  await size('Mittel, 19,90 €').click(); await expect(page.getByLabel('Text', { exact: true }).last()).toHaveValue(/Vorrat reicht\.$/);
  await btn(page, 'Weiter, 19,90 €').click(); await expect(text(page, /Lehnen wir ab, zahlst du nichts/)).toBeVisible(); await shot(page, '2-pruefen');
  await btn(page, 'Zahlungspflichtig bestellen').click(); await expect(text(page, 'Wird geprüft')).toBeVisible(); await expect(page.getByText('IBAN').filter({ visible: true })).toHaveCount(0);
  await sql(page, `UPDATE business_ads SET status = 'accepted', due_at = ${Date.now() + 7 * 86400_000}`); await back(page); await page.waitForTimeout(600);
  await btn(page, /^Werbung in der App/).click(); await expect(text(page, 'Verwendungszweck')).toBeVisible(); await expect(text(page, /^DE89 3704/)).toBeVisible(); await shot(page, '3-ueberweisen');
  await sql(page, `UPDATE business_ads SET status = 'running', starts_at = ${Date.now()}, ends_at = ${Date.now() + 7 * 86400_000}`);
  await back(page); await back(page);
  await text(page, 'Mein Laden').click(); await btn(page, 'Abmelden').click(); await btn(page, 'Abmelden').click(); await expect(page.getByText('Du hast Fragen?').last()).toBeVisible();

  await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('wk') }); await verifyCustomer(page, '0151 44442222');
  const ad = page.getByRole('button', { name: /^Anzeige von .*: Frische Tulpen$/ }).filter({ visible: true }).last();
  await ad.scrollIntoViewIfNeeded(); await expect(text(page, 'Anzeige')).toBeVisible(); await shot(page, '4-startseite');
  await btn(page, 'Warum sehe ich diese Anzeige?').click(); await expect(text(page, /Alle Kunden sehen hier dieselben Anzeigen/)).toBeVisible(); await shot(page, '5-warum'); await btn(page, 'Verstanden').click();
  await ad.click(); await expect(page).toHaveURL(/\/site\//);
  expect(await page.evaluate(() => (globalThis as any).__BM_DB.exec('SELECT seen, taps FROM business_ads')[0].values[0])).toEqual([1, 1]);
  // Dritter Platz: im Marktplatz
  await sql(page, `UPDATE business_ads SET place = 'market'`); await back(page); await page.getByRole('tab', { name: 'Marktplatz' }).filter({ visible: true }).click();
  await expect(ad).toBeVisible(); await expect(page).toHaveURL(/market/); await shot(page, '6-marktplatz');
  expect(errors).toEqual([]);
});

test('Werbung aus: kein Eintrag für Geschäfte, keine Anzeige', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.ads', '0'));
  await open(page, { autoBusiness: true }); await register(page, 'shop', { first: 'Erika', last: 'Muster', email: email('w0') }); await verifyCustomer(page, '0151 44441111');
  await btn(page, 'Eigene Webseite (freiwillig)').click(); await btn(page, 'Testseite öffnen').click(); await expect(text(page, 'Deine wichtigsten Angaben')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Werbung in der App/ })).toHaveCount(0);
});
