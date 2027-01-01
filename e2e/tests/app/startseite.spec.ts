import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, back, tap, logout, account } from './helpers';

// Startseiten nach dem Entwurf des Eigentümers (21.12.2026)
test('Kunde: Suchfeld der Startseite öffnet die Anfrage mit dem Gegenstand', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Stella', last: 'Start', email: email('start-kunde') });
  await verifyCustomer(page, '0151 44443334');
  await expect(page.getByText('Hallo Stella!').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Wie können wir dir helfen?').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Was brauchst du?').filter({ visible: true }).fill('Fahrrad blau');
  await btn(page, 'Los').click();
  await btn(page, 'Transport für „Fahrrad blau“ anfragen').click();
  await expect(page.getByLabel('Bezeichnung', { exact: false }).filter({ visible: true }).first()).toHaveValue('Fahrrad blau');
  await expect(page.getByText('Fahrrad & Sport').filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zurück', exact: true }).filter({ visible: true }).last().click();
  // Widerrufsbelehrung im Profil (Demo: als Entwurf gekennzeichnet) und Texte im Anfragen-Sheet
  await account(page);
  await tap(page, 'Widerrufsbelehrung');
  await expect(page.getByText(/Entwurf – noch nicht rechtlich geprüft/).filter({ visible: true })).toBeVisible();
  await back(page); await back(page);
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click();
  await expect(page.getByText(/Kuriere aus deiner Region holen es ab/).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kurier-Angebote durchstöbern' }).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kunde: Suchfeld – unbekannter Gegenstand, Text geht in die Anfrage', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Rosa', last: 'Start', email: email('start-rosen') });
  await verifyCustomer(page, '0151 44443335');
  await page.getByLabel('Was brauchst du?').filter({ visible: true }).fill('20 Rosen');
  await btn(page, 'Los').click();
  await btn(page, 'Transport für „20 Rosen“ anfragen').click();
  await expect(page.getByLabel('Bezeichnung', { exact: false }).filter({ visible: true }).first()).toHaveValue('20 Rosen');
  // Nichts Falsches vorausgewählt: Kategorie und Größe sind Pflicht
  await expect(page.getByText('Bitte wählen', { exact: true }).filter({ visible: true })).toHaveCount(1);
  for (const c of await page.getByRole('radio', { name: /^Kategorie / }).filter({ visible: true }).all()) await expect(c).not.toBeChecked();
  await btn(page, 'Weiter').click();
  await expect(page.getByText('Bitte wähle eine Kategorie.').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Bitte wähle eine Größe.').filter({ visible: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Kategorie Sonstiges' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /^Größe/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /^(Klein|S\b)/ }).filter({ visible: true }).first().click();
  await btn(page, 'Weiter').click();
  await expect(page.getByText('Abholung', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kunde: die eine Leiste – Transport, Notfall, Handwerker, Beispiele', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Leni', last: 'Leiste', email: email('start-leiste') });
  await verifyCustomer(page, '0151 44443337');
  const bar = page.getByLabel('Was brauchst du?').filter({ visible: true });
  const ask = async (t: string) => { await bar.fill(t); await btn(page, 'Los').click(); };
  // Das Beispiel im leeren Feld wird Buchstabe für Buchstabe geschrieben und wieder gelöscht: alle Zwischenstände mitschreiben
  await bar.evaluate(e => { const w = window as any; w.seen = []; new MutationObserver(() => w.seen.push(e.getAttribute('placeholder'))).observe(e, { attributes: true, attributeFilter: ['placeholder'] }); });
  await expect.poll(() => page.evaluate(() => (window as any).seen.join('|')), { timeout: 15000 }).toMatch(/Tra\|Tran\|Trans\|Transp/);
  await expect.poll(() => page.evaluate(() => (window as any).seen.join('|')), { timeout: 15000 }).toMatch(/Transp\|Trans\|Tran\|Tra/);
  await ask('Mein Vater ist gestürzt'); // Notfall: feste Antwort statt Anfrage
  await expect(page.getByText(/112/).filter({ visible: true }).first()).toBeVisible();
  await ask('Suche'); await expect(page.getByText('Wonach suchst du genau?').filter({ visible: true })).toBeVisible();
  // Gesagt wie im echten Leben: gesucht wird nur nach dem Gegenstand, nicht nach dem ganzen Satz (Meldung Eigentümer 01.01.2027)
  await ask('Ich hätte gerne ein Schlafsofa'); await expect(page.getByText('Zu „Schlafsofa“ finden wir gerade nichts.').filter({ visible: true })).toBeVisible();
  await ask('Kann jemand ein Regal aufbauen?'); // Helfer sind in der Demo zu: ehrlich sagen
  await expect(page.getByText(/Helfer und Handwerker vermitteln wir noch nicht/).filter({ visible: true })).toBeVisible();
  await ask('Die Schrift ist mir zu klein'); await expect(btn(page, 'Große, einfache Ansicht')).toBeVisible();
  await ask('Sofa'); // Wort allein: Treffer und der Weg zur Anfrage
  await expect(page.getByText(/Zu „Sofa“ finden wir gerade nichts/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Transport für „Sofa“ anfragen')).toBeVisible();
  await bar.fill('');
  await btn(page, 'Beispiele für deine Suche').click();
  await btn(page, 'Umzug nächste Woche').click(); // klar ein Transport: direkt die Anfrage
  await expect(page.getByLabel('Bezeichnung', { exact: false }).filter({ visible: true }).first()).toHaveValue('Umzug nächste Woche');
  expect(errors).toEqual([]);
});

test('Kunde: Liste „Transport anfragen“ öffnet dieselbe Anfrage, passend vorausgewählt', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Lina', last: 'Liste', email: email('start-liste') });
  await verifyCustomer(page, '0151 44443336');
  const radio = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true }).last();
  const step1 = () => expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click(); await step1();
  await expect(radio('Möbel')).toBeChecked();
  await back(page);
  await page.getByRole('button', { name: 'Mehrere Sachen', exact: true }).filter({ visible: true }).last().click(); await step1();
  await expect(radio('Mehrere Gegenstände in einem Transport')).toBeChecked();
  await expect(page.getByText('Gegenstand 2').filter({ visible: true })).toBeVisible();
  await back(page);
  // Einzeln: Kategorie wählt der Kunde selbst
  await btn(page, 'Einzelner Gegenstand').click(); await step1();
  await expect(radio('Einzelner Gegenstand')).toBeChecked();
  await expect(radio('Kategorie Möbel')).not.toBeChecked();
  await back(page);
  // Menü oben links: nur Wege zu Seiten, die es gibt
  await btn(page, 'Menü öffnen').click();
  await btn(page, 'Meine Aufträge').click();
  await expect(btn(page, 'Vergangen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kurier: Online-Schalter, Aufträge ansehen, Übersicht, Sicherheit', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Konrad', last: 'Kurier', email: email('start-kurier'), phone: '0151 11112244' });
  await onboardDriver(page, 'registered');
  await expect(page.getByText('Hallo Konrad!').filter({ visible: true }).first()).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Für Aufträge verfügbar' }).filter({ visible: true });
  await expect(sw).not.toBeChecked();
  // Offline: nur der Regler schaltet um, die Aufträge lassen sich trotzdem ansehen
  await expect(btn(page, 'Online gehen')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('kurier-offline.png') });
  await btn(page, 'Aufträge ansehen').click();
  await expect(page.getByText('Du bist offline. Geh online, um Angebote abzugeben.').filter({ visible: true })).toBeVisible();
  await tap(page, 'Start');
  await sw.click();
  await expect(page.getByText('Du bist für Aufträge verfügbar').filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('kurier-online.png') });
  await expect(page.getByLabel('Ø Bewertung: –').filter({ visible: true })).toBeVisible();
  // Sicherheit steht seit 26.12.2026 im Menü
  await btn(page, 'Menü öffnen').click(); await btn(page, 'Sicherheit und Vertrauen').click();
  await expect(page.getByText('Sicherheit', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await btn(page, 'Aufträge ansehen').click();
  await expect(page.getByText(/Transportaufträge/).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

// Live-Fehler vom 22.12.2026: Lag nach dem Abmelden eine versteckte Kopie der Seite im Stapel, fehlten die Verläufe und der Text
// auf den dunklen Videos war nicht lesbar. Deshalb keine SVG-Verläufe mit id mehr (components/Fade.tsx).
test('Gäste-Start: Verläufe hinter Text und Knöpfen bleiben auch nach dem Abmelden', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Vera', last: 'Verlauf', email: email('verlauf') });
  await verifyCustomer(page, '0151 44443336');
  await logout(page);
  await expect(btn(page, 'Konto erstellen')).toBeVisible();
  const fades = page.getByTestId('fade').filter({ visible: true });
  await expect(fades).toHaveCount(2);
  for (const f of await fades.all()) expect(await f.evaluate(e => getComputedStyle(e).backgroundImage)).toContain('linear-gradient');
  expect(await page.locator('linearGradient').count()).toBe(0);
  // Streifen unter der Seite (neuere Android-Browser) dunkelblau, auf anderen Seiten wieder hell
  const bg = () => page.evaluate(() => document.body.style.backgroundColor);
  expect(await bg()).toBe('rgb(8, 18, 63)');
  // Die Anmeldung hat seit 01.01.2027 denselben Hintergrund; auf der nächsten normalen Seite ist der Streifen wieder hell
  await btn(page, 'Anmelden').click();
  await expect(btn(page, 'Passwort vergessen?')).toBeVisible();
  expect(await bg()).toBe('rgb(8, 18, 63)');
  await btn(page, 'Passwort vergessen?').click();
  await expect.poll(bg).toBe('');
});

// Installierte Android-App: Der Bereich unter der Seite hat die feste Manifest-Farbe (weiß) – das Bild muss dort weiß auslaufen (Fehler vom 22.12.2026)
test('Gäste-Start als installierte Android-App läuft unten weiß aus', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 15) Chrome/143.0 Mobile Safari/537.36' });
    const real = window.matchMedia.bind(window);
    window.matchMedia = q => q.includes('display-mode: standalone') ? { ...real('all'), matches: true, media: q, addEventListener() {}, removeEventListener() {} } as MediaQueryList : real(q);
  });
  await open(page);
  const fades = page.getByTestId('fade').filter({ visible: true });
  await expect(fades).toHaveCount(2);
  expect(await fades.nth(1).evaluate(e => getComputedStyle(e).backgroundImage)).toMatch(/rgb\(255, 255, 255\) 100%\)$/);
  expect(await page.getByText('Du hast Fragen?').filter({ visible: true }).evaluate(e => getComputedStyle(e).color)).toBe('rgb(8, 18, 63)');
  expect(await page.evaluate(() => document.body.style.backgroundColor)).toBe('');
  await btn(page, 'Anmelden').click();
  await expect(page.getByText('Schön, dass du').filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('E-Mail').filter({ visible: true })).toBeVisible();
});

// Wunsch Eigentümer 22.12.2026: Hinweise verdecken nichts mehr und „Willkommen zurück“ entfällt
test('Hinweise stehen über der Leiste, ohne Inhalt zu verdecken, und lassen sich schließen', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Hanna', last: 'Hinweis', email: email('hinweis') });
  await verifyCustomer(page); // danach: „Alles bestätigt“
  const toast = page.getByTestId('toast').filter({ visible: true });
  await expect(toast).toHaveCount(1);
  const box = (await toast.boundingBox())!;
  // Oberhalb endet der scrollbare Inhalt, unterhalb beginnt Leiste bzw. Fußknopf
  const above = await toast.evaluate(e => e.previousElementSibling!.getBoundingClientRect().bottom);
  expect(above).toBeLessThanOrEqual(box.y + 1);
  await btn(page, 'Hinweis schließen').click();
  await expect(toast).toHaveCount(0);
});
