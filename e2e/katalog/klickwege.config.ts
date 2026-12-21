import { defineConfig } from '@playwright/test';

/* Klickwege der App (Browser-Demo, leere Datenbank, Testdaten). Start: cd e2e && E2E_SKIP_BUILD=1 npx playwright test -c katalog/klickwege.config.ts --trace off
 * Ergebnis: katalog-out/klickwege/ (Bilder + klickwege.jsonl), danach: node katalog/klickwege/bericht.mjs <Zielordner> */
const DEMO = 4310;
export default defineConfig({
  testDir: './klickwege',
  globalSetup: '../scripts/global-setup.mjs',
  timeout: 25 * 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: { trace: 'off', actionTimeout: 15_000, locale: 'de-DE', timezoneId: 'Europe/Berlin', deviceScaleFactor: 2, reducedMotion: 'reduce', baseURL: `http://localhost:${DEMO}`, viewport: { width: 390, height: 844 }, hasTouch: true },
  webServer: [{ command: `node ../scripts/serve.mjs ${DEMO}`, port: DEMO, reuseExistingServer: true }],
});
