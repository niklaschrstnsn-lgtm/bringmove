/* Ergebnisse des App-Tests vom 25.12.2026, Teil 1: nächster Schritt nach der Buchung, Abholcode als Aufgabe,
 * Ankunft lange vor dem Termin, Sprung zum fehlerhaften Feld, verbotene und unklare Gegenstände, Kennzeichen, Alter des Kuriers, unbekannte Adressen */
import { test, expect, type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, tap, createRequest, consentWithdrawal, publish, goOnline, arrive, newRequest } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t, typeof t === 'string' ? { exact: true } : {}).filter({ visible: true });

test('Nach der Buchung: Auftragsseite mit Abholcode als erster Aufgabe, auch auf der Startseite; Kurier wird vor dem Termin gefragt', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Kommode');
  await publish(page);
  await logout(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer });
  await onboardDriver(page);
  await goOnline(page);
  await tap(page, 'Kommode');
  await btn(page, 'Angebot abgeben').click();
  await expect(btn(page, 'Angebot abgeben')).toHaveCount(0);
  await back(page);
  await logout(page);

  await login(page, kunde);
  await tap(page, 'Angebote vergleichen');
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  // 1. Direkt die Auftragsseite, 2. die Aufgabe steht oben im Bild
  await expect(page).toHaveURL(/customer\/order\//);
  const task = seen(page, 'Abholcode teilen').last();
  await expect(task).toBeInViewport();
  await expect(btn(page, 'Abholcode teilen')).toBeInViewport();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/t1-auftrag.png' });
  await back(page);
  await expect(seen(page, 'Abholcode teilen').last()).toBeInViewport();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/t1-start.png' });
  await btn(page, 'Code ansehen und schicken').click();
  // Erledigt: Aufgabe weg, der Code bleibt weiter unten stehen – auch nach dem Neuladen
  // Der Testbrowser hat kein Teilen-Menü: nachgestellt, wie auf dem Handy
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }));
  await btn(page, 'Abholcode teilen').click();
  await expect(seen(page, 'Abholcode teilen')).toHaveCount(0);
  await expect(btn(page, 'Code erneut teilen')).toBeVisible();
  await back(page);
  await expect(seen(page, 'Kommode').first()).toBeVisible();
  await expect(seen(page, 'Abholcode teilen')).toHaveCount(0);
  await logout(page);

  // 3. neutraler Text für den Kurier, 4. Rückfrage vor dem Termin (Abbrechen ändert nichts)
  await login(page, fahrer);
  await tap(page, 'Lieferfahrt');
  await expect(seen(page, /Der Verkäufer bekommt den Abholcode vom Kunden\./)).toBeVisible();
  await expect(page.getByText(/hat der Verkäufer vom Kunden bekommen/)).toHaveCount(0);
  await arrive(page, 'Ich bin am Abholort');
  await expect(seen(page, 'Bist du schon am Abholort?')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/t1-frueh.png' });
  await btn(page, 'Abbrechen').click();
  await expect(seen(page, 'Bist du schon am Abholort?')).toHaveCount(0);
  await btn(page, 'Navigation starten').click();
  await expect(page).toHaveURL(/driver\/nav\//);
  await expect(btn(page, 'Navigation starten')).toHaveCount(0); // Übergang fertig
  await arrive(page, 'Am Abholort angekommen');
  await btn(page, 'Ja, ich bin schon da').click();
  await expect(btn(page, 'Abholung bestätigen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Anfrage: Waffeleisen geht, Waffe nicht; „Weiter“ springt in jedem Schritt zum ersten fehlerhaften Feld', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 600 });
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);
  await newRequest(page);
  const step = (n: number) => expect(seen(page, `Schritt ${n} von 4`)).toBeVisible();
  const next = () => btn(page, /Weiter$/).click();
  /** Seite ganz nach unten, dann „Weiter“: die Meldung muss danach im Bild sein */
  const jumps = async (message: string | RegExp) => {
    await page.evaluate(() => { for (const e of document.querySelectorAll<HTMLElement>('div')) if (e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY === 'auto') e.scrollTop = 99999; });
    await next();
    await expect(seen(page, message).first()).toBeInViewport({ ratio: 1 });
  };
  await step(1);
  await jumps(/Bezeichnung|mindestens/);
  await fill(page, 'Bezeichnung', 'Schusswaffe');
  await jumps('Dieser Gegenstand darf nicht transportiert werden.');
  // Unklar: Die App fragt nach. Ein anderer Gegenstand braucht eine neue Bestätigung
  await fill(page, 'Bezeichnung', 'Messer');
  await jumps(/Bitte bestätige das/);
  await page.screenshot({ path: 'test-results/t1-messer.png' });
  await page.getByRole('checkbox', { name: /Das ist keine Waffe/ }).filter({ visible: true }).click();
  await expect(seen(page, /Bitte bestätige das/)).toHaveCount(0);
  await fill(page, 'Bezeichnung', 'Pferd');
  await expect(page.getByRole('checkbox', { name: /kein lebendes Tier/ }).filter({ visible: true })).not.toBeChecked();
  await fill(page, 'Bezeichnung', 'Waffeleisen');
  await expect(page.getByRole('checkbox', { name: /Ich bestätige/ }).filter({ visible: true })).toHaveCount(0);
  await next();
  await step(2);
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12');
  await jumps(/PLZ/);
  await fill(page, 'PLZ', '64285');
  await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  await next();
  await step(3);
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  await jumps(/Zeitfenster (aus|wähl)|wähle .*Zeitfenster/i);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/t1-zeitfenster.png' });
  expect(errors).toEqual([]);
});

