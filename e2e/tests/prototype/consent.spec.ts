/* Klicktests „KI-Einverständnis“ (Entscheidung des Eigentümers, 17.12.2026):
 * Die KI bucht nie selbst und sendet nur, was du freigibst – oder Standard-Rückfragen, die du selbst erlaubt hast.
 * Alles simuliert: Es bekommt niemand Echtes eine Nachricht. */
import { expect, test, type Page } from '@playwright/test';

const BASE = '/prototype/all-in-one';
const ROSE = 'Ich möchte meiner Mutter heute 20 rote Rosen schicken. Mein Budget beträgt 40 Euro.';
const AI_NOTE = 'mit Hilfe der BringMove-KI verfasst';
const ETA = 'Hallo! Kannst du mir kurz Bescheid geben, wann du ungefähr da bist? Danke!';

async function start(page: Page, path: string) {
  await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.setItem('bringmove.prototype.v1', JSON.stringify({ auto: false, createdAt: Date.now() })); sessionStorage.setItem('init', '1'); } });
  await page.goto(BASE + path);
}
const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first();
const mine = (page: Page) => page.getByLabel(/^Deine Nachricht an/);

/** Rosen liefern lassen und über den Buchungsknopf buchen – endet auf der Auftragsseite */
async function bookRoses(page: Page) {
  await page.goto(`${BASE}/assistant?q=${encodeURIComponent(ROSE)}`);
  await btn(page, 'Liefern lassen').click();
  await btn(page, /Lindenweg/).click();
  await btn(page, /Uhr|So schnell/).click();
  await btn(page, 'Ohne Grußkarte').click();
  await btn(page, /20 rote Rosen/).click();
  await expect(page.getByText('Von der KI vorbereitet')).toBeVisible();
  await expect(page.getByText(/Gebucht wird erst, wenn du tippst – ich buche nie selbst/)).toBeVisible();
  await btn(page, 'Zahlungspflichtig buchen (Test)').click();
  await expect(page.getByText('Nachrichten', { exact: true })).toBeVisible();
}
async function openAi(page: Page) { await page.goto(`${BASE}/ai`); await expect(page.getByText('Was die KI für dich getan hat')).toBeVisible(); }

let outside: string[] = [];
test.beforeEach(async ({ page }) => {
  outside = [];
  page.on('request', r => { const u = r.url(); if (!u.startsWith('http://localhost:4320/') || new URL(u).pathname.startsWith('/api') || u.includes('api.invalid')) outside.push(u); });
});
test.afterEach(() => { expect(outside, 'keine Anfragen an fremde Server').toEqual([]); });

test('Ohne Tippen wird nichts gesendet und nichts gebucht – gebucht wird nur über „Zahlungspflichtig buchen (Test)“', async ({ page }) => {
  await start(page, `/assistant?q=${encodeURIComponent(ROSE)}`);
  await btn(page, 'Liefern lassen').click();
  await btn(page, /Lindenweg/).click();
  await btn(page, /Uhr|So schnell/).click();
  await btn(page, 'Ohne Grußkarte').click();
  await btn(page, /20 rote Rosen/).click();
  await expect(page.getByRole('button', { name: 'Testbestellung abschließen' }).filter({ visible: true })).toHaveCount(0);
  // Vorbereitet, aber nicht gebucht: ohne Tippen gibt es keinen Auftrag
  await btn(page, 'Zurück zu den Angeboten').click();
  await page.goto(`${BASE}/orders`);
  await expect(page.getByText('Noch keine Aufträge')).toBeVisible();

  await bookRoses(page);
  await expect(page.getByText('Die KI würde nachfragen')).toBeVisible();
  await expect(page.getByText(`„${ETA}“`)).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(mine(page)).toHaveCount(0);
  await expect(page.getByText(AI_NOTE)).toHaveCount(0);
});

