#!/usr/bin/env node
/* Presse-Demo: die normale Browser-Demo mit Startseite, erfundenen Beispieldaten und ohne Anmeldung → demo/dist-presse/
 * Aufruf (im Hauptordner): node demo/build.mjs && node demo/presse/build.mjs */
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url)), root = join(hier, '../..'), von = join(root, 'demo/dist'), nach = join(root, 'demo/dist-presse');
if (!existsSync(join(von, 'demo-api.js'))) { console.error('Zuerst node demo/build.mjs ausführen.'); process.exit(1); }
rmSync(nach, { recursive: true, force: true }); cpSync(von, nach, { recursive: true }); mkdirSync(join(nach, 'bilder'));
const kat = join(root, 'website/src/assets/img/kategorien'), brand = join(root, 'app/assets/images/brand');
for (const f of readdirSync(kat)) copyFileSync(join(kat, f), join(nach, 'bilder', f));
copyFileSync(join(brand, 'home-kunde.jpg'), join(nach, 'bilder/kopf.jpg')); copyFileSync(join(brand, 'logo-full.png'), join(nach, 'bilder/logo.png'));
for (const f of ['index.html', 'daten.js', 'rahmen.js']) copyFileSync(join(hier, f), join(nach, f));
// App-Ansicht: gleiche Ladeseite, aber ohne eigenes Backend (das liegt in der Startseite) und mit rahmen.js davor
const app = readFileSync(join(von, 'index.html'), 'utf8');
if (!app.includes('["demo-api.js",')) throw new Error('Ladeseite der Demo hat sich geändert');
writeFileSync(join(nach, 'app.html'), '<!DOCTYPE html>\n' + app.replace('["demo-api.js",', '["rahmen.js",'));
// Kartenbilder von außen lädt die Demo nicht: neutrale Kachel statt leerer Fläche
let karten = 0;
for (const f of readdirSync(join(nach, 'js'))) {
  const p = join(nach, 'js', f), c = readFileSync(p, 'utf8'), n = c.replaceAll('`https://tile.openstreetmap.org/${', '`${window.__BM_BASE}bilder/karte.svg#${');
  if (n !== c) { karten++; writeFileSync(p, n); }
}
if (!karten) throw new Error('Kartenadresse in der App hat sich geändert');
writeFileSync(join(nach, 'bilder/karte.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#E9EEF6"/><path d="M0 60H256M0 188H256M70 0V256M196 0V256" stroke="#fff" stroke-width="9"/><path d="M0 124H256M132 0V256" stroke="#fff" stroke-width="4"/><text x="133" y="160" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#6B7894">Karte nur in der echten App</text></svg>`);
console.log('✓ Presse-Demo gebaut: ' + nach);
