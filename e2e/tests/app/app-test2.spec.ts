import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, goOnline, login, logout, email, watchErrors, btn, fill, tap, back, home, createRequest, fillRequest, publish, consentWithdrawal, orders } from './helpers';

// App-Test vom 25.12.2026, Teil 2: Design und Bedienung
const seen = (page: Page, text: string | RegExp) => page.getByText(text, { exact: typeof text === 'string' }).filter({ visible: true });
const shot = async (page: Page, name: string) => { await page.waitForTimeout(500); await page.screenshot({ path: `test-results/t2-${name}.png` }); };
const profile = (page: Page) => page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();

test('Kunde: Größe passend zum Möbel, Kalender mit Datum, Hinweise in der Übersicht, offene Anfrage bearbeiten', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Bea', last: 'Bearbeitet', email: email('bearbeiten') });
  await verifyCustomer(page);
  await shot(page, 'start');
  // 10. Sofa schlägt „Groß“ vor, eine eigene Wahl bleibt
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await expect(seen(page, 'Schritt 1 von 4')).toBeVisible();
  const size = page.getByRole('button', { name: /^Größe/ }).filter({ visible: true }).last();
  await btn(page, 'Sofa').click(); await expect(size).toContainText('Groß');
  await btn(page, 'Stuhl').click(); await expect(size).toContainText('Mittel');
  await back(page);

  // 11./12. Datum steht dabei, ein anderer Tag geht über den Kalender
  await home(page);
  await createRequest(page, 'Bücherregal');
  await btn(page, 'Anfrage veröffentlichen').scrollIntoViewIfNeeded();
  await expect(seen(page, /\(\d\d\.\d\d\.\)/).first()).toBeVisible();
  await publish(page);

  // 13. Bearbeiten: anderer Tag, neue Bezeichnung, Hinweis
  await tap(page, 'Bücherregal');
  await btn(page, 'Anfrage bearbeiten').click();
  await expect(seen(page, 'Schritt 4 von 4')).toBeVisible();
  await back(page);
  await expect(seen(page, 'Schritt 3 von 4')).toBeVisible();
  await btn(page, 'Anderer Tag').click();
  const day = page.getByRole('button', { name: /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag), \d/ }).filter({ visible: true });
  await expect.poll(() => day.count()).toBe(21);
  await page.locator('[role=button]:not([aria-disabled=true])').and(day).last().click();
  await expect(seen(page, /^Gewählt: \w+, \d\d\.\d\d\./)).toBeVisible();
  await shot(page, 'kalender');
  await btn(page, /Weiter/).click();
  await expect(seen(page, 'Schritt 4 von 4')).toBeVisible();
  await shot(page, 'uebersicht');
  await btn(page, 'Änderungen speichern').click();
  await expect(page).toHaveURL(/customer\/order\//);
  await expect(seen(page, 'Bücherregal').first()).toBeVisible();
  await expect(btn(page, 'Anfrage bearbeiten')).toBeVisible();
  await shot(page, 'auftrag');
  expect(errors).toEqual([]);
});

test('Ähnlichen Transport erneut anfragen übernimmt Möbelart und Größe', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Rita', last: 'Nochmal', email: email('nochmal') });
  await verifyCustomer(page);
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await btn(page, 'Sofa').click();
  await fillRequest(page, 'Ecksofa');
  await publish(page);
  await tap(page, 'Ecksofa');
  await btn(page, 'Anfrage zurückziehen').click();
  await btn(page, /^Zurückziehen$/).click();
  await expect(seen(page, 'Anfrage zurückgezogen').first()).toBeVisible();
  await expect(seen(page, 'Was soll transportiert werden?').first()).toBeVisible(); // erst wieder auf der Startseite, dann weiter
  await orders(page);
  await btn(page, 'Vergangen').click();
  await seen(page, 'Ecksofa').last().click();
  await page.waitForURL(/customer\/order\//); // denselben Knopf gibt es auch in der Liste
  await page.waitForTimeout(600); // Seitenwechsel abwarten, sonst trifft der Klick die Liste, die gerade verschwindet
  await btn(page, 'Ähnlichen Transport erneut anfragen').click();
  await expect(seen(page, 'Schritt 1 von 4')).toBeVisible();
  const border = (name: string) => btn(page, name).evaluate(el => getComputedStyle(el).borderTopColor);
  await expect.poll(async () => (await border('Sofa')) !== (await border('Tisch'))).toBe(true); // Sofa ist markiert
  expect(await border('Stuhl')).toBe(await border('Tisch'));
  await expect(page.getByRole('button', { name: /^Größe/ }).filter({ visible: true }).last()).toContainText('Groß');
});

