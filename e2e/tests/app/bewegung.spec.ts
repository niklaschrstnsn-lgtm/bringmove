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