test('Kennzeichen: „DA.U“ wird erklärt und nicht gespeichert, E und Saison gehen', async ({ page }) => {
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer') });
  await onboardDriver(page);
  await tap(page, 'Profil');
  await btn(page, /^Fahrzeug/).click();
  await fill(page, 'Kennzeichen', '????');
  await expect(btn(page, 'Speichern')).toBeDisabled();
  await fill(page, 'Kennzeichen', 'DA.U');
  await expect(seen(page, /Schreib es wie im Fahrzeugschein/)).toBeVisible();
  await expect(btn(page, 'Speichern')).toBeDisabled();
  await page.screenshot({ path: 'test-results/t1-kennzeichen.png' });
  for (const ok of ['DA-E 2026E', 'da-e 2026 04-10']) {
    await fill(page, 'Kennzeichen', ok);
    await expect(btn(page, 'Speichern')).toBeEnabled();
    await expect(seen(page, /Schreib es wie im Fahrzeugschein/)).toHaveCount(0);
  }
});

test('Kurier: Alter und Datum werden vor jedem Foto geprüft', async ({ page }) => {
  await open(page);
  await register(page, 'driver', { first: 'Tim', last: 'Test', email: email('alter') });
  await verifyCustomer(page);
  await btn(page, /^Weiter/).click();
  for (const [date, text] of [['01.01.2015', 'Du musst mindestens 18 Jahre alt sein.'], ['31.02.1990', /Dieses Datum gibt es nicht/], ['01.01.1800', /Bitte prüfe das Jahr/], ['01.01.2030', /liegt in der Zukunft/]] as const) {
    await fill(page, 'Geburtsdatum (TT.MM.JJJJ)', date);
    await expect(seen(page, text)).toBeInViewport();
    await btn(page, /^Weiter/).click();
    await expect(seen(page, /Schritt 2 von/)).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/t1-alter.png' });
  await fill(page, 'Geburtsdatum (TT.MM.JJJJ)', '01.01.1990');
  await btn(page, /^Weiter/).click();
  await expect(seen(page, /Schritt 3 von/)).toBeVisible();
});

test('Unbekannte Adresse: deutsche Seite mit Knopf zur Startseite, keine Übersicht aller Seiten', async ({ page }) => {
  for (const path of ['gibt-es-nicht', '_sitemap', 'customer/gibt/es/nicht']) {
    // Die Demo startet immer bei „/“ – hier beginnt sie mit der unbekannten Adresse, wie live unter /app/…
    await page.route(u => u.pathname === '/', async route => {
      const r = await route.fetch(), html = await r.text();
      expect(html).toContain("replaceState(null,'','/')");
      await route.fulfill({ response: r, body: html.replace("replaceState(null,'','/')", `replaceState(null,'','/${path}')`) });
    });
    await page.goto('/');
    await expect(seen(page, 'Diese Seite gibt es nicht')).toBeVisible();
    await expect(page.getByText(/Unmatched Route|Sitemap|expo/i)).toHaveCount(0);
    await page.unrouteAll();
  }
  await page.waitForTimeout(2500); // Startlogo ist weg
  await page.screenshot({ path: 'test-results/t1-404.png' });
  await btn(page, 'Zur Startseite').click();
  await expect(seen(page, 'Diese Seite gibt es nicht')).toHaveCount(0);
});
