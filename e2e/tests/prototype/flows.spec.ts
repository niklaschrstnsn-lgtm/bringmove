/* Klicktests für den All-in-One-Prototyp: Rosen mit Selbstabholung, Meinung ändern, Projekt mit Matching in beide Richtungen,
 * Bestätigungspflicht, Status-Etiketten – und dass der Prototyp selbst keine Anfragen an fremde Server stellt.
 * Achtung: In dieser Testumgebung gibt es kein `window.claude`. Claude (Verstehen), Diktat und Vorlesen laufen hier
 * also gar nicht – diese Prüfung sagt nichts darüber, was im Claude-Artifact an Claude übertragen wird
 * (siehe docs/PROTOTYP_ALL_IN_ONE.md, „Welche Daten wohin gehen“). */
import { expect, test, type Page } from '@playwright/test';

const BASE = '/prototype/all-in-one';
const ROSE = 'Ich möchte meiner Mutter heute 20 rote Rosen schicken. Mein Budget beträgt 40 Euro.';

/** Startzustand: Automatik an oder aus (Standard: aus, damit jeder Schritt geklickt wird) */
async function start(page: Page, path: string, auto = false) {
  await page.addInitScript(a => { if (!sessionStorage.getItem('init')) { localStorage.setItem('bringmove.prototype.v1', JSON.stringify({ auto: a, createdAt: Date.now() })); sessionStorage.setItem('init', '1'); } }, auto);
  await page.goto(BASE + path);
}
const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first();

/** Nachbildung der Claude-Seite (nur im Test): zeichnet auf, was an Claude ginge – es wird nichts übertragen */
async function fakeClaude(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__sent = []; w.__started = 0; w.__spoken = [];
    w.claude = {
      use: async (cap: string) => {
        if (cap === 'sample') return { json: async (prompt: string) => { w.__sent.push(prompt); return null; } };
        if (cap === 'dictation') return { onPartial() {}, onFinal() {}, onState() {}, start: async () => { w.__started++; }, stop: async () => {} };
        if (cap === 'tts') return { speak: async (t: string) => { w.__spoken.push(t); }, stop() {} };
        return null;
      },
    };
  });
}
const sent = (page: Page) => page.evaluate(() => (window as any).__sent as string[]);

let outside: string[] = [];
test.beforeEach(async ({ page }) => {
  outside = [];
  page.on('request', r => { const u = r.url(); if (!u.startsWith('http://localhost:4320/') || new URL(u).pathname.startsWith('/api') || u.includes('api.invalid')) outside.push(u); });
});
test.afterEach(() => { expect(outside, 'keine Anfragen an fremde Server, /api oder api.invalid (ohne Claude/Diktat, die hier nicht verfügbar sind)').toEqual([]); });

test('Rosen: KI fragt nach Selbstabholung, dann ohne Fahrer und erst nach Bestätigung bestellt', async ({ page }) => {
  await start(page, `/assistant?q=${encodeURIComponent(ROSE)}`);
  await expect(page.getByText('Ich habe kurz nachgedacht').first()).toBeVisible();
  await expect(page.getByText(/selbst abholen.*oder soll ihn ein Fahrer liefern/)).toBeVisible();
  await btn(page, /^Ich hole selbst ab$/).click();
  await expect(page.getByText('Wann möchtest du den Strauß abholen?')).toBeVisible();
  await btn(page, /Uhr|So schnell/).click();
  await btn(page, 'Ohne Grußkarte').click();
  await expect(page.getByText(/ich schicke also keinen Fahrer los/)).toBeVisible();
  const offer = btn(page, /20 rote Rosen, klassisch gebunden/);
  await offer.click();
  await expect(page.getByText('Bestellung prüfen')).toBeVisible();
  await expect(page.getByText(/Du holst selbst bei/).first()).toBeVisible();
  // ohne Bestätigung gibt es keine Bestellung
  await btn(page, 'Zurück zu den Angeboten').click();
  await page.goto(`${BASE}/orders`);
  await expect(page.getByText('Noch keine Aufträge')).toBeVisible();
});

