#!/usr/bin/env node
/* Erzeugt aus katalog-out/klickwege/ (klickwege.jsonl + Bilder) die Übersicht KLICKWEGE.md mit eingebetteten Bildern.
 * Aufruf: node e2e/katalog/klickwege/bericht.mjs <Ausgabeordner> */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = join(root, 'e2e/katalog-out/klickwege');
const out = resolve(root, process.argv[2] ?? 'docs/app-ansicht');
const zeilen = readFileSync(join(src, 'klickwege.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));

const wege = new Map();
for (const z of zeilen) { if (!wege.has(z.weg)) wege.set(z.weg, { titel: z.titel, rolle: z.rolle, schritte: [] }); wege.get(z.weg).schritte.push(z); }

let md = `# Klickwege der App\n\nAutomatisch erzeugt aus \`e2e/katalog/klickwege/\` (Browser-Demo, leere Datenbank, nur Testdaten und Testzahlung). **Nicht von Hand bearbeiten**: neu erzeugen.\n\n`;
md += `**So liest du die Bilder:** Jeder Schritt zeigt den Bildschirm so, wie man ihn sieht. Das Element, auf das als Nächstes getippt wird, ist **rot umrandet**. Darunter steht, was getippt wird; das nächste Bild zeigt, wohin es führt.\n\n`;
md += `## Übersicht\n\n| Nr. | Weg | Rolle | Schritte | Status |\n|---|---|---|---|---|\n`;
for (const [id, w] of wege) {
  const ok = w.schritte.filter(s => !s.fehler).length, f = w.schritte.find(s => s.fehler);
  md += `| ${id.slice(0, 2)} | [${w.titel}](#${id}) | ${w.rolle} | ${ok} | ${f ? '⚠️ abgebrochen' : 'vollständig'} |\n`;
}
for (const [id, w] of wege) {
  md += `\n---\n\n<a id="${id}"></a>\n## ${id.slice(0, 2)} · ${w.titel}\n\n**Rolle:** ${w.rolle}\n\n`;
  for (const s of w.schritte) {
    if (s.fehler) { md += `> ⚠️ **Aufnahme hier abgebrochen** (Schritt ${s.nr}): ${s.fehler.replace(/\|/g, '/')}\n\n`; continue; }
    const ziel = join(out, 'klickwege', s.datei);
    mkdirSync(join(ziel, '..'), { recursive: true });
    if (existsSync(join(src, s.datei))) copyFileSync(join(src, s.datei), ziel);
    md += `### Schritt ${s.nr}: ${s.zeigt}\n\n<img src="klickwege/${s.datei}" width="300" alt="${s.zeigt.replace(/"/g, '')}">\n\n`;
    md += `Adresse: \`${s.url}\`${s.aktion ? `  \n➡️ **${s.aktion}**` : ''}\n\n`;
  }
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'KLICKWEGE.md'), md);
console.log(`Klickwege: ${wege.size} Wege, ${zeilen.filter(z => !z.fehler).length} Schritte, ${zeilen.filter(z => z.fehler).length} Abbrüche → ${join(out, 'KLICKWEGE.md')}`);
