/* Phase 3 – Trennung vom Anmeldemodul und Netzwerkprüfung des Prototyps.
 * 0. Eigener Einstieg: Der Prototyp wird mit eigenem Routen-Ordner app/src/prototype-root gebaut (BRINGMOVE_PROTOTYPE_ROOT=1),
 *    das Wurzel-Layout der regulären App mit Anmeldemodul ist nicht im Paket (Paketprüfung unten).
 * 1. Importgrenze (ohne Browser): Der Prototyp erreicht über seine Importe nur das eigene Kit und reine Module
 *    (Farben, Formatierung, Animation, Symbole) – kein Anmeldemodul, keine API, kein Push, keine Update-Prüfung.
 * 2. Browser-Netzwerküberwachung: Rundgang über alle Prototyp-Seiten, einmal ohne und einmal mit einem KÜNSTLICHEN
 *    Test-Token (kein echter Zugang, gilt nirgends). Erfasst werden alle Anfragen (Skripte, Bilder, Schriften,
 *    fetch/XHR, Beacons, WebSockets). Erlaubt ist nur der eigene Testserver; /api und api.invalid sind verboten.
 * 3. Speicher: Der Prototyp schreibt nur eigene Schlüssel (bringmove.prototype.*), und darin stehen weder Token
 *    noch Adress- oder Grußkartendaten aus dem Test.
 * Hinweis: api.invalid (demo/build-prototype.mjs) ist nur eine zusätzliche Schutzmaßnahme, keine Garantie. */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../app');
const SRC = join(ROOT, 'src');
const BASE = '/prototype/all-in-one';
const ORIGIN = 'http://localhost:4320';
/** Künstlicher Test-Token: frei erfunden, gehört zu keinem Konto und gilt auf keinem Server */
const FAKE_TOKEN = 'kuenstlicher-test-token-ohne-gueltigkeit-0000';

/* ---------- 1. Importgrenze ---------- */
const ALLOWED_APP = new Set(['lib/theme.ts', 'lib/format.ts', 'components/anim.tsx', 'components/Icon.tsx']);
const ALLOWED_PKG = [/^react$/, /^react\/jsx-runtime$/, /^react-native$/, /^expo-router(\/js-tabs)?$/, /^react-native-safe-area-context$/, /^react-native-svg$/,
  /^expo-font$/, /^@expo-google-fonts\/(instrument-sans|bricolage-grotesque|montserrat)\/\w+$/]; // Schriften: lokale Dateien im Paket
