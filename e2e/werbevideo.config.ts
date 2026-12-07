import { defineConfig } from '@playwright/test';

/* Nur für das Werbevideo: nimmt echte App-Bildschirme aus der Browser-Demo als Standbilder auf (Handy, 3-fach scharf).
 * Start: cd e2e && npx playwright test -c werbevideo.config.ts   → Bilder in marketing/werbevideo/clips/app/ (nicht im Repo) */
export default defineConfig({
  testDir: './werbevideo',
  globalSetup: './scripts/global-setup.mjs',
  timeout: 300_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4310', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', trace: 'off' },
  webServer: [{ command: 'node scripts/serve.mjs 4310', port: 4310, reuseExistingServer: true }],
});
