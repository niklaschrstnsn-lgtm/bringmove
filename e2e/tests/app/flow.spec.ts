import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, createRequest, withPhoto, consentWithdrawal, publish, goOnline, orders, arrive, swipe } from './helpers';

test('Gesamtablauf Kunde ↔ Fahrer: Anfrage mit Helfern, Angebot „inkl. 1 Helfer“, Abholung, Übergabe, Bewertung, Beleg', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Kommode', { helpers: 2 });
  await publish(page);
  await expect(page.getByText('Kommode').first()).toBeVisible();
  await logout(page);

  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 11112222' });
  await onboardDriver(page);
  await goOnline(page);
  await page.getByText('Kommode', { exact: true }).last().click();
  // Der Kurier nennt immer seinen eigenen Preis (kein Wunschpreis mehr), hier mit 1 Helfer
  await expect(page.getByText('Dein Angebot', { exact: true })).toBeVisible();
  await expect(page.getByText(/Wunschpreis|Gegenangebot|Auftrag annehmen/).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: '1 Helfer' }).click();
  await expect(page.getByText('Der Kunde wünscht 2 Helfer. Er sieht, dass du weniger mitbringst.')).toBeVisible();
  await page.getByRole('radio', { name: 'Nur bis zur Haustür' }).filter({ visible: true }).click();
  await btn(page, 'Angebot abgeben').click();
  await expect(page.getByText(/inkl\. 1 Helfer/).first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await expect(page.getByText('Angebote vergleichen').first()).toBeVisible();
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(page.getByText('inkl. 1 Helfer').first()).toBeVisible();
  await expect(page.getByText('Nur 1 statt 2 gewünschter Helfer.')).toBeVisible();
  await expect(page.getByText('Trägt bis zur Haustür').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Gegenangebot', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Angebot wählen').click();
  await expect(page.getByText('Buchung abschließen')).toBeVisible();
  await expect(btn(page, 'Zahlungspflichtig buchen')).toBeDisabled();
  // Eine Zahlung über BringMove: 52,00 € Lieferpreis + 2,99 € Servicegebühr
  await expect(page.getByText('Servicegebühr BringMove').filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByText('54,99 €').filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByText(/ausschließlich direkt zwischen Auftraggeber und Kurier zustande/).filter({ visible: true }).last()).toBeVisible();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Gebucht', { exact: true }).filter({ visible: true }).first()).toBeVisible();

  // Kunde: Abholcode für den Verkäufer (ohne Verkäufer-Handynummer zeigt die App den Code)
  await expect(page.getByText('1 Helfer zum Tragen', { exact: false }).first()).toBeVisible();
  const pickupCode = await readCode(page, 'Abholcode für den Verkäufer');
  await back(page);
  await logout(page);

  // Fahrer: Abholung mit Code und Pflichtfotos
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await arrive(page, 'Ich bin am Abholort');
  await btn(page, 'Ja, ich bin schon da').click(); // Termin ist erst morgen
  await handover(page, pickupCode, 'Abholung bestätigen');
  await expect(page.getByText(/Abholung bestätigt/).filter({ visible: true }).first()).toBeVisible();
  // Live-Standort: aus, bis der Kurier ihn für diesen Auftrag einschaltet; beenden geht jederzeit
  await expect(page.getByText('Live-Standort ist aus').filter({ visible: true })).toBeVisible();
  await btn(page, 'Live-Standort teilen').click();
  await btn(page, 'Für diesen Auftrag teilen').click();
  await expect(page.getByText('Live-Standort aktiv für diesen Auftrag').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Teilen beenden').click();
  await expect(page.getByText('Live-Standort ist aus').filter({ visible: true })).toBeVisible();
  await btn(page, 'Live-Standort teilen').click();
  await btn(page, 'Für diesen Auftrag teilen').click();
  await expect(btn(page, 'Teilen beenden')).toBeVisible();
  await logout(page);
  // Die Auftragskarte führt den Kunden direkt zur Karte, dort steht der Hinweis
  await login(page, kunde);
  await page.getByText('Kommode', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Live-Standort aktiv für diesen Auftrag').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/simulierte Lieferfahrt/).filter({ visible: true })).toBeVisible();
  // Karte: startet nah am Kurier (Straßen lesbar), ganze Strecke, Zoom, Verschieben und zurück zum Kurier
  const level = async () => Number(/openstreetmap\.org\/(\d+)\//.exec(await page.locator('[style*="tile.openstreetmap.org"]').filter({ visible: true }).first().getAttribute('style') ?? '')?.[1]);
  await expect(btn(page, 'Ganze Strecke')).toBeVisible(); expect(await level()).toBe(16);
  await btn(page, 'Karte vergrößern').click(); await expect.poll(level).toBe(17); await expect(btn(page, 'Kurier zeigen')).toHaveCount(0);
  await btn(page, 'Ganze Strecke').click(); await expect.poll(level).toBeLessThan(16); await btn(page, 'Kurier zeigen').click(); await expect.poll(level).toBe(16);
  const map = (await page.getByLabel('Karte mit dem aktuellen Standort des Kuriers').filter({ visible: true }).boundingBox())!;
  await page.mouse.move(map.x + 180, map.y + 200); await page.mouse.down(); await page.mouse.move(map.x + 90, map.y + 150, { steps: 4 }); await page.mouse.up();
  await btn(page, 'Kurier zeigen').click(); await expect(btn(page, 'Kurier zeigen')).toHaveCount(0);
  await back(page); await logout(page);
  // Ankunft beendet das Teilen von selbst
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await swipe(page, 0.4); await page.waitForTimeout(500); await expect(btn(page, 'Ich bin am Lieferort')).toBeVisible(); // halb gewischt zählt nicht
  await swipe(page);
  await expect(page.getByText('Live-Standort aktiv für diesen Auftrag').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText('Übergabe-Code des Kunden eingeben')).toBeVisible();
  await back(page);
  await logout(page);

  // Kunde: Übergabe-Code freigeben
  await login(page, kunde);
  await expect(page.getByText('Dein Kurier ist da', { exact: true }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Code zeigen').click();
  await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click({ timeout: 5000 });
  await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
  await btn(page, 'Code anzeigen').click();
  const deliveryCode = await readCode(page, /diesen Code:/, 4);
  await back(page);
  await logout(page);

  // Fahrer: Übergabe bestätigen
  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, 'Übergabe bestätigen').click();
  await handover(page, deliveryCode, 'Übergabe bestätigen');
  await expect(page.getByText('Lieferfahrt abgeschlossen!').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('52,00 €', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('−4,16 €').filter({ visible: true }).first()).toBeVisible(); // 8 % Provision
  // Kurier bewertet: Sterne, freiwillige Punkte (Lob ab 4, Kritik bis 3 Sterne), erst der Knopf sendet ab
  await page.getByRole('button', { name: '2 Sterne' }).last().click();
  await expect(btn(page, 'Angaben stimmten nicht')).toBeVisible();
  await btn(page, 'Angaben stimmten nicht').click();
  await page.getByRole('button', { name: '5 Sterne' }).last().click();
  await expect(page.getByRole('button', { name: 'Angaben stimmten nicht' })).toHaveCount(0);
  await btn(page, 'Gut vorbereitet').click();
  await btn(page, 'Bewertung abgeben').click();
  await expect(page.getByText('Danke für deine Bewertung!').filter({ visible: true })).toBeVisible();
  await btn(page, 'Nächsten Auftrag finden').click();
  await logout(page);

  // Kunde: Übergabe bestätigt → bewerten → Beleg mit Lieferpreis und Servicegebühr getrennt
  await login(page, kunde);
  await orders(page);
  await page.getByRole('button', { name: 'Vergangen' }).filter({ visible: true }).last().click();
  await page.getByText('Kommode', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText(/Zugestellt|Übergabe bestätigt/).filter({ visible: true }).first()).toBeVisible();
  const rate = page.getByRole('button', { name: /bewerten/ }).filter({ visible: true });
  if (await rate.count()) {
    await rate.first().click();
    await page.getByRole('button', { name: '1 Stern', exact: true }).last().click();
    await expect(btn(page, 'Unpünktlich')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pünktlich', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '5 Sterne' }).last().click();
    await page.getByRole('button', { name: 'Pünktlich', exact: true }).last().click();
    await btn(page, 'Bewertung abgeben').click();
    await orders(page);
    await page.getByText('Kommode', { exact: true }).filter({ visible: true }).first().click();
  }
  // Trinkgeld geht zu 100 % an den Kurier
  await btn(page, /Trinkgeld geben$/).click();
  await expect(page.getByText(/Trinkgeld gegeben/).filter({ visible: true }).first()).toBeVisible();
  // Kurier lässt sich melden
  await btn(page, 'Nutzer/Auftrag melden').click();
  await page.getByRole('radio', { name: 'Missbrauch oder Betrug' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Melden', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Meldung eingegangen').filter({ visible: true }).first()).toBeVisible();
  await page.getByText('Beleg ansehen', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('54,99 €').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Lieferpreis', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Servicegebühr BringMove').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/inkl\. 1 Helfer/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

/** Liest einen 6-stelligen Code aus der Anzeige (Ziffern stehen in Einzelkästchen) */
async function readCode(page: Page, near: string | RegExp, digits = 6) {
  await expect(page.getByText(near).filter({ visible: true }).first()).toBeVisible();
  const text = await page.locator('body').innerText();
  const from = typeof near === 'string' ? text.indexOf(near) : text.search(near);
  const m = text.slice(from).match(new RegExp(`(?:\\d\\s*){${digits}}`));
  expect(m, 'Code gefunden').toBeTruthy();
  return m![0].replace(/\s/g, '');
}
/** Fahrer: Code eingeben, zwei Pflichtfotos, bestätigen */
async function handover(page: Page, code: string, button: string) {
  await page.getByLabel(`${code.length}-stelliger Code`).last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await btn(page, button).click();
}
