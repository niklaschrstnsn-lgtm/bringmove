import { defineConfig } from '@playwright/test';

/* Klicktests: App (Browser-Demo, Handy 390 px) und Support-Konsole (echter Server mit leerer Datenbank).
 * Start: cd e2e && npm install && npm run e2e   (baut vorher die Demo; E2E_SKIP_BUILD=1 überspringt den Build) */
const DEMO = 4310, CONSOLE = 4311;
export default defineConfig({
  testDir: './tests',
  globalSetup: './scripts/global-setup.mjs',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { trace: 'off', screenshot: 'only-on-failure', locale: 'de-DE', timezoneId: 'Europe/Berlin' },
  projects: [
    { name: 'app', testDir: './tests/app', use: { baseURL: `http://localhost:${DEMO}`, viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'konsole', testDir: './tests/console', testIgnore: /(system|cockpit|schalter)\.spec/, use: { baseURL: `http://localhost:${CONSOLE}`, viewport: { width: 1360, height: 900 } } },
    // Pausieren kurz ein ganzes Gebiet auf dem gemeinsamen Testserver – laufen deshalb nacheinander und erst, wenn die anderen Konsolentests fertig sind
    { name: 'konsole-allein', testDir: './tests/console', testMatch: /(system|cockpit|schalter)\.spec/, workers: 1, dependencies: ['konsole'], use: { baseURL: `http://localhost:${CONSOLE}`, viewport: { width: 1360, height: 900 } } },
  ],
  webServer: [
    { command: `node scripts/serve.mjs ${DEMO}`, port: DEMO, reuseExistingServer: !process.env.CI },
    {
      // Backend mit frischer Datenbank in e2e/.tmp; Inhaber-Konto für die Konsole wird beim Start angelegt
      command: `node scripts/console-server.mjs ${CONSOLE}`, port: CONSOLE, reuseExistingServer: false, timeout: 60_000,
    },
  ],
});
