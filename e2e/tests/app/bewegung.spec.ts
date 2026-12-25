/* Kleine Bewegungen an Knöpfen (Wunsch Eigentümer 25.12.2026): Schalter, Haken im Knopf, Wackeln, „Kopiert“, und nichts davon bei „Bewegung reduzieren“ */
import { test, expect, type Page } from '@playwright/test';
import { btn, email, open, register, watchErrors } from './helpers';

/** größter Ausschlag nach links oder rechts, solange beobachtet wird */
const watchShift = (page: Page) => page.evaluate(() => { const w = globalThis as any; w.__max = 0; const f = () => { for (const e of document.querySelectorAll('[data-testid="wackeln"]')) { const m = new DOMMatrix(getComputedStyle(e).transform); w.__max = Math.max(w.__max, Math.abs(m.m41)); } requestAnimationFrame(f); }; f(); });
async function wrongCode(page: Page) {
  const real = await page.getByText(/Dein Code ist \d{6}/).last().innerText(), code = real.match(/\d{6}/)![0], bad = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
  await page.getByLabel('6-stelliger Code').last().fill(bad); await btn(page, 'Bestätigen').click(); await expect(page.getByText(/Code (ist|stimmt)|falsch/i).last()).toBeVisible(); await page.waitForTimeout(450); return code;
}
for (const reduced of [false, true]) test(`Falscher SMS-Code: Feld ${reduced ? 'bleibt ruhig bei „Bewegung reduzieren“' : 'wackelt'}`, async ({ page }) => {
  const errors = watchErrors(page); if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('bw' + reduced) });
  await btn(page, /Code (per SMS )?senden/).click(); await watchShift(page); await wrongCode(page);
  const max = await page.evaluate(() => (globalThis as any).__max); if (reduced) expect(max).toBe(0); else expect(max).toBeGreaterThan(4); expect(errors).toEqual([]);
});
test('Haken im Knopf beim Speichern', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('bh') });
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click(); await btn(page, 'Konto und Einstellungen').click(); await btn(page, /Über mich/).click(); await page.getByRole('textbox').filter({ visible: true }).last().fill('Ich mag Möbel.'); await btn(page, 'Speichern').click();
  await expect(btn(page, 'Erledigt')).toBeVisible(); await expect(page.getByText('Gespeichert').last()).toBeVisible();
});
const shot = async (page: Page, name: string) => { if (process.env.KNOPF_SHOTS) await page.screenshot({ path: `${process.env.KNOPF_SHOTS}/${name}.png` }); };
const toDelete = async (page: Page) => { await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click(); await btn(page, 'Konto und Einstellungen').click(); await btn(page, 'Konto löschen').click(); await expect(page.getByText('Konto endgültig löschen?').last()).toBeVisible(); await page.waitForTimeout(400); };
test('Konto löschen: nur gedrückt halten, kurzes Antippen löscht nicht', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('bk') }); await toDelete(page);
  await btn(page, 'Konto löschen').click(); await page.waitForTimeout(600);
  await expect(page.getByText('Konto endgültig löschen?').last()).toBeVisible(); await expect(btn(page, 'Ohne Halten bestätigen')).toBeVisible(); // zweiter Weg
  const b = (await btn(page, 'Konto löschen').boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(650); await shot(page, 'halten');
  await expect(page.getByText('Konto endgültig löschen?').last()).toBeVisible(); await page.waitForTimeout(900); await page.mouse.up();
  await expect(btn(page, 'Konto erstellen')).toBeVisible();
});
test('Konto löschen bei „Bewegung reduzieren“: normaler Knopf', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page, { contact: false }); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('br') }); await toDelete(page);
  await expect(page.getByText('Zum Bestätigen gedrückt halten')).toHaveCount(0); await btn(page, 'Konto löschen').click(); await expect(btn(page, 'Konto erstellen')).toBeVisible();
});
for (const reduced of [false, true]) test(`Gruppe öffnen: ${reduced ? 'ohne Bewegung bei „Bewegung reduzieren“' : 'Karte wächst zur Seite und verschwindet wieder'}`, async ({ page }) => {
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('bg' + reduced) });
  await page.getByRole('tab', { name: 'Community' }).filter({ visible: true }).last().click(); await btn(page, 'Alle Gruppen ansehen').click(); await expect(btn(page, 'Gruppe Bessungen')).toBeVisible();
  await page.evaluate(() => { const w = globalThis as any; w.__grew = 0; new MutationObserver(() => { if (document.querySelector('[data-testid="waechst"]')) w.__grew = 1; }).observe(document.body, { childList: true, subtree: true }); });
  await btn(page, 'Gruppe Bessungen').click(); await expect(page.getByText('Nur für Mitglieder').filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByTestId('waechst')).toHaveCount(0); expect(await page.evaluate(() => (globalThis as any).__grew)).toBe(reduced ? 0 : 1);
});
test('Grauer Knopf sagt, was fehlt', async ({ page }) => {
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Kai', last: 'Kunde', email: email('bw2') });
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click(); await btn(page, 'Konto und Einstellungen').click(); await page.getByRole('button', { name: 'Passwort', exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Gib zuerst dein aktuelles Passwort ein.')).toBeVisible(); await expect(btn(page, 'Passwort speichern')).toBeDisabled(); if (process.env.KNOPF_SHOTS) await page.waitForTimeout(3500); await shot(page, 'grund');
});