test('Bearbeiteter Entwurf geht genau so raus, mit KI-Hinweis, danach simulierte Antwort', async ({ page }) => {
  await start(page, '');
  await bookRoses(page);
  await btn(page, 'Bearbeiten').click();
  const field = page.getByLabel('Entwurf der KI – frei änderbar').filter({ visible: true });
  await expect(field).toHaveValue(ETA);
  await field.fill('Hallo! Bitte klingel zweimal, danke.');
  await btn(page, 'Senden (Test)').click();
  await expect(mine(page)).toHaveCount(1);
  await expect(mine(page)).toContainText('Hallo! Bitte klingel zweimal, danke.');
  await expect(mine(page)).toContainText(AI_NOTE);
  await expect(mine(page)).not.toContainText('automatisch gesendet');
  await expect(page.getByText('Passt, danke für die Nachricht!')).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('Die KI würde nachfragen')).toHaveCount(0);
});

test('Telefonnummer im Entwurf zeigt den Hinweis; „Verwerfen“ sendet nichts', async ({ page }) => {
  await start(page, '');
  await bookRoses(page);
  await btn(page, 'Nachricht mit KI vorbereiten').click();
  const field = page.getByLabel('Entwurf der KI – frei änderbar').filter({ visible: true });
  await expect(field).not.toHaveValue('');
  await expect(page.getByText(/Nichts geht raus, bevor du tippst/)).toBeVisible();
  await field.fill('Ruf mich an: 0151 2345678');
  await expect(page.getByText(/Im Entwurf erkannt: Telefonnummer/)).toBeVisible();
  // „Verwerfen“ im Entwurf (das Sheet liegt zuletzt im Dokument)
  await page.getByRole('button', { name: 'Verwerfen', exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText(/Im Entwurf erkannt/)).toHaveCount(0);
  await expect(page.getByText('Die KI würde nachfragen')).toBeVisible();
  // Vorschlag der KI verwerfen
  await btn(page, 'Verwerfen').click();
  await expect(page.getByText('Die KI würde nachfragen')).toHaveCount(0);
  await page.waitForTimeout(1800);
  await expect(mine(page)).toHaveCount(0);
});

test('Erlaubte Vorlage geht automatisch raus; nach dem Widerrufen fragt die KI wieder; Protokoll ohne Text; Zurücksetzen löscht alles', async ({ page }) => {
  await start(page, '');
  await openAi(page);
  await expect(page.getByText('Buchen ohne dich – nicht möglich')).toBeVisible();
  const eta = page.getByRole('switch', { name: 'Fahrer fragen, wann er ungefähr ankommt' }).filter({ visible: true });
  await expect(eta).toHaveAttribute('aria-checked', 'false');
  await eta.click();
  await expect(eta).toHaveAttribute('aria-checked', 'true');

  await bookRoses(page);
  await expect(mine(page)).toHaveCount(1, { timeout: 5000 });
  await expect(mine(page)).toContainText(ETA);
  await expect(mine(page)).toContainText('automatisch gesendet – von dir erlaubt');
  await expect(page.getByText('Die KI würde nachfragen')).toHaveCount(0);

  // Widerrufen → beim nächsten Auftrag fragt die KI wieder
  await openAi(page);
  await page.getByRole('switch', { name: 'Fahrer fragen, wann er ungefähr ankommt' }).filter({ visible: true }).click();
  await bookRoses(page);
  await expect(page.getByText('Die KI würde nachfragen')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(mine(page)).toHaveCount(0);

  // Protokoll: Einträge ja, Nachrichtentext nein
  await openAi(page);
  for (const l of ['Standard-Rückfrage erlaubt', 'Erlaubnis widerrufen', 'Standard-Rückfrage automatisch gesendet', 'Buchung vorbereitet – von dir bestätigt']) await expect(page.getByText(l).first()).toBeVisible();
  await expect(page.getByText(ETA)).toHaveCount(1); // nur die Vorlage in den Einstellungen, nicht im Protokoll
  await expect(page.getByText(`„${ETA}“`)).toHaveCount(1);

  // Zurücksetzen: Erlaubnis und Protokoll sind weg
  await eta.click();
  await expect(eta).toHaveAttribute('aria-checked', 'true');
  await page.goto(`${BASE}`);
  await btn(page, 'Prototyp-Menü').click();
  await btn(page, 'Demo zurücksetzen').click();
  await openAi(page);
  await expect(page.getByText('Noch nichts')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Fahrer fragen, wann er ungefähr ankommt' }).filter({ visible: true })).toHaveAttribute('aria-checked', 'false');
});
