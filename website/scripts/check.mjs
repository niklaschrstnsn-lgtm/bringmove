/* Statische Qualitätsprüfung der gebauten Website (dist/) – ohne Abhängigkeiten.
 * Prüft SEO-Grundlagen, Links/Anker, Barrierefreiheits-Basics, JSON-LD und die Übereinstimmung mit den App-Regeln. */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const htmlFiles = walk(DIST).filter(f => f.endsWith('.html'));
const errors = [], warnings = [];
const err = (f, m) => errors.push(`${relative(DIST, f)}: ${m}`);
const warn = (f, m) => warnings.push(`${relative(DIST, f)}: ${m}`);
const urlOf = f => { const r = '/' + relative(DIST, f).split('\\').join('/'); return r.endsWith('index.html') ? r.slice(0, -10) : r; };
const pagesById = new Map();
for (const f of htmlFiles) {
  const html = readFileSync(f, 'utf8');
  pagesById.set(urlOf(f), new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])));
}

for (const f of htmlFiles) {
  const html = readFileSync(f, 'utf8');
  const is404 = f.endsWith('404.html');
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  if (!html.startsWith('<!doctype html>')) err(f, 'Doctype fehlt');
  if (!/<html lang="de"/.test(html)) err(f, 'lang="de" fehlt');
  if (!title) err(f, 'Titel fehlt'); else if (title.length > 62) warn(f, `Titel lang (${title.length} Zeichen)`);
  if (!desc) err(f, 'Meta-Description fehlt'); else if (desc.length < 70 || desc.length > 165) warn(f, `Description-Länge ${desc.length}`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) err(f, `genau eine h1 erwartet, gefunden: ${h1}`);
  for (const k of ['og:title', 'og:description', 'og:image', 'og:type']) if (!html.includes(`property="${k}"`)) err(f, `${k} fehlt`);
  if (!html.includes('name="viewport"')) err(f, 'viewport fehlt');
  if (!/<main id="main"/.test(html)) err(f, '<main id="main"> fehlt (Skiplink-Ziel)');
  // Überschriftenhierarchie: keine Sprünge um mehr als eine Ebene
  let last = 1;
  for (const m of html.matchAll(/<h([1-6])[\s>]/g)) { const l = +m[1]; if (l > last + 1) err(f, `Überschrift springt von h${last} auf h${l}`); last = l; }
  // Doppelte IDs
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  for (const d of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) err(f, `doppelte id="${d}"`);
  // Bilder
  for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(m[0])) err(f, `Bild ohne alt: ${m[0].slice(0, 80)}`);
  // Formularfelder mit Label
  for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const a = m[2]; const id = a.match(/\sid="([^"]+)"/)?.[1];
    if (/type="(hidden|submit)"/.test(a)) continue;
    if (/type="(checkbox|radio)"/.test(a)) continue; // in <label> eingebettet
    if (!id || !html.includes(`for="${id}"`)) err(f, `Feld ohne Label: ${m[0].slice(0, 80)}`);
  }
  // Buttons haben Text oder Label
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();
    if (!text && !/aria-label=/.test(m[1])) err(f, `Button ohne zugänglichen Namen`);
  }
  // Links
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = m[1].match(/href="([^"]*)"/)?.[1];
    if (href == null) { err(f, `Link ohne href: ${m[0].slice(0, 80)}`); continue; }
    if (href === '' || href === '#' || href.startsWith('javascript:')) err(f, `leerer/dekorativer Link: ${m[0].slice(0, 80)}`);
    const text = (m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '') + [...m[2].matchAll(/<img[^>]*alt="([^"]+)"/g)].map(x => x[1]).join(' ')).trim();
    if (!text && !/aria-label=/.test(m[1])) err(f, `Link ohne Text: ${href}`);
    if (/^https?:/.test(href) || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('/app/') || href.startsWith('/laden/')) continue;
    const [path, hash] = href.split('#');
    const target = path === '' ? urlOf(f) : path.split('?')[0];
    if (path) {
      const file = target.endsWith('/') ? join(DIST, target, 'index.html') : join(DIST, target);
      if (!existsSync(file)) { err(f, `toter interner Link: ${href}`); continue; }
    }
    if (hash && !pagesById.get(target)?.has(hash)) err(f, `Anker fehlt: ${href}`);
  }
  // Referenzierte Assets existieren
  for (const m of html.matchAll(/(?:src|href)="(\/[^"#?]+\.(?:css|js|png|svg|woff2|webmanifest|jpg|webp))(?:\?[^"]*)?"/g)) if (!existsSync(join(DIST, m[1]))) err(f, `Datei fehlt: ${m[1]}`);
  // Bilder brauchen eine Kennung (?v=…), sonst zeigen Browser nach einem Austausch weiter das alte Bild
  for (const m of html.matchAll(/\/assets\/img\/[\w./-]+(?!\?v=)(?=[", ])/g)) err(f, `Bild ohne Kennung: ${m[0]}`);
  // JSON-LD gültig
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch { err(f, 'ungültiges JSON-LD'); } }
  // Keine Inline-Skripte/-Styles (Content-Security-Policy)
  if (/<script(?![^>]*(src=|type="application\/(ld\+)?json"))[^>]*>/.test(html)) err(f, 'Inline-Skript verstößt gegen CSP');
  if (/\sstyle="/.test(html)) err(f, 'Inline-Style verstößt gegen CSP');
  if (/https?:\/\/(fonts\.googleapis|fonts\.gstatic|cdn\.)/.test(html)) err(f, 'externe Ressource eingebunden (Datenschutz)');
  if (!is404 && !/<header class="site-header/.test(html)) err(f, 'Header fehlt');
}

// Fachliche Übereinstimmung mit dem Backend
const home = readFileSync(join(DIST, 'index.html'), 'utf8');
const dom = readFileSync(join(ROOT, '../backend/src/domain.ts'), 'utf8');
const maxValue = Number(dom.match(/MAX_VALUE_CENTS = ([\d_]+)/)[1].replace(/_/g, '')) / 100;
if (maxValue && !home.includes(`${maxValue} €`)) errors.push(`index.html: Warenwert-Grenze ${maxValue} € aus dem Backend nicht gefunden`);
for (const m of dom.matchAll(/'(\d{5})': \{ name: '([^']+)'/g)) if (!home.includes(m[1])) errors.push(`index.html: PLZ ${m[1]} (${m[2]}) fehlt im Startgebiet`);
if (!existsSync(join(DIST, 'robots.txt'))) errors.push('robots.txt fehlt');

console.log(`Geprüft: ${htmlFiles.length} Seiten`);
for (const w of warnings) console.log('  ⚠ ' + w);
for (const e of errors) console.log('  ✗ ' + e);
if (errors.length) { console.log(`\n✗ ${errors.length} Fehler`); process.exit(1); }
console.log(`✓ Keine Fehler${warnings.length ? ` (${warnings.length} Hinweise)` : ''}`);