const FORBIDDEN_CODE = [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /\bWebSocket\b/, /\bEventSource\b/, /\bimport\s*\(/, /https?:\/\//, /bringmove\.token/];

const files = (dir: string): string[] => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []; });
const specifiers = (code: string) => [...code.matchAll(/(?:from\s+|require\(\s*|import\s+)['"]([^'"]+)['"]/g)].map(m => m[1]);
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
function resolveLocal(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(SRC, spec.slice(2)) : resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

test('Importgrenze: Prototyp erreicht nur eigenes Kit und reine Module', () => {
  const start = [...files(join(SRC, 'prototype')), ...files(join(SRC, 'prototype-root'))];
  expect(start.length).toBeGreaterThan(20);
  const seen = new Set<string>(); const queue = [...start]; const problems: string[] = [];
  while (queue.length) {
    const f = queue.pop()!; if (seen.has(f)) continue; seen.add(f);
    const code = readFileSync(f, 'utf8'); const rel = relative(SRC, f);
    const isProto = rel.startsWith('prototype/') || rel.startsWith('prototype-root/');
    if (!isProto && !ALLOWED_APP.has(rel)) { problems.push(`nicht erlaubtes App-Modul erreicht: ${rel}`); continue; }
    if (isProto) for (const re of FORBIDDEN_CODE) if (re.test(stripComments(code))) problems.push(`${rel}: ${re}`);
    for (const s of specifiers(code)) {
      if (s.startsWith('@/assets/')) continue;
      if (s.startsWith('.') || s.startsWith('@/')) {
        const r = resolveLocal(f, s);
        if (!r) problems.push(`${rel}: Import nicht gefunden ${s}`); else queue.push(r);
      } else if (!ALLOWED_PKG.some(re => re.test(s))) problems.push(`${rel}: Paket nicht erlaubt ${s}`);
    }
  }
  expect(problems).toEqual([]);
  // ausdrücklich: Anmeldemodul, API, Push, Update-Prüfung, Original-Kit und Startseite sind nicht dabei
  for (const bad of ['lib/session.tsx', 'lib/api.ts', 'lib/push.ts', 'lib/update.ts', 'lib/legal.ts', 'components/ui.tsx', 'components/Start.tsx'])
    expect([...seen].map(f => relative(SRC, f))).not.toContain(bad);
});

test('Prototyp-Paket enthält weder Anmeldemodul noch API, Update-Prüfung, Push oder fremde Dienste', () => {
  const dir = resolve(SRC, '../../demo/prototype-dist/js');
  const code = readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(join(dir, f), 'utf8')).join('\n');
  expect(code).toContain('bringmove.prototype.v1'); // es ist wirklich der Prototyp
  for (const bad of ['bringmove.token', 'bringmove.draft', 'bringmove.market.place', '/api/me', '/api/meta', '/auth/login', 'api.invalid',
    'accounts.google.com', 'tile.openstreetmap.org', 'exp.host/--/api', 'getExpoPushTokenAsync'])
    expect(code.includes(bad), `nicht im Prototyp-Paket: ${bad}`).toBe(false);
});

/* ---------- 2. Netzwerk + 3. Speicher im Browser ---------- */
const ROUTES = [
  '', '/ai', '/explore', '/orders', '/provider', '/account', '/assistant', '/deliveries', '/flow', '/item/l-wardrobe', '/market',
  '/order/gibt-es-nicht', '/pilot', '/project/new', '/project/gibt-es-nicht', '/provider/earnings', '/provider/job/gibt-es-nicht',
  '/provider/matching', '/provider/profile', '/revenue', '/senior', '/services', '/shop/shop-blumenhaus', '/shops',
];

type Watch = { requests: { url: string; type: string }[]; errors: string[] };
function watch(page: Page): Watch {
  const w: Watch = { requests: [], errors: [] };
  page.on('request', r => w.requests.push({ url: r.url(), type: r.resourceType() }));
  page.on('websocket', ws => w.requests.push({ url: ws.url(), type: 'websocket' }));
  page.on('pageerror', e => w.errors.push(e.message));
  return w;
}
function badRequests(w: Watch) {
  return w.requests.filter(r => !r.url.startsWith(ORIGIN + '/') || new URL(r.url).pathname.startsWith('/api') || r.url.includes('api.invalid') || /beacon|ping/.test(r.type))
    .map(r => `${r.type} ${r.url}`);
}
async function tour(page: Page, w: Watch) {
  for (const r of ROUTES) {
    await page.goto(BASE + r);
    await expect(page.getByRole('button').filter({ visible: true }).first(), `Seite ${r || '/'} lädt`).toBeVisible();
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(9_000); // länger als ein Abfrage-Intervall des Anmeldemoduls (8 s)
  expect(w.errors, 'keine Fehler auf den Seiten').toEqual([]);
}
const storageOf = (page: Page) => page.evaluate(() => ({
  local: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k) ?? ''])),
  session: Object.keys(sessionStorage),
}));

test('Rundgang ohne Token: alle Seiten laden, keine Anfrage außer dem eigenen Testserver', async ({ page }) => {
  const w = watch(page);
  await tour(page, w);
  expect(badRequests(w)).toEqual([]);
  const types = new Set(w.requests.map(r => r.type));
  for (const t of types) expect(['document', 'script', 'image', 'font', 'stylesheet', 'fetch', 'xhr']).toContain(t);
  const s = await storageOf(page);
  for (const k of Object.keys(s.local)) expect(k).toMatch(/^bringmove\.prototype\./);
});

test('Rundgang mit künstlichem Test-Token: keine Anfrage an /api, api.invalid oder fremde Server', async ({ page }) => {
  await page.addInitScript(t => localStorage.setItem('bringmove.token', t), FAKE_TOKEN);
  const w = watch(page);
  await tour(page, w);
  expect(badRequests(w), 'auch mit Token keine Anfragen nach außen').toEqual([]);
  const s = await storageOf(page);
  for (const k of Object.keys(s.local)) expect(k === 'bringmove.token' || /^bringmove\.prototype\./.test(k), `Schlüssel ${k}`).toBe(true);
  for (const [k, v] of Object.entries(s.local)) if (k !== 'bringmove.token') expect(v, `Token nicht in ${k}`).not.toContain(FAKE_TOKEN);
  expect(s.local['bringmove.token'], 'Prototyp lässt den Token unverändert').toBe(FAKE_TOKEN);
});
