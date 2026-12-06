/* Erzeugt aus dist/ eine statische Vorschau ohne Backend (preview/): flache Dateinamen, relative Pfade,
 * CSS und JS eingebettet, Formular im Vorschau-Modus (es wird nichts gesendet). Für geteilte Vorschau-Links. */
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist'), OUT = join(ROOT, 'preview');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'assets'), { recursive: true });
for (const d of ['fonts', 'img']) cpSync(join(DIST, 'assets', d), join(OUT, 'assets', d), { recursive: true });
const cssFile = readdirSync(join(DIST, 'assets/css'))[0], jsFile = readdirSync(join(DIST, 'assets/js'))[0];
const css = readFileSync(join(DIST, 'assets/css', cssFile), 'utf8').replace(/url\("\/assets\//g, 'url("assets/');
const js = readFileSync(join(DIST, 'assets/js', jsFile), 'utf8');

const pages = { 'index.html': 'index.html', 'fahrer/index.html': 'fahrer.html', 'kontakt/index.html': 'kontakt.html', 'impressum/index.html': 'impressum.html', 'datenschutz/index.html': 'datenschutz.html', 'agb/index.html': 'agb.html' };
for (const [src, dest] of Object.entries(pages)) {
  let h = readFileSync(join(DIST, src), 'utf8');
  h = h.replace(/<link rel="(icon|apple-touch-icon|manifest|preload|stylesheet)"[^>]*>\n?/g, '')
    .replace(/<script src="[^"]+" defer><\/script>/, '')
    .replace(/<link rel="canonical"[^>]*>\n?/, '')
    .replace('</head>', () => `<style>${css}</style>\n</head>`)
    .replace('</body>', () => `<script>${js}</script>\n</body>`)
    .replace(/("apiBase":"[^"]*")/, '$1,"preview":true')
    .replace(/(src|href|srcset)="\/assets\//g, '$1="assets/')
    .replace(/, \/assets\//g, ', assets/')
    // Web-App gibt es in der Vorschau nicht: App-Buttons öffnen stattdessen die App-Demo
    .replace(/href="\/app\/[^"]*"/g, `href="${process.env.PREVIEW_APP_URL || 'https://claude.ai/artifact/TMfwT4khtKC7PKxGpbZVfr'}" target="_blank" rel="noopener"`)
    .replace(/href="\/#/g, 'href="index.html#')
    .replace(/href="\/"/g, 'href="index.html"')
    .replace(/href="\/(\w+)\/([?#][^"]*)?"/g, (_, p, rest = '') => `href="${p}.html${rest}"`);
  writeFileSync(join(OUT, dest), h);
}
console.log('✓ Vorschau in preview/ erzeugt');

// Startseite als Fragment (Artifact-Hosting ergänzt doctype/html/head/body selbst)
{
  let h = readFileSync(join(OUT, 'index.html'), 'utf8');
  const app = h.match(/<html lang="de" data-app="(\w+)">/)[1];
  h = h.replace(/^<!doctype html>\n<html[^>]*>\n<head>\n/, `<script>document.documentElement.lang='de';document.documentElement.setAttribute('data-app','${app}')</script>\n`)
    .replace(/<\/head>\n<body[^>]*>/, '').replace(/<\/body>\n<\/html>\n?$/, '');
  writeFileSync(join(OUT, 'index.html'), h);
}
