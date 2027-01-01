/*
 * BringMove-Demo: das echte Backend (src/) läuft im Browser.
 * Datenbank = sql.js (im localStorage gesichert), Verschlüsselung = @noble, Webserver = Funktionsaufruf.
 * Die App ruft window.BringMoveDemo.request(...) statt fetch auf.
 */
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { Buffer } from 'buffer';
import { seedShow, SHOW_ACCOUNTS, SHOW_PASSWORD } from './vorfuehren.ts';
import sLogo from './beispiel/logo.png';
import sEimer from './beispiel/eimer.jpg';
import sBraut from './beispiel/brautstrauss.jpg';
import sPapier from './beispiel/papier.jpg';
import sSommer from './beispiel/sommer.jpg';
import sRosen from './beispiel/rosen.jpg';
import sTulpen from './beispiel/tulpen.jpg';
import sSonne from './beispiel/sonnenblumen.jpg';
import sPfingst from './beispiel/pfingstrosen.jpg';
import sBm from './beispiel/bringmove.png';
import bBakery from '../../website/src/assets/img/branchen/bakery.webp';
import bBeauty from '../../website/src/assets/img/branchen/beauty.webp';
import bBike from '../../website/src/assets/img/branchen/bike.webp';
import bBooks from '../../website/src/assets/img/branchen/books.webp';
import bButcher from '../../website/src/assets/img/branchen/butcher.webp';
import bCafe from '../../website/src/assets/img/branchen/cafe.webp';
import bCraft from '../../website/src/assets/img/branchen/craft.webp';
import bDiy from '../../website/src/assets/img/branchen/diy.webp';
import bElectronics from '../../website/src/assets/img/branchen/electronics.webp';
import bFashion from '../../website/src/assets/img/branchen/fashion.webp';
import bFlowers from '../../website/src/assets/img/branchen/flowers.webp';
import bFurniture from '../../website/src/assets/img/branchen/furniture.webp';
import bOther from '../../website/src/assets/img/branchen/other.webp';
import bPets from '../../website/src/assets/img/branchen/pets.webp';
import bPharmacy from '../../website/src/assets/img/branchen/pharmacy.webp';
import bRestaurant from '../../website/src/assets/img/branchen/restaurant.webp';
import bServices from '../../website/src/assets/img/branchen/services.webp';
import bVet from '../../website/src/assets/img/branchen/vet.webp';
import fText from '../../website/src/assets/fonts/instrument.woff2';
import fSerif from '../../website/src/assets/fonts/young-serif.woff2';
import fSign from '../../website/src/assets/fonts/sofia-condensed.woff2';

const g = globalThis as any;
g.Buffer = g.Buffer ?? Buffer;
g.process = g.process ?? { env: {}, argv: [] };
Object.assign(g.process.env, {
  // Zum Ausprobieren ohne Bestätigung von E-Mail und Handynummer; die Klicktests schalten sie ein (bringmove.preview.contact = 1)
  CONTACT_CHECK: g.localStorage?.getItem('bringmove.preview.contact') === '1' ? 'on' : 'off',
  DB_PATH: ':memory:', UPLOAD_DIR: 'uploads', PUBLIC_URL: 'demo:', JWT_SECRET: 'bringmove-demo-secret',
  // Bezahlen: direkt (Standard) oder wie vorher über BringMove; Klicktests schalten mit bringmove.preview.paymode = platform um
  PAYMENT_MODE: g.__BM_PAYMODE ?? g.localStorage?.getItem('bringmove.preview.paymode') ?? 'direct',
  // KI-Hilfe: in der Demo immer aus. Klicktests sehen damit nur die Zustimmung, einen Anbieter gibt es hier nicht
  ASSISTANT_ENABLED: g.localStorage?.getItem('bringmove.preview.ki') === '1' ? 'on' : '', MISTRAL_API_KEY: g.localStorage?.getItem('bringmove.preview.ki') === '1' ? 'nur-vorschau' : '', AI_PHOTO: g.localStorage?.getItem('bringmove.preview.ki') === '1' ? 'on' : '',
  ORS_API_KEY: g.__BM_SHOW ? 'vorfuehrung' : g.localStorage?.getItem('bringmove.preview.ors') ?? '', // Wegbeschreibung: nur für Klicktests
  // Beispielangaben für die Abo-Bestellung (keine echte Bankverbindung)
  INVOICE_NAME: 'Beispiel Inhaber', INVOICE_ADDRESS: 'Musterstraße 1, 64283 Darmstadt', INVOICE_IBAN: 'DE89370400440532013000', INVOICE_TAX_ID: '00 000 00000', INVOICE_VAT: 'klein',
  SHOP_PLAN_PRICES: g.__BM_SHOP_PRICES ?? g.localStorage?.getItem('bringmove.preview.shopprices') ?? '', // Laden-Abos: ohne Angabe „Preis noch offen“
  // Angaben zum Geschäft sofort freigeben (keine Konsole in der Demo); Klicktests prüfen die Wartezeit mit bringmove.preview.business = manual
  AUTO_APPROVE_BUSINESS: g.localStorage?.getItem('bringmove.preview.business') === 'manual' ? 'false' : 'true',
  GROUPS_FIRST_ADMIN: 'true', AUTO_APPROVE_IDENTITY: 'true', AUTO_APPROVE_DRIVERS: 'true', PUSH_ENABLED: 'false', NODE_ENV: 'development', DEMO_SIMULATE_DRIVE: 'true',
});
/** Bilder der Testseite (localsample.ts) stecken im Bundle, nicht im Browser-Speicher */
const SAMPLES: Record<string, string> = {
  'beispiel-logo.png': sLogo,
  'beispiel-eimer.jpg': sEimer,
  'beispiel-brautstrauss.jpg': sBraut,
  'beispiel-papier.jpg': sPapier,
  'beispiel-sommer.jpg': sSommer,
  'beispiel-rosen.jpg': sRosen,
  'beispiel-tulpen.jpg': sTulpen,
  'beispiel-sonnenblumen.jpg': sSonne,
  'beispiel-pfingstrosen.jpg': sPfingst,
  'beispiel-bringmove.png': sBm,
  'branche-bakery.webp': bBakery,
  'branche-beauty.webp': bBeauty,
  'branche-bike.webp': bBike,
  'branche-books.webp': bBooks,
  'branche-butcher.webp': bButcher,
  'branche-cafe.webp': bCafe,
  'branche-craft.webp': bCraft,
  'branche-diy.webp': bDiy,
  'branche-electronics.webp': bElectronics,
  'branche-fashion.webp': bFashion,
  'branche-flowers.webp': bFlowers,
  'branche-furniture.webp': bFurniture,
  'branche-other.webp': bOther,
  'branche-pets.webp': bPets,
  'branche-pharmacy.webp': bPharmacy,
  'branche-restaurant.webp': bRestaurant,
  'branche-services.webp': bServices,
  'branche-vet.webp': bVet,
};
/** Schriften der Geschäftsseiten: In der Demo gibt es die Dateien der Website nicht */
const FONTS: Record<string, string> = { instrument: fText, 'young-serif': fSerif, 'sofia-condensed': fSign };
/** Vorführ-App: eigener Speicher, Beispieldaten und Rollenwechsel (vorfuehren.ts) */
const SHOW = !!g.__BM_SHOW;
const KEY = SHOW ? 'bringmove.show.v1' : 'bringmove.demo.v2'; // v2: ohne Beispieldaten
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
let seeded = '';
let app: any, resetDb: () => void;

