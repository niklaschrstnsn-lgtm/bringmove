/* Design auswählen (Wunsch Eigentümer 26.12.2026): antippen ändert sofort, „Übernehmen“ speichert am Konto, Verlassen ohne Übernehmen setzt zurück */
import { test, expect, type Page } from '@playwright/test';
import { account, back, btn, email, logout, open, register, watchErrors } from './helpers';

const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true }).last();
const scheme = (page: Page) => page.evaluate(() => document.documentElement.style.colorScheme);
const bg = (page: Page, name: string | RegExp) => btn(page, name).evaluate(e => getComputedStyle(e).backgroundColor);

test('Design: Vorschau, zurück ohne Übernehmen, Übernehmen, Neustart, Abmelden', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Dana', last: 'Design', email: email('design') });
  await account(page); await btn(page, /^Design/).click();
  await expect(pick(page, 'Blau')).toBeChecked(); await expect(btn(page, '„Blau“ ist eingestellt')).toBeDisabled();

  // Antippen wirkt sofort, auch mehrmals
  await pick(page, 'Dunkel').click(); await expect(pick(page, 'Dunkel')).toBeChecked(); await expect.poll(() => scheme(page)).toBe('dark');
  await expect.poll(() => bg(page, '„Dunkel“ übernehmen')).toBe('rgb(47, 99, 230)');
  await pick(page, 'Grün').click(); await expect.poll(() => bg(page, '„Grün“ übernehmen')).toBe('rgb(11, 122, 85)'); await expect.poll(() => scheme(page)).toBe('light');
  await btn(page, 'Zurück zu meinem Design').click(); await expect(pick(page, 'Blau')).toBeChecked();

  // Verlassen ohne Übernehmen: alles wie vorher
  await pick(page, 'Dunkel').click(); await expect.poll(() => scheme(page)).toBe('dark'); await back(page); await expect.poll(() => scheme(page)).toBe('light');

  // Übernehmen bleibt, auch nach dem Neuladen
  await btn(page, /^Design/).click(); await pick(page, 'Dunkel').click(); await btn(page, '„Dunkel“ übernehmen').click();
  await expect(page.getByText('Design „Dunkel“ übernommen').filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(600); // die Demo speichert mit kurzer Verzögerung
  await page.goto('/'); await expect(page.getByText('Hallo Dana!').filter({ visible: true }).last()).toBeVisible(); await expect.poll(() => scheme(page)).toBe('dark');

  // Abgemeldet gilt wieder Blau
  await logout(page); await expect.poll(() => scheme(page)).toBe('light');
  expect(errors).toEqual([]);
});

test('Glas: Die untere Leiste schwebt durchsichtig über der Seite, nichts bleibt darunter verdeckt', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Gina', last: 'Glas', email: email('glas') });
  await account(page); await btn(page, /^Design/).click(); await pick(page, 'Glas').click(); await btn(page, '„Glas“ übernehmen').click();
  await expect(page.getByText('Design „Glas“ übernommen').filter({ visible: true }).first()).toBeVisible(); await back(page);
  const bar = page.getByRole('tablist', { name: 'Hauptnavigation' }).filter({ visible: true }).last(), frame = bar.locator('xpath=..');
  expect(await frame.evaluate(e => { const s = getComputedStyle(e); return [s.position, s.backdropFilter.includes('blur')]; })).toEqual(['absolute', true]);
  // ganz nach unten: Der letzte Eintrag steht über der Leiste
  await page.setViewportSize({ width: 390, height: 600 }); const last = btn(page, 'Hilfe & Support'); await last.scrollIntoViewIfNeeded(); await page.mouse.move(200, 400); await page.mouse.wheel(0, 9000); await page.waitForTimeout(400);
  const a = (await last.boundingBox())!, b = (await frame.boundingBox())!; expect(a.y + a.height).toBeLessThanOrEqual(b.y);
  if (process.env.DESIGN_SHOTS) await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/glas-unten.png` });
  await page.getByRole('tab', { name: 'Start' }).filter({ visible: true }).click(); await page.waitForTimeout(500);
  if (process.env.DESIGN_SHOTS) await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/glas-start.png` });
});

