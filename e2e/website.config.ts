import { defineConfig } from '@playwright/test';

/* App-Bilder für die Website: echte Bildschirme aus der Browser-Demo mit Beispieldaten, im Handyrahmen als WebP.
 * Start: node demo/build.mjs && cd e2e && npx playwright test -c website.config.ts → website/src/assets/img/app/
 * Danach die Vorschaubilder für Links neu: cd website && npm run images */
export default defineConfig({
  testDir: './website', timeout: 200_000, expect: { timeout: 15_000 }, reporter: [['list']], fullyParallel: true, workers: 2,
  outputDir: './test-results/website',
  use: { baseURL: 'http://localhost:4310', viewport: { width: 430, height: 896 }, deviceScaleFactor: 2, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', trace: 'off' },
  webServer: [{ command: 'node scripts/serve.mjs 4310', port: 4310, reuseExistingServer: true }],
});