test('Kurier: Karte mit Strecke und Richtpreis, Preis eintippen, Rechtstext im Seitenverlauf, Navigation', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  const kunde = email('t2-kunde'), fahrer = email('t2-kurier');
  await open(page);
  await register(page, 'customer', { first: 'Karla', last: 'Kundin', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Kommode');
  await publish(page);
  await logout(page);
  await register(page, 'driver', { first: 'Kai', last: 'Kurier', email: fahrer });
  await onboardDriver(page);
  await goOnline(page);

  // N. Leiste: eine Reiterleiste, alle Einträge sind Reiter
  const bar = page.getByRole('tablist', { name: 'Hauptnavigation' }).filter({ visible: true }).last();
  await expect(bar.getByRole('tab')).toHaveCount(5);
  // H./I. ohne PLZ: alle Gebiete, kein Umschalter, der nichts tut
  await page.getByRole('tab', { name: /^Aufträge/ }).filter({ visible: true }).last().click();
  await expect(seen(page, 'Aufträge aus allen Gebieten')).toBeVisible();
  await expect(page.getByText(/Umkreis (von )?\d+ km/).filter({ visible: true })).toHaveCount(0);
  // 19. Karte
  await expect(seen(page, /Strecke \d+(,\d)? km/).first()).toBeVisible();
  await expect(seen(page, /^(Richtpreis \d+–\d+ €|Fahrtkosten ca\. )/).first()).toBeVisible();
  // Fahrzeit grob geschätzt, Sortierung nach Richtwert (Bestandsaufnahme P1-2)
  await expect(seen(page, /Fahrzeit ca\. \d+ (Min\.|Std\.)/).first()).toBeVisible();
  for (const label of ['Nächste zuerst', 'Frühestes Zeitfenster', 'Geringster Warenwert', 'Höchster Richtwert']) {
    await page.getByRole('button', { name: /^(Neueste zuerst|Nächste zuerst|Frühestes Zeitfenster|Geringster Warenwert)$/ }).filter({ visible: true }).first().click();
    await expect(page.getByRole('button', { name: label, exact: true }).filter({ visible: true })).toBeVisible();
  }
  await expect(seen(page, /^Kommode/).first()).toBeVisible();
  // Auftrag merken (P1-3): Herz auf der Auftragsseite, Liste unter „Gemerkt“
  await tap(page, /^Kommode/);
  await page.getByRole('button', { name: 'Auftrag merken' }).filter({ visible: true }).click();
  await expect(seen(page, 'Auftrag gemerkt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nicht mehr merken' }).filter({ visible: true })).toBeVisible();
  await back(page);
  await seen(page, 'Gemerkt').first().click();
  await expect(seen(page, 'Gemerkte Aufträge')).toBeVisible();
  await expect(seen(page, /^Kommode/).first()).toBeVisible();
  await shot(page, 'gemerkt');
  await seen(page, 'Offen').first().click();
  await shot(page, 'auftragsliste');

  // 17./18. Angebotsseite
  await tap(page, /^Kommode/);
  const price = page.getByLabel('Dein Preis in Euro').filter({ visible: true }).last();
  await expect(price).toBeVisible();
  const box = (await price.boundingBox())!;
  expect(box.y).toBeLessThan(page.viewportSize()!.height * 1.6); // nicht mehr ganz unten
  await shot(page, 'angebot');
  const send = btn(page, 'Angebot abgeben');
  await price.fill(''); await expect(send).toBeDisabled();
  await price.fill('27,30');
  await expect(seen(page, /Wir runden auf 50 Cent: 27,50\s€/)).toBeVisible();
  await price.blur(); await expect(price).toHaveValue('27,50');
  await btn(page, 'Mehr').click(); await expect(price).toHaveValue('28,00');
  await shot(page, 'preis');
  await send.click();
  await expect(seen(page, 'Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  // 15. Kurierseite nach der Buchung, 23. keine „0 Angebote“
  await login(page, kunde);
  await tap(page, 'Angebote vergleichen');
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page).toHaveURL(/customer\/order\//);
  await expect(page.getByRole('button', { name: 'Anfrage bearbeiten' }).filter({ visible: true })).toHaveCount(0);
  await back(page); await logout(page);
  await login(page, fahrer);
  await tap(page, 'Lieferfahrt');
  await btn(page, 'Navigation starten').click();
  await expect(btn(page, 'In Karten-App öffnen')).toBeVisible();
  await shot(page, 'navigation');
  await back(page);
  await expect(page.getByText(/· 0 Angebote/)).toHaveCount(0);

  // 25. Profil: kurze Liste, alles erreichbar
  await back(page).catch(() => {});
  await profile(page);
  await shot(page, 'profil-kurier');
  for (const [row, text] of [[/^Meine Angaben & Prüfung/, 'Verifizierung'], [/^Verfügbarkeit/, /feste/i], [/^Fahrzeug/, /Kennzeichen/]] as const) {
    await btn(page, row).click();
    await expect(seen(page, text).first()).toBeVisible();
    await back(page);
  }
  // K. Sitzung nennt Browser und System
  await btn(page, /Sicherheit/).click();
  await expect(seen(page, /(Chrome|Safari|Edge|Firefox) · (Linux|Android|iPhone|Windows|Mac)/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Registrierung zeigt alle Fehler auf einmal; schmales Handy; Hilfe mit einem Kontaktweg', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await btn(page, 'Konto erstellen').click();
  await fill(page, 'Vorname', 'Nina'); await fill(page, 'Nachname', '123');
  await fill(page, 'E-Mail-Adresse', 'keine-mail'); await fill(page, 'Telefonnummer', '12'); await fill(page, 'Passwort', 'kurz');
  await btn(page, 'Jetzt registrieren').click();
  for (const text of ['Bitte ohne Zahlen.', 'Bitte gib eine gültige E-Mail-Adresse ein.', /^Bitte gib eine gültige Handynummer ein/, 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.']) await expect(seen(page, text).first()).toBeVisible();
  await expect(page.getByLabel('Nachname', { exact: true }).filter({ visible: true }).last()).toBeInViewport(); // springt zum ersten Fehler
  await page.waitForTimeout(3000); // Logo vom ersten Start ist weg
  await shot(page, 'registrierung');
  await back(page);
  await register(page, 'customer', { first: 'Nina', last: 'Schmal', email: email('schmal') });
  await verifyCustomer(page);
  await shot(page, 'start-320');
  await btn(page, 'Einzelner Gegenstand').click();
  for (const label of ['Einzelner Gegenstand', 'Mehrere Gegenstände']) {
    const tile = page.getByRole('radio', { name: new RegExp(label) }).filter({ visible: true }).last();
    expect(await tile.evaluate(el => { // F. kein Text ragt aus der Kachel
      const r = el.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(el);
      return [...range.getClientRects()].every(c => c.right <= r.right + 0.5 && c.left >= r.left - 0.5 && c.bottom <= r.bottom + 0.5);
    }), label).toBe(true);
  }
  await shot(page, 'anfrage-320');
  for (const width of [360, 375, 384, 390, 412]) { // übliche Handybreiten: kein Umbruch mitten im Wort („Einzelner G-egenstand“, 25.12.2026)
    await page.setViewportSize({ width, height: 800 });
    for (const label of ['Einzelner Gegenstand', 'Mehrere Gegenstände']) {
      const tile = page.getByRole('radio', { name: new RegExp(label) }).filter({ visible: true }).last();
      await expect.poll(() => tile.evaluate(el => {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), broken: string[] = [];
        while (walk.nextNode()) for (const m of (walk.currentNode.textContent ?? '').matchAll(/[A-Za-zÄÖÜäöüß]+/g)) {
          const range = document.createRange(); range.setStart(walk.currentNode, m.index); range.setEnd(walk.currentNode, m.index + m[0].length);
          if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) broken.push(m[0]);
        }
        return broken;
      }), { message: `${label} bei ${width} px` }).toEqual([]);
    }
    await shot(page, `anfrage-${width}`);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await back(page);
  // J. ein Weg zum Support
  await profile(page);
  await tap(page, 'Hilfe & Support');
  await expect(page.getByRole('button', { name: /^Support-Assistent|^Support-Chat/ }).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Kontakt aufnehmen').click();
  await expect(btn(page, /^Support-Assistent/)).toBeVisible();
  await expect(btn(page, /^Support-Chat/)).toBeVisible();
  await shot(page, 'kontakt-320');
  expect(errors).toEqual([]);
});

test('Logo beim Laden: nur beim ersten Start auf diesem Gerät', async ({ page }) => {
  await page.goto('/');
  await expect(btn(page, 'Konto erstellen')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('bringmove.intro'))).toBe('1');
  const cover = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('div')].some(d => getComputedStyle(d).zIndex === '100' && d.getBoundingClientRect().height >= innerHeight));
  await expect.poll(cover).toBe(false); // das erste Mal läuft es und verschwindet
  await page.reload();
  await expect(btn(page, 'Konto erstellen')).toBeVisible();
  expect(await cover()).toBe(false); // danach liegt nichts mehr über der fertigen Seite
  await btn(page, 'Konto erstellen').click();
  await expect(seen(page, 'Werde Teil unserer Community').first()).toBeVisible();
});