test('Rosen: frei getippt liefern lassen und danach umentscheiden', async ({ page }) => {
  await start(page, `/assistant?q=${encodeURIComponent(ROSE)}`);
  const box = page.getByLabel('Nachricht an den Assistenten');
  await expect(page.getByText(/oder soll ihn ein Fahrer liefern/)).toBeVisible();
  await box.fill('lass sie lieber von einem Fahrer liefern'); await box.press('Enter');
  await expect(page.getByText(/Wohin sollen die Blumen geliefert werden/)).toBeVisible();
  await box.fill('Lindenweg 8, 64285 Darmstadt'); await box.press('Enter');
  await btn(page, /Uhr|So schnell/).click();
  await btn(page, 'Ohne Grußkarte').click();
  await expect(page.getByText(/Beispiel-Fahrer passen zu deinem Wunschtermin \(simuliert – niemand wurde angefragt\)/)).toBeVisible();
  await expect(page.getByText(/können heute liefern/)).toHaveCount(0);
  await box.fill('doch lieber selbst abholen'); await box.press('Enter');
  await expect(page.getByText(/ich passe das an \(Übergabe: Ich hole selbst ab\)/)).toBeVisible();
  await expect(page.getByText(/ich schicke also keinen Fahrer los/)).toBeVisible();
});

test('Rosen-Bestellung: Beteiligte reagieren automatisch und schreiben', async ({ page }) => {
  await start(page, `/assistant?q=${encodeURIComponent(ROSE)}`, true);
  await btn(page, 'Liefern lassen').click();
  await btn(page, /Lindenweg/).click();
  await btn(page, /Uhr|So schnell/).click();
  await btn(page, 'Ohne Grußkarte').click();
  await btn(page, /20 rote Rosen/).click();
  await btn(page, 'Testbestellung abschließen').click();
  await expect(page.getByText('Nachrichten', { exact: true })).toBeVisible();
  await expect(page.getByText(/Es wurde niemand benachrichtigt, nichts bestellt und nichts bezahlt/)).toBeVisible();
  await expect(page.getByText('Testbeleg – keine Zahlung, kein Vertrag')).toBeVisible();
  await expect(page.getByText(/Wir legen sofort los/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/übernehme die Lieferung/)).toBeVisible({ timeout: 15_000 });
});

