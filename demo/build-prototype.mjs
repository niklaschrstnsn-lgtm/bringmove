#!/usr/bin/env node
/*
 * Baut den isolierten All-in-One-Prototyp nach demo/prototype-dist/:
 *  1. Web-Export mit eigenem Routen-Ordner app/src/prototype-root (BRINGMOVE_PROTOTYPE_ROOT=1, siehe app/app.config.ts):
 *     eigenes Wurzel-Layout ohne Anmeldemodul, die Seiten der regulären App sind NICHT im Paket. Dazu EXPO_PUBLIC_PROTOTYPE=1.
 *  2. Pfade relativ machen (wie demo/build.mjs), Startpfad /prototype/all-in-one
 *
 * Bewusst OHNE Backend-Bundle (demo-api.js): Der Prototyp arbeitet nur mit Beispieldaten im Browser.
 * API-Adresse im Bau: http://api.invalid (nirgends erreichbar), siehe unten.
 * Die bestehende Demo (demo/build.mjs, demo/dist) bleibt unverändert.
 *
 * Aufruf (im Hauptordner):  node demo/build-prototype.mjs
 * Ansehen:                  node e2e/scripts/serve-prototype.mjs  → http://localhost:4320/
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'demo/prototype-dist');
const web = join(root, 'demo/.web-prototype');
// Zusätzliche Schutzmaßnahme (keine alleinige Garantie): API-Adresse auf die reservierte, nirgends erreichbare
// Domain api.invalid (RFC 2606). Seit dem eigenen Routen-Ordner enthält das Paket kein Modul, das diese Adresse nutzt;
// sollte doch einmal eines hineingeraten, erreicht es keinen BringMove-Server. Geprüft wird das zusätzlich per Netzwerküberwachung in e2e/tests/prototype.
const PROTOTYPE_API_URL = 'http://api.invalid';
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, EXPO_OFFLINE: '1', CI: '1', EXPO_PUBLIC_PROTOTYPE: '1', BRINGMOVE_PROTOTYPE_ROOT: '1', EXPO_BASE_URL: '', EXPO_PUBLIC_API_URL: PROTOTYPE_API_URL } });

rmSync(dist, { recursive: true, force: true }); rmSync(web, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

console.log('› Web-Export der App mit Prototyp-Schalter …');
run(`npx expo export -p web --clear --output-dir ${web}`, join(root, 'app'));

const jsDir = join(web, '_expo/static/js/web');
mkdirSync(join(dist, 'js'), { recursive: true });
const scripts = [];
const html = readFileSync(join(web, 'index.html'), 'utf8');
for (const m of html.matchAll(/<script src="\/_expo\/static\/js\/web\/([^"]+)"/g)) scripts.push(m[1]);
for (const f of readdirSync(jsDir)) {
  let code = readFileSync(join(jsDir, f), 'utf8');
  code = code.replaceAll('"/assets/', 'window.__BM_BASE+"assets/');
  writeFileSync(join(dist, 'js', f), code);
}
cpSync(join(web, 'assets'), join(dist, 'assets'), { recursive: true });

const loader = `(function(){var b=location.href.split('#')[0].split('?')[0].replace(/[^/]*$/,'');window.__BM_BASE=b;
var s=${JSON.stringify(scripts.map(f => 'js/' + f))};
s.forEach(function(f){var e=document.createElement('script');e.src=b+f;e.async=false;e.charset='utf-8';document.body.appendChild(e);});
try{if(location.pathname.indexOf('/prototype/all-in-one')<0)history.replaceState(null,'','/prototype/all-in-one');}catch(e){}})();`;
writeFileSync(join(dist, 'index.html'), `<!DOCTYPE html>
<meta charset="utf-8">
<title>BringMove All-in-One – Prototyp</title>
<meta name="claude:search" content="Klickbarer Handy-Prototyp einer All-in-One-App für Marktplatz, Lieferungen, Dienstleistungen und lokale Shops mit KI-Assistent. Man beschreibt ein Anliegen, beantwortet Rückfragen, vergleicht Angebote mit Gesamtpreis und spielt eine Testbestellung aus Sicht von Kundin, Laden und Fahrerin durch. Alles mit Beispieldaten, nichts wird wirklich bestellt.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>html,body{height:100%;margin:0;background:#F5F8FE}body{overflow:hidden}#root{display:flex;height:100%;flex:1}</style>
<div id="root"></div>
<script>${loader}</script>
`);
writeFileSync(join(dist, '.gitignore'), '*\n');
rmSync(web, { recursive: true, force: true });
console.log(`✓ Prototyp gebaut: ${dist}`);
