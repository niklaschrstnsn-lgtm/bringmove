import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, btn } from './helpers';

test('Fenster von unten: Die Abdunklung liegt in jedem Moment über dem ganzen Bildschirm', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Sofie', last: 'Schnell', email: email('kunde') });
  await verifyCustomer(page);
  await btn(page, 'Einzelnen Gegenstand').click();
  // Jeden Bildaufbau während des Öffnens mitschreiben: Lage der Abdunklung und des weißen Fensters
  await page.evaluate(() => {
    const w = window as any; w.frames_ = [];
    const step = () => {
      const o = document.querySelector('[data-testid="sheet-overlay"]');
      if (o) { const r = o.getBoundingClientRect(), s = o.nextElementSibling!.getBoundingClientRect(); w.frames_.push({ top: r.top, bottom: r.bottom, sheet: s.top, h: innerHeight }); }
      requestAnimationFrame(step);
    };
    step();
  });
  await btn(page, /^Größe/).click();
  await expect(page.getByText('Klein (z. B. Karton)').filter({ visible: true })).toBeVisible();
  await page.waitForTimeout(700);
  const frames = await page.evaluate(() => (window as any).frames_ as { top: number; bottom: number; sheet: number; h: number }[]);
  expect(frames.length).toBeGreaterThan(3);
  for (const f of frames) { expect(f.top).toBeLessThanOrEqual(0); expect(f.bottom).toBeGreaterThanOrEqual(f.h); }
  expect(frames[0].sheet).toBeGreaterThan(frames[frames.length - 1].sheet); // nur das Fenster bewegt sich
  // Tipp auf den Hintergrund schließt es wieder
  await page.mouse.click(200, 40);
  await expect(page.getByText('Klein (z. B. Karton)').filter({ visible: true })).toHaveCount(0);
});

test('Fenster von unten öffnet und schließt auch dann, wenn die Uhr des Geräts stehen bleibt', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+01:00'));
  await open(page);
  await register(page, 'customer', { first: 'Sofie', last: 'Schnell', email: email('kunde') });
  await verifyCustomer(page);
  await btn(page, 'Einzelnen Gegenstand').click();
  await btn(page, /^Größe/).click();
  const klein = page.getByText('Klein (z. B. Karton)').filter({ visible: true });
  await expect(klein.last()).toBeInViewport();
  await klein.last().click();
  await expect(page.getByTestId('sheet-overlay')).toHaveCount(0);
  await expect(btn(page, /^Größe/)).toContainText('Klein (z. B. Karton)');
});
