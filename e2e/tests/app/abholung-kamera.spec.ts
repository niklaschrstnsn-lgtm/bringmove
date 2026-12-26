/* Android im Browser: Die App nimmt Fotos selbst auf (CameraHost.web.tsx), damit das Handy die Seite nicht beendet. Mit Testbild statt echter Kamera. */
import { test, expect, devices } from '@playwright/test';
import { open, login, btn, watchErrors, withPhoto } from './helpers.ts';
import { seen, setup, shot, toPickup } from './abholung.ts';

test.use({ userAgent: devices['Pixel 7'].userAgent, permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

test('Foto direkt in der App: aufnehmen, neu aufnehmen, verwenden', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page); const a = await setup(page);
  await login(page, a.driver); await toPickup(page, a.id);
  let left = false; page.on('filechooser', () => { left = true; });
  await btn(page, 'Foto Gegenstand gesamt').click();
  await expect(btn(page, 'Auslösen')).toBeEnabled(); await shot(page, '5-kamera');
  await btn(page, 'Auslösen').click(); await expect(btn(page, 'Foto verwenden')).toBeVisible(); await shot(page, '6-foto');
  await btn(page, 'Neu aufnehmen').click(); await expect(btn(page, 'Auslösen')).toBeEnabled();
  await btn(page, 'Auslösen').click(); await btn(page, 'Foto verwenden').click();
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(1); await shot(page, '7-ein-foto');
  // Schließen lässt alles, wie es war
  await btn(page, 'Foto Zustand / Details').click(); await btn(page, 'Kamera schließen').click();
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(1);
  expect(left).toBe(false); expect(errors).toEqual([]);
});
test('Kamera geht nicht auf: Kamera-App oder vorhandenes Foto', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('nein', 'NotAllowedError')); });
  await open(page); const a = await setup(page);
  await login(page, a.driver); await toPickup(page, a.id);
  await btn(page, 'Foto Gegenstand gesamt').click(); await expect(seen(page, /Die Kamera ist für BringMove nicht erlaubt/)).toBeVisible(); await shot(page, '8-gesperrt');
  await withPhoto(page, () => btn(page, 'Kamera-App öffnen').click());
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(1);
});
