/* Produktions-Schutz: Der All-in-One-Prototyp darf nie versehentlich in den regulären Produktions-Build gelangen.
 * 1. Nur demo/build-prototype.mjs setzt die Prototyp-Schalter – kein Produktions-, Demo- oder CI-Skript.
 * 2. Die reguläre App (app/src/app und alle anderen App-Dateien) enthält und importiert keine Prototyp-Dateien.
 * 3. Expo-Konfiguration: ohne Schalter unverändert (kein eigener Routen-Ordner), mit Schalter genau eine Abweichung,
 *    zusammen mit dem Produktions-Schalter EXPO_BASE_URL bricht sie ab.
 * 4. Echter Web-Export mit dem Befehl aus scripts/build-prod.sh: das Paket ist die reguläre App, ohne jede Prototyp-Spur. */
import { expect, test } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const APP = join(REPO, 'app');
const files = (dir: string, re = /\.(tsx?|mjs|js|sh|ya?ml|json)$/): string[] => !existsSync(dir) ? [] : readdirSync(dir).flatMap(n => {
  if (n === 'node_modules' || n.startsWith('.') && n !== '.github') return [];
  const p = join(dir, n); return statSync(p).isDirectory() ? files(p, re) : re.test(n) ? [p] : [];
});
/** Umgebung ohne Prototyp-Schalter (falls die Testumgebung sie zufällig gesetzt hätte) */
const cleanEnv = () => { const e = { ...process.env, EXPO_OFFLINE: '1', CI: '1' }; delete e.BRINGMOVE_PROTOTYPE_ROOT; delete e.EXPO_PUBLIC_PROTOTYPE; delete e.EXPO_BASE_URL; return e; };
const expoConfig = (env: NodeJS.ProcessEnv) => JSON.parse(execFileSync('npx', ['expo', 'config', '--type', 'public', '--json'], { cwd: APP, env, encoding: 'utf8' }));

test('Nur das Prototyp-Bauskript setzt die Prototyp-Schalter', () => {
  const candidates = [
    ...files(join(REPO, 'scripts')), ...files(join(REPO, '.github')), join(REPO, 'render.yaml'), join(REPO, 'demo/build.mjs'),
    join(APP, 'package.json'), join(APP, 'app.json'), join(REPO, 'backend/package.json'), join(REPO, 'e2e/package.json'),
    ...readdirSync(join(REPO, 'e2e')).filter(f => f.endsWith('.config.ts') && f !== 'prototype.config.ts').map(f => join(REPO, 'e2e', f)),
  ].filter(f => existsSync(f));
  expect(candidates.length).toBeGreaterThan(5);
  for (const f of candidates) {
    const code = readFileSync(f, 'utf8');
    expect(/BRINGMOVE_PROTOTYPE_ROOT|EXPO_PUBLIC_PROTOTYPE|prototype-root/.test(code), `${relative(REPO, f)} setzt keinen Prototyp-Schalter`).toBe(false);
  }
  expect(readFileSync(join(REPO, 'demo/build-prototype.mjs'), 'utf8')).toContain("BRINGMOVE_PROTOTYPE_ROOT: '1'");
});

test('Reguläre App enthält und importiert keine Prototyp-Dateien', () => {
  expect(existsSync(join(APP, 'src/app/prototype')), 'kein Prototyp im Routen-Ordner der App').toBe(false);
  const regular = files(join(APP, 'src'), /\.tsx?$/).filter(f => !/[/\\]src[/\\]prototype(-root)?[/\\]/.test(f));
  expect(regular.length).toBeGreaterThan(50);
  for (const f of regular) expect(/['"]@\/prototype|['"][./]+prototype(-root)?\//.test(readFileSync(f, 'utf8')), relative(REPO, f)).toBe(false);
});

test('Expo-Konfiguration: ohne Schalter unverändert, mit Schalter nur eigener Routen-Ordner, nie zusammen mit Produktion', () => {
  const plain = expoConfig(cleanEnv());
  expect(plain.extra?.router?.root, 'ohne Schalter kein eigener Routen-Ordner').toBeUndefined();
  const proto = expoConfig({ ...cleanEnv(), BRINGMOVE_PROTOTYPE_ROOT: '1' });
  expect(proto.extra.router.root).toBe('src/prototype-root');
  const { root, ...router } = proto.extra.router;
  expect({ ...proto, extra: { ...proto.extra, router } }, 'sonst keine Abweichung').toEqual(plain);
  const both = spawnSync('npx', ['expo', 'config', '--type', 'public', '--json'], { cwd: APP, env: { ...cleanEnv(), BRINGMOVE_PROTOTYPE_ROOT: '1', EXPO_BASE_URL: '/app' }, encoding: 'utf8' });
  expect(both.status, 'Prototyp-Schalter + Produktions-Schalter bricht ab').not.toBe(0);
  expect(both.stdout + both.stderr).toContain('BRINGMOVE_PROTOTYPE_ROOT darf nicht zusammen mit EXPO_BASE_URL');
});

test('Produktions-Export (Befehl aus scripts/build-prod.sh) enthält keine Spur des Prototyps', async () => {
  test.setTimeout(600_000);
  const out = mkdtempSync(join(tmpdir(), 'bm-prod-'));
  try {
    // Prüfwörter nur ASCII (Umlaute stehen im Paket maskiert). Gleicher Export wie scripts/build-prod.sh (ohne npm ci), mit leerem Cache, damit kein Prototyp-Bau nachwirkt
    execFileSync('npx', ['expo', 'export', '-p', 'web', '--clear', '--output-dir', out], { cwd: APP, env: { ...cleanEnv(), EXPO_BASE_URL: '/app', EXPO_PUBLIC_API_URL: 'same-origin' }, stdio: 'pipe' });
    const js = files(join(out, '_expo'), /\.js$/);
    expect(js.length).toBeGreaterThan(0);
    const code = js.map(f => readFileSync(f, 'utf8')).join('\n');
    expect(code, 'es ist die reguläre App').toContain('bringmove.token');
    for (const bad of ['bringmove.prototype.v1', 'bringmove.prototype.consent.v1', 'Testbeleg', 'Ohne KI weitermachen', 'Beispiel-Fahrer', 'noch nicht festgelegt', 'prototype-root', '/prototype/all-in-one'])
      expect(code.includes(bad), `nicht im Produktions-Paket: ${bad}`).toBe(false);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