test('Blau: Die untere Leiste ist ebenso rund und schwebt, der letzte Eintrag bleibt darüber', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Bea', last: 'Blau', email: email('rund') }); await account(page); await back(page);
  const frame = page.getByRole('tablist', { name: 'Hauptnavigation' }).filter({ visible: true }).last().locator('xpath=..');
  expect(await frame.evaluate(e => { const s = getComputedStyle(e); return [s.position, s.borderTopLeftRadius, s.backdropFilter.includes('blur')]; })).toEqual(['absolute', '32px', true]);
  await page.setViewportSize({ width: 390, height: 600 }); const last = btn(page, 'Hilfe & Support'); await last.scrollIntoViewIfNeeded(); await page.mouse.move(200, 400); await page.mouse.wheel(0, 9000); await page.waitForTimeout(400);
  const a = (await last.boundingBox())!, b = (await frame.boundingBox())!; expect(a.y + a.height).toBeLessThanOrEqual(b.y);
});

test('Untere Leiste: Der helle Fleck gleitet zum aktiven Punkt, wischen über die Leiste öffnet den Punkt darunter', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Wanda', last: 'Wisch', email: email('wisch') });
  const tab = (name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true }).last(), spot = page.getByTestId('leiste-fleck').filter({ visible: true }).last();
  const mid = async (l: ReturnType<typeof tab>) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const under = async (name: string | RegExp) => expect.poll(async () => Math.abs((await mid(spot)).x - (await mid(tab(name))).x)).toBeLessThan(9);
  const drag = async (from: string | RegExp, to: string | RegExp, up = 0) => {
    const a = await mid(tab(from)), b = await mid(tab(to)); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 }); if (up) await page.mouse.move(b.x, b.y - up, { steps: 6 });
    if (process.env.DESIGN_SHOTS && !up) await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/wischen.png` }); await page.mouse.up();
  };
  await under('Start'); await tab('Community').click(); await expect(tab('Community')).toHaveAttribute('aria-selected', 'true'); await under('Community');
  if (process.env.DESIGN_SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/fleck.png` }); }
  await drag('Community', 'Profil'); await expect(tab('Profil')).toHaveAttribute('aria-selected', 'true'); await expect(btn(page, 'Konto und Einstellungen')).toBeVisible(); await under('Profil');
  // weit nach oben gezogen: abgebrochen
  await drag('Profil', 'Start', 200); await under('Profil'); await expect(tab('Profil')).toHaveAttribute('aria-selected', 'true');
  // auf dem Plus loslassen öffnet die Auswahl, der Fleck geht zurück
  await page.waitForTimeout(400); await drag('Profil', /^Anfragen:/); await expect(page.getByText('Was möchtest du machen?').filter({ visible: true }).last()).toBeVisible(); await under('Profil');
});

test('Menü erklärt, wie BringMove im ganzen Bildschirm öffnet', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' })); // nur im Handy-Browser zu sehen
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Volker', last: 'Voll', email: email('voll') });
  // Karte auf der Startseite: Anleitung öffnen, wegtippen
  const card = page.getByText('BringMove aufs Handy holen').filter({ visible: true });
  await btn(page, 'So geht’s').scrollIntoViewIfNeeded(); if (process.env.DESIGN_SHOTS) await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/karte.png` });
  await btn(page, 'So geht’s').click(); await expect(page.getByText(/Öffne BringMove ab jetzt über das Symbol/).filter({ visible: true }).last()).toBeVisible(); await btn(page, 'Verstanden').click();
  await btn(page, 'Hinweis zum Installieren schließen').click(); await expect(card).toHaveCount(0);
  await btn(page, 'Menü öffnen').click(); await btn(page, 'Ganzer Bildschirm').click(); await expect(page.getByText(/Öffne BringMove ab jetzt über das Symbol/).filter({ visible: true }).last()).toBeVisible();
  await page.waitForTimeout(400); if (process.env.DESIGN_SHOTS) await page.screenshot({ path: `${process.env.DESIGN_SHOTS}/voll.png` }); await btn(page, 'Verstanden').click(); await expect(page.getByText(/Öffne BringMove ab jetzt/).filter({ visible: true })).toHaveCount(0);
});
