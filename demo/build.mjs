#!/usr/bin/env node
/*
 * Baut die Browser-Demo von BringMove nach demo/dist/:
 *  1. Web-Export der Expo-App
 *  2. Backend als Browser-Bundle (demo-api.js)
 *  3. Pfade relativ machen, damit die Demo in jedem Unterordner läuft
 *
 * Aufruf (im Hauptordner):  node demo/build.mjs
 * Ansehen:                  npx serve demo/dist   (oder als Artifact veröffentlichen)
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'demo/dist');
const web = join(root, 'demo/.web');
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, EXPO_OFFLINE: '1', CI: '1' } });

rmSync(dist, { recursive: true, force: true }); rmSync(web, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

console.log('› Web-Export der App …');
run(`npx expo export -p web --output-dir ${web}`, join(root, 'app'));
console.log('› Backend für den Browser …');
run(`node demo/build.mjs ${join(dist, 'demo-api.js')}`, join(root, 'backend'));

// JS: absolute Asset-Pfade → zur Laufzeit ermittelte Basis-URL
const jsDir = join(web, '_expo/static/js/web');
mkdirSync(join(dist, 'js'), { recursive: true });
const scripts = [];
const html = readFileSync(join(web, 'index.html'), 'utf8');
for (const m of html.matchAll(/<script src="\/_expo\/static\/js\/web\/([^"]+)"/g)) scripts.push(m[1]);
for (const f of readdirSync(jsDir)) {
  let code = readFileSync(join(jsDir, f), 'utf8');
  code = code.replaceAll('"/assets/', 'window.__BM_BASE+"assets/');
  if (code.includes('/_expo/static/js/web/')) console.warn(`  Hinweis: ${f} lädt weitere Bundles nach (asyncRoutes?)`);
  writeFileSync(join(dist, 'js', f), code);
}
cpSync(join(web, 'assets'), join(dist, 'assets'), { recursive: true });

// Seite: Basis-URL merken, Skripte mit absoluter URL laden, dann Pfad auf „/“ setzen (Expo Router)
const loader = `(function(){var b=location.href.split('#')[0].split('?')[0].replace(/[^/]*$/,'');window.__BM_BASE=b;
var s=${JSON.stringify(['demo-api.js', ...scripts.map(f => 'js/' + f)])};
s.forEach(function(f){var e=document.createElement('script');e.src=b+f;e.async=false;e.charset='utf-8';document.body.appendChild(e);});
try{history.replaceState(null,'','/');}catch(e){}})();`;
writeFileSync(join(dist, 'index.html'), `<meta charset="utf-8">
<title>BringMove App</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="claude:viewport-fit-sides" content="cover">
<style>html,body{height:100%;margin:0;background:#fff}body{overflow:hidden}#root{display:flex;height:100%;flex:1;position:relative;z-index:1}
#bm-boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#fff;z-index:0}#bm-boot img{width:104px;height:auto}</style>
<div id="bm-boot"><img alt="BringMove" src="data:image/png;base64,${readFileSync(join(root, 'demo/boot-logo.png')).toString('base64')}"></div>
<div id="root"></div>
<script>${loader}</script>
`);
rmSync(web, { recursive: true, force: true });
const count = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(d, e.name)) : 1), 0);
console.log(`✓ Demo gebaut: ${dist} (${count(dist)} Dateien)`);
if (!existsSync(join(dist, 'demo-api.js'))) process.exit(1);
