import { defineConfig } from '@playwright/test';

/* Seitenrundgang für die App-Prüfung: nimmt jede Route der App (Browser-Demo, Backend im Browser, leere Datenbank)
 * und jede Ansicht der Support-Konsole (echter Server mit frischer Datenbank) auf. Keine echten Daten, keine echten Dienste.
 * Start: cd e2e && npx playwright test -c katalog.config.ts --trace off   (E2E_SKIP_BUILD=1 nutzt eine fertige Demo)
 * Ergebnis: e2e/katalog-out/ (Bilder + rundgang.jsonl), danach: node katalog/bericht.mjs → docs/pruefung/ */
const DEMO = 4310, CONSOLE = 4311;
export default defineConfig({
  testDir: './katalog/rundgang',
  globalSetup: './scripts/global-setup.mjs',
  timeout: 20 * 60_000,
  expect: { timeout: 15_000 },
  workers: 2,
  reporter: [['list']],
  use: { trace: 'off', actionTimeout: 15_000, locale: 'de-DE', timezoneId: 'Europe/Berlin', deviceScaleFactor: 2, reducedMotion: 'reduce' },
  projects: [
    { name: 'rundgang-app', testMatch: 'app.spec.ts', use: { baseURL: `http://localhost:${DEMO}`, viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'rundgang-konsole', testMatch: 'konsole.spec.ts', use: { baseURL: `http://localhost:${CONSOLE}`, viewport: { width: 1360, height: 900 } } },
  ],
  webServer: [
    { command: `node scripts/serve.mjs ${DEMO}`, port: DEMO, reuseExistingServer: !process.env.CI },
    { command: `node scripts/console-server.mjs ${CONSOLE}`, port: CONSOLE, reuseExistingServer: false, timeout: 60_000 },
  ],
});