const ready = (async () => {
  g.__BM_SQL = await initSqlJs();
  g.__BM_FILES = {};
  try {
    const s = g.localStorage?.getItem(KEY);
    // Vorführdaten von gestern wären abgelaufen, deshalb beginnt jeder Tag frisch
    if (s) { const j = JSON.parse(s); if (!SHOW || j.day === today()) { seeded = j.day ?? ''; g.__BM_DB_BYTES = Buffer.from(j.db, 'base64'); g.__BM_FILES = j.files ?? {}; } }
  } catch { g.__BM_DB_BYTES = null; }
  const appMod = await import('../src/app.ts');
  const dbMod = await import('../src/db.ts');
  resetDb = dbMod.resetDb; // keine Beispieldaten: die Demo startet leer wie der Echtbetrieb
  app = await appMod.buildApp();
  if (SHOW && !g.__BM_DB_BYTES) await seed();
})();
async function seed() {
  await seedShow(handle);
  seeded = today(); persist();
}

let timer: any;
function persist() {
  clearTimeout(timer);
  timer = setTimeout(save, 250);
}
/** Sofort sichern, z. B. bevor die Seite beim Rollenwechsel neu lädt */
function save() {
  clearTimeout(timer);
  try { g.localStorage?.setItem(KEY, JSON.stringify({ day: seeded || undefined, db: Buffer.from(g.__BM_DB.export()).toString('base64'), files: g.__BM_FILES })); } catch { /* Speicher voll oder gesperrt: Demo läuft trotzdem weiter */ }
}
/** Fotos verkleinern, damit sie in den Browser-Speicher passen */
function shrink(dataUrl: string): Promise<string> {
  return new Promise(res => {
    try {
      const img = new g.Image();
      img.onload = () => {
        const s = Math.min(1, 900 / Math.max(img.width, img.height));
        const c = g.document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => res(dataUrl); img.src = dataUrl;
    } catch { res(dataUrl); }
  });
}
/** demo:/uploads/<datei> → Daten-URL */
function fixUrls(body: any) {
  if (body == null || typeof body !== 'object') return body;
  return JSON.parse(JSON.stringify(body).replace(/demo:\/uploads\/([A-Za-z0-9._-]+)/g, (_m: string, name: string) =>
    g.__BM_FILES[name] ?? SAMPLES[name] ?? '').replace(/\/assets\/fonts\/([a-z-]+)\.woff2/g, (m: string, name: string) => FONTS[name] ?? m));
}

async function request(method: string, url: string, headers: Record<string, string> = {}, body?: any) {
  await ready;
  return handle(method, url, headers, body);
}
async function handle(method: string, url: string, headers: Record<string, string> = {}, body?: any) {
  let file: any;
  if (body && typeof body === 'object' && '__file' in body) {
    file = { mimetype: body.mime || 'image/jpeg', filename: 'foto.jpg', file: { dataUrl: await shrink(body.__file), truncated: false } };
    body = undefined;
  }
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const res = await app.handle(method, url, h, body, file);
  if (method !== 'GET' || url.includes('/notifications')) persist();
  return { status: res.status, body: fixUrls(res.body) };
}
async function reset() {
  await ready;
  try { g.localStorage?.removeItem(KEY); } catch {}
  g.__BM_DB_BYTES = null; g.__BM_FILES = {};
  resetDb();
  if (SHOW) { await seed(); save(); } else persist();
}
/** Vorführ-App: als Kunde, Kurier oder Geschäft ansehen */
async function signIn(who: keyof typeof SHOW_ACCOUNTS) {
  const r = await request('POST', '/api/auth/login', {}, { email: SHOW_ACCOUNTS[who], password: SHOW_PASSWORD });
  if (!r.body?.token) return false;
  save();
  g.localStorage?.setItem('bringmove.token', r.body.token);
  return true;
}

g.BringMoveDemo = { ready, request, reset, signIn, demo: true };
