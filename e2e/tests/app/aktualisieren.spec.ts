/* Seiten aktualisieren sich von selbst und durch Ziehen nach unten (Wunsch Eigentümer 31.12.2026) */
import { test, expect, type Page } from '@playwright/test';
import { open, login, watchErrors } from './helpers.ts';
import { go, seen, setup, shot } from './abholung.ts';

test.use({ hasTouch: true });
/** Finger auf dem Text ansetzen und ziehen */
const drag = (page: Page, text: string, dx: number, dy: number, hold = false) => seen(page, text).evaluate(async (el, { dx, dy, hold }) => {
  const r = el.getBoundingClientRect(), x = r.x + 5, y = r.y + 5;
  const fire = (type: string, f: number) => { const t = new Touch({ identifier: 1, target: el, clientX: x + dx * f, clientY: y + dy * f }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
  fire('touchstart', 0); for (let i = 1; i <= 8; i++) { fire('touchmove', i / 8); await new Promise(z => setTimeout(z, 16)); }
  if (!hold) fire('touchend', 1);
}, { dx, dy, hold });

test('Ziehen lädt neu, Wischen zur Seite nicht; ohne Zutun kommt Neues von selbst', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page); const a = await setup(page);
  await login(page, a.driver); await expect(page.getByText('Abholung bestätigen').first()).toBeVisible();
  // „Verfügbarkeit“ hatte vorher keinen eigenen Takt
  await go(page, '/driver/availability'); await expect(page.getByText('Verfügbarkeit', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const count = () => page.evaluate(() => (globalThis as any).__hits ?? 0);
  await page.evaluate(() => { const d = (globalThis as any).BringMoveDemo, old = d.request; (globalThis as any).__hits = 0; d.request = (...x: any[]) => { if (String(x[1]).includes('/driver/availability')) (globalThis as any).__hits++; return old.apply(d, x); }; });
  const text = (await page.getByText(/Termine|Zeiten|jederzeit/i).filter({ visible: true }).first().textContent())!;
  await drag(page, text, 200, 20); await page.waitForTimeout(300); expect(await count()).toBe(0);
  await drag(page, text, 0, 60); await page.waitForTimeout(300); expect(await count()).toBe(0); // zu kurz
  await drag(page, text, 0, 220, true); await expect(page.getByLabel('Ziehen zum Aktualisieren').filter({ visible: true })).toBeVisible(); await shot(page, 'ziehen');
  await drag(page, text, 0, 220); await expect(page.getByLabel('Seite wird aktualisiert').filter({ visible: true })).toBeVisible();
  await expect.poll(count).toBe(1); await expect(page.getByLabel('Seite wird aktualisiert')).toHaveCount(0);
  await expect.poll(count, { timeout: 24_000 }).toBeGreaterThan(1); // von selbst
  expect(errors).toEqual([]);
});
