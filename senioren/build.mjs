/* Baut die Demo als EINE Datei: dist/bringmove-senioren.html (Schriften, Bilder, Skripte eingebettet).
 * Diese Datei läuft ohne Server, auch per Doppelklick – der Assistent arbeitet dann immer ohne KI. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const r = p => readFile(path.join(ROOT, p));
const b64 = async (p, type) => `data:${type};base64,${(await r(p)).toString('base64')}`;

let css = (await r('app.css')).toString();
for (const w of ['400', '700']) css = css.replace(`url('fonts/atkinson-hyperlegible-latin-${w}-normal.woff2')`, `url('${await b64(`fonts/atkinson-hyperlegible-latin-${w}-normal.woff2`, 'font/woff2')}')`);
const imgs = { 'img/logo-white.png': await b64('img/logo-white.png', 'image/png'), 'img/logo.png': await b64('img/logo.png', 'image/png') };
let js = '';
for (const f of ['icons.js', 'daten.js', 'assistent.js', 'app.js']) js += `\n/* ${f} */\n` + (await r(f)).toString();
for (const [k, v] of Object.entries(imgs)) js = js.split(k).join(v);
let html = (await r('index.html')).toString()
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replace(/<script src="[a-z]+\.js"><\/script>\n?/g, '')
  .replace('</body>', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>\n</body>`);
for (const [k, v] of Object.entries(imgs)) html = html.split(`href="${k}"`).join(`href="${v}"`);
await mkdir(path.join(ROOT, 'dist'), { recursive: true });
await writeFile(path.join(ROOT, 'dist/bringmove-senioren.html'), html);
console.log(`✓ dist/bringmove-senioren.html (${Math.round(html.length / 1024)} KB)`);
