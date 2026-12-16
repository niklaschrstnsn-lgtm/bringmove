import { defineConfig } from '@playwright/test';

/* Klicktests nur für den isolierten All-in-One-Prototyp (demo/prototype-dist, Port 4320).
 * Vorher bauen: node demo/build-prototype.mjs (im Hauptordner). Start: npx playwright test -c prototype.config.ts --trace off */
const PORT = 4320;
export default defineConfig({
  testDir: './tests/prototype',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', screenshot: 'only-on-failure', locale: 'de-DE', timezoneId: 'Europe/Berlin', viewport: { width: 390, height: 844 }, hasTouch: true },
  webServer: [{ command: `node scripts/serve-prototype.mjs ${PORT}`, port: PORT, reuseExistingServer: true }],
});