test('Projekt Kaufen – Liefern – Aufbauen: Einladungen, eigene Wahl, ein Bestätigen, getrennte Verträge', async ({ page }) => {
  await start(page, '/project/new', true);
  await btn(page, 'Beispieladresse einsetzen').click();
  await btn(page, 'BringMove sucht für dich').click();
  await expect(page.getByText('Dein Projekt')).toBeVisible();
  const offers = page.getByRole('button', { name: /^Angebot von .* wählen$/ }).filter({ visible: true });
  await expect.poll(() => offers.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(4);
  await expect(page.getByText('Simuliert (automatisch)').first()).toBeVisible();
  const book = btn(page, /Wähle je Teil ein Angebot/);
  await expect(book).toBeDisabled();
  await btn(page, /Angebot von Sven T\. wählen/).click();
  await btn(page, /Angebot von Montage Becker wählen/).click();
  await btn(page, /Prüfen und buchen/).click();
  await expect(page.getByText(/Vertrag 1: Kauf mit Daniel/i)).toBeVisible();
  await expect(page.getByText(/Vertrag 2: Transport mit Sven T\./i)).toBeVisible();
  await expect(page.getByText(/Vertrag 3: Aufbau mit Montage Becker/i)).toBeVisible();
  // Montage-Gebühr: eigene Zeile ohne Betrag, keine 12 % in der Kundensicht
  await expect(page.getByText('noch nicht festgelegt').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/12 %/).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Zahlungspflichtig buchen (Test)').click();
  await expect(page.getByText('Testbelege je Teil')).toBeVisible();
  await expect(page.getByText('Testbeleg – keine Zahlung, kein Vertrag')).toHaveCount(3);
  // Protokoll: aussortierte Anbieter mit Grund (nur für das Team)
  await btn(page, /Warum diese Anbieter/).click();
  await expect(page.getByText(/✗ Kemal/).first()).toBeVisible();
});

test('Anbieter: Einladung bekommen, selbst Angebot senden oder mit Grund absagen', async ({ page }) => {
  await start(page, '/project/new');
  await btn(page, 'Beispieladresse einsetzen').click();
  await btn(page, 'BringMove sucht für dich').click();
  await expect(page.getByText('Dein Projekt')).toBeVisible();
  const projectUrl = page.url();
  await page.goto(`${BASE}/provider`);
  await btn(page, 'Als Montage Becker ansehen').click();
  await expect(page.getByText('Einladungen', { exact: true })).toBeVisible();
  await expect(page.getByText(/Preis nach deiner eigenen Preisregel/)).toBeVisible();
  await btn(page, 'Angebot senden').click();
  await expect(page.getByText(/BringMove-Gebühr für Montage ist noch nicht festgelegt/)).toBeVisible();
  await btn(page, 'Angebot senden (Test)').click();
  await expect(page.getByText(/Dein Angebot: 105,00\s€ · Test – von dir abgegeben, niemand wurde benachrichtigt/)).toBeVisible();
  await btn(page, /Als Kraus/).click();
  await btn(page, 'Kein Interesse').click();
  await btn(page, 'Preis passt nicht').click();
  await expect(page.getByText('Abgesagt')).toBeVisible();
  // Die Kundin sieht das selbst abgegebene Angebot als Test gekennzeichnet
  await page.goto(projectUrl);
  await expect(page.getByText('Test – von dir als Anbieter abgegeben')).toBeVisible();
});

test('Status-Etiketten trennen Marktstart, später und Zielbild', async ({ page }) => {
  await start(page, '/explore');
  await expect(page.getByText('Marktstart Darmstadt').first()).toBeVisible();
  await expect(page.getByText('später').first()).toBeVisible();
  await expect(page.getByText('Zielbild').first()).toBeVisible();
  await page.goto(`${BASE}/senior`);
  await expect(page.getByRole('switch', { name: 'Spracheingabe erlauben' })).toBeVisible();
  await expect(page.getByText(/^Standardmäßig aus\./)).toBeVisible();
  await expect(page.getByText('Bezahlen ✗')).toBeVisible();
});

test('KI erst nach Zustimmung: ohne Ja nichts an Claude, Adresse und Grußkarte nie, Widerruf wirkt', async ({ page }) => {
  await fakeClaude(page);
  await start(page, '/assistant');
  const box = page.getByLabel('Nachricht an den Assistenten');
  await expect(page.getByText('Darf Claude deine Sätze verstehen?')).toBeVisible();
  await box.fill(ROSE); await box.press('Enter');
  await expect(page.getByText(/oder soll ihn ein Fahrer liefern/)).toBeVisible();
  expect(await sent(page)).toHaveLength(0);
  await btn(page, 'Ja, Claude verwenden').click();
  await expect(page.getByText('Darf Claude deine Sätze verstehen?')).toHaveCount(0);
  await box.fill('lass sie lieber von einem Fahrer liefern'); await box.press('Enter');
  await expect(page.getByText(/Wohin sollen die Blumen geliefert werden/)).toBeVisible();
  expect(await sent(page)).toHaveLength(1);
  // Antwort auf die Adressfrage und der Grußkartentext bleiben lokal
  await box.fill('Lindenweg 8, 64285 Darmstadt'); await box.press('Enter');
  await btn(page, /Uhr|So schnell/).click();
  await box.fill('Alles Liebe, Mama! Bis Sonntag'); await box.press('Enter');
  await expect(page.getByText(/Beispiel-Fahrer passen/)).toBeVisible();
  expect(await sent(page)).toHaveLength(1);
  await box.fill('doch lieber selbst abholen'); await box.press('Enter');
  await expect(page.getByText(/ich passe das an/)).toBeVisible();
  const prompts = await sent(page);
  expect(prompts).toHaveLength(2);
  expect(prompts.join('\n')).not.toMatch(/Lindenweg|64285|Alles Liebe/);
  expect(prompts[1]).toContain('[angegeben]');
  // Widerruf im Menü „Datenschutz & KI“
  await page.goto(`${BASE}/`);
  await btn(page, 'Prototyp-Menü').click();
  await page.getByRole('switch', { name: 'Claude darf meine Sätze verstehen' }).filter({ visible: true }).click();
  await page.goto(`${BASE}/assistant`);
  await expect(page.getByText('Darf Claude deine Sätze verstehen?')).toHaveCount(0);
  await box.fill('Ich brauche einen Transport für ein Sofa'); await box.press('Enter');
  await expect(page.getByText(/Sofa|Transport/).last()).toBeVisible();
  expect(await sent(page)).toHaveLength(0);
});

test('Spracheingabe erst nach Zustimmung; Nein blendet alle Mikrofone aus, Menü schaltet sie wieder ein', async ({ page }) => {
  await fakeClaude(page);
  await start(page, '/');
  await btn(page, 'Sprechen').click();
  await expect(page.getByText('Spracheingabe nutzen?')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__started)).toBe(0);
  await btn(page, 'Nein, lieber tippen').click();
  await expect(page.getByRole('button', { name: 'Sprechen' }).filter({ visible: true })).toHaveCount(0);
  await page.goto(`${BASE}/assistant`);
  await expect(page.getByRole('button', { name: 'Sprechen' }).filter({ visible: true })).toHaveCount(0);
  await page.goto(`${BASE}/`);
  await btn(page, 'Prototyp-Menü').click();
  await page.getByRole('switch', { name: 'Spracheingabe und Vorlesen' }).filter({ visible: true }).click();
  await btn(page, 'Schließen').click();
  await btn(page, 'Sprechen').click();
  expect(await page.evaluate(() => (window as any).__started)).toBe(1);
});
