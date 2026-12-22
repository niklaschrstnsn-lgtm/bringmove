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
  // Zum Ausprobieren ohne Bestätigung von E-Mail und Handynummer; die Klicktests schalten sie ein (bringmove.preview.contact = 1)
  CONTACT_CHECK: g.localStorage?.getItem('bringmove.preview.contact') === '1' ? 'on' : 'off',
  DB_PATH: ':memory:', UPLOAD_DIR: 'uploads', PUBLIC_URL: 'demo:', JWT_SECRET: 'bringmove-demo-secret',
  AUTO_APPROVE_IDENTITY: 'true', AUTO_APPROVE_DRIVERS: 'true', PUSH_ENABLED: 'false', NODE_ENV: 'development', DEMO_SIMULATE_DRIVE: 'true',
});
// Mollie-Vorschau (Schritt 4, nur Demo und Klicktests): bringmove.preview.mollie = 1 → Zahlungsanbieter Mollie gegen die Attrappe.
// Bezahlseite und Kontoeinrichtung von „Mollie“ sind dann eigene Demo-Seiten der App (demo-mollie:…), es fließt kein Geld.
const MOLLIE_PREVIEW = g.localStorage?.getItem('bringmove.preview.mollie') === '1';
if (MOLLIE_PREVIEW) Object.assign(g.process.env, {
  PAYMENT_PROVIDER: 'mollie', MOLLIE_API_KEY: 'test_demoDemoDemoDemoDemoDemo1', MOLLIE_CLIENT_ID: 'app_demoDemoDemo1', MOLLIE_CLIENT_SECRET: 'demo-secret-demo-secret-1', MOLLIE_ACCESS_TOKEN: 'access_demoDemoDemo1',
});
const KEY = MOLLIE_PREVIEW ? 'bringmove.demo.mollie.v1' : 'bringmove.demo.v2'; // eigener Speicher: die Attrappe vergisst beim Neuladen ihre Zahlungen
let app: any, resetDb: () => void;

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
  if (MOLLIE_PREVIEW) {
    const M = await import('../src/mollie.ts');
    const { createMollieFake } = await import('../src/mollie-fake.ts');
    const fake = createMollieFake({ checkout: id => `demo-mollie:zahlung:${id}`, clientLink: id => `demo-mollie:konto:${id}`, dashboard: org => `demo-mollie:angaben:${org}` });
    M.useMollieTransport(fake.transport);
    // Nur in der Demo: was sonst auf den Seiten von Mollie passiert
    app.post('/api/demo/mollie/zahlung', async (req: any) => {
      const { id, status } = req.body ?? {};
      fake.setStatus(String(id), status === 'paid' ? 'paid' : 'canceled');
      await app.handle('POST', '/api/mollie/webhook', { 'content-type': 'application/x-www-form-urlencoded' }, { id: String(id) });
      return { redirect: fake.payments.get(String(id))?.redirectUrl ?? null };
    });
    app.post('/api/demo/mollie/konto', async (req: any) => {
      const { id, status } = req.body ?? {};
      const r = fake.authorize(String(id));
      if (status === 'completed' || status === 'needs-data') fake.setOnboarding(r.orgId, status);
      return { code: r.code };
    });
    app.post('/api/demo/mollie/angaben', async (req: any) => { fake.setOnboarding(String(req.body?.org ?? ''), 'completed'); return { ok: true }; });
  }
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
/** demo:/uploads/<datei> → Daten-URL */
function fixUrls(body: any) {
  if (body == null || typeof body !== 'object') return body;
  return JSON.parse(JSON.stringify(body).replace(/demo:\/uploads\/([A-Za-z0-9._-]+)/g, (_m: string, name: string) =>
    g.__BM_FILES[name] ?? ''));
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
  resetDb(); persist();
}

g.BringMoveDemo = { ready, request, reset, demo: true };
