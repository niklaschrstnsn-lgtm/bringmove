/* Lädt Playwright – lokal installiert (npm i -D playwright) oder global vorhanden. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch {
  console.error('Playwright nicht gefunden. Installiere es mit: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}
export const { chromium, devices } = pw;
