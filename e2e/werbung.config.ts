import { defineConfig } from '@playwright/test';

/* Nur für Werbe-Screenshots: füllt die Browser-Demo mit Beispieldaten (erfundene Personen, Bilder aus website/src/assets/img)
 * und nimmt die wichtigsten Bildschirme auf (Handy, 3-fach scharf).
 * Start: cd e2e && npx playwright test -c werbung.config.ts   → Bilder in marketing/screenshots/ (nicht im Repo) */
export default defineConfig({
  testDir: './werbung',
  globalSetup: './scripts/global-setup.mjs',
  timeout: 600_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4310', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', trace: 'off', reducedMotion: 'reduce', screenshot: 'only-on-failure', actionTimeout: 15_000 },
  webServer: [{ command: 'node scripts/serve.mjs 4310', port: 4310, reuseExistingServer: true }],
});
