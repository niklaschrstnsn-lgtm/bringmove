/*
 * BringMove-Demo: das echte Backend (src/) läuft im Browser.
 * Datenbank = sql.js (im localStorage gesichert), Verschlüsselung = @noble, Webserver = Funktionsaufruf.
 * Die App ruft window.BringMoveDemo.request(...) statt fetch auf.
 */
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { Buffer } from 'buffer';

const g = globalThis as any;
g.Buffer = g.Buffer ?? Buffer;
g.process = g.process ?? { env: {}, argv: [] };
Object.assign(g.process.env, {
  DB_PATH: ':memory:', UPLOAD_DIR: 'uploads', PUBLIC_URL: 'demo:', JWT_SECRET: 'bringmove-demo-secret',
  AUTO_APPROVE_IDENTITY: 'true', AUTO_APPROVE_DRIVERS: 'true', PUSH_ENABLED: 'false', NODE_ENV: 'development', DEMO_SIMULATE_DRIVE: 'true',
});
const KEY = 'bringmove.demo.v2'; // v2: ohne Beispieldaten
let app: any, resetDb: () => void, ensureOwner: () => number = () => 0;

const ready = (async () => {
  g.__BM_SQL = await initSqlJs();
  g.__BM_FILES = {};
  try {
    const s = g.localStorage?.getItem(KEY);
    if (s) { const j = JSON.parse(s); g.__BM_DB_BYTES = Buffer.from(j.db, 'base64'); g.__BM_FILES = j.files ?? {}; }
  } catch { g.__BM_DB_BYTES = null; }
  const appMod = await import('../src/app.ts');
  const dbMod = await import('../src/db.ts');
  resetDb = dbMod.resetDb; // keine Beispieldaten: die Demo startet leer wie der Echtbetrieb
  app = await appMod.buildApp();
  ensureOwner = (await import('../src/owner-accounts.ts')).ensureOwnerAccounts;
  if (ensureOwner()) persist(); // Testkonten des Eigentümers (Kunde, Fahrer, Firma) – keine Beispiel-Aufträge
})();

let timer: any;
function persist() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { g.localStorage?.setItem(KEY, JSON.stringify({ db: Buffer.from(g.__BM_DB.export()).toString('base64'), files: g.__BM_FILES })); } catch { /* Speicher voll oder gesperrt: Demo läuft trotzdem weiter */ }
  }, 250);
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
/** demo:/uploads/<datei> → Daten-URL bzw. mitgeliefertes Beispielfoto */
function fixUrls(body: any) {
  if (body == null || typeof body !== 'object') return body;
  const base = g.__BM_BASE ?? '';
  return JSON.parse(JSON.stringify(body).replace(/demo:\/uploads\/([A-Za-z0-9._-]+)/g, (_m: string, name: string) =>
    g.__BM_FILES[name] ?? (name.startsWith('seed-') ? `${base}img/${name.slice(5)}` : '')));
}

async function request(method: string, url: string, headers: Record<string, string> = {}, body?: any) {
  await ready;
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
  resetDb(); ensureOwner(); persist();
}

g.BringMoveDemo = { ready, request, reset, demo: true };
