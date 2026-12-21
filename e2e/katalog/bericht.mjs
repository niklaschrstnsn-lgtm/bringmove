#!/usr/bin/env node
/* Erzeugt aus dem Seitenrundgang (e2e/katalog-out/rundgang.jsonl + Bilder) den Seitenkatalog unter docs/pruefung/.
 * Aufruf: node e2e/katalog/bericht.mjs [Ausgabeordner, Standard docs/pruefung] [Lauf-Name, Standard Datum]
 * Grundlage für die Vollständigkeit sind die Routendateien in app/src/app (ohne _layout) und die Hauptnavigation der Konsole. */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = join(root, 'e2e/katalog-out');
const out = resolve(root, process.argv[2] ?? 'docs/pruefung');
const lauf = process.argv[3] ?? new Date().toISOString().slice(0, 10);
const bilder = join(out, 'screenshots', lauf);

const zeilen = readFileSync(join(src, 'rundgang.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));

// Alle App-Routen aus den Dateien
const appDir = join(root, 'app/src/app');
const walk = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const appRouten = walk(appDir).filter(f => f.endsWith('.tsx') && !f.endsWith('_layout.tsx')).map(f => relative(appDir, f).replace(/\.tsx$/, '')).sort();

// Konsolen-Ansichten aus der Hauptnavigation + Detailansichten + Anmeldung
const consoleJs = readFileSync(join(root, 'backend/console/console.js'), 'utf8');
const navBlock = consoleJs.slice(consoleJs.indexOf('const NAV = ['), consoleJs.indexOf('];', consoleJs.indexOf('const NAV = [')));
const nav = [...navBlock.matchAll(/\['(#\/[a-z-]*|jarvis\.html)', '([^']+)'/g)].map(m => [m[1], m[2]]);
const konsoleRouten = [['login', 'Anmeldung'], ...nav, ['#/konto', 'Mein Konto'], ['#/orders/:id', 'Auftrag im Detail'], ['#/tickets/:id', 'Ticket im Detail'], ['#/users/:id', 'Nutzer im Detail'], ['#/chats/:id', 'Support-Chat mit Nutzer']];

mkdirSync(bilder, { recursive: true });
const link = datei => {
  if (!datei) return '';
  const ziel = join(bilder, datei);
  mkdirSync(join(ziel, '..'), { recursive: true });
  if (existsSync(join(src, datei))) copyFileSync(join(src, datei), ziel);
  return `[Bild](screenshots/${lauf}/${datei})`;
};
const zelle = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

function tabelle(bereich, routen) {
  let aufgenommen = 0;
  const rows = routen.map(([route, name]) => {
    const e = zeilen.filter(z => z.bereich === bereich && z.route === route);
    const ok = e.filter(z => z.datei);
    const fehler = e.filter(z => z.fehler);
    if (ok.length) aufgenommen++;
    const status = ok.length ? `aufgenommen (${ok.length})` : fehler.length ? 'nicht erreicht' : 'nicht erreicht (kein Weg im Rundgang)';
    const zustand = ok.map(z => `${z.rolle}: ${z.zustand}${z.weg === 'direkt angesprungen' ? ' *(direkt angesprungen)*' : ''}`).join('<br>') || fehler.map(z => `Fehler: ${z.fehler.split('\n')[0]}`).join('<br>');
    const bilderLinks = ok.map(z => link(z.datei)).join(' ');
    const elemente = [...new Set(ok.flatMap(z => z.bedienelemente ?? []))].slice(0, 25).join(' · ');
    return `| \`${route}\`${name ? ` ${zelle(name)}` : ''} | ${status} | ${zelle(zustand)} | ${bilderLinks} | ${zelle(elemente)} |`;
  });
  return { aufgenommen, md: ['| Route | Status | Rolle und Zustand | Screenshots | Sichtbare Bedienelemente (automatisch erfasst) |', '|---|---|---|---|---|', ...rows].join('\n') };
}

const app = tabelle('app', appRouten.map(r => [r, '']));
const kon = tabelle('konsole', konsoleRouten);
const fehlerListe = zeilen.filter(z => z.fehler);

const md = `# Seitenkatalog BringMove – Lauf ${lauf}

Automatisch erzeugt von \`e2e/katalog/bericht.mjs\` aus dem Seitenrundgang \`e2e/katalog/rundgang/\`. **Nicht von Hand bearbeiten**: neu erzeugen.

## Was dieser Katalog ist und was nicht
- Er zeigt jede Route der App (Dateien in \`app/src/app\`, ohne \`_layout\`) und jede Ansicht der Support-Konsole mit Screenshot, Rolle und Zustand.
- **App:** aufgenommen in der **Browser-Demo** (Web-Export der Expo-App, Backend im Browser, leere Datenbank). Kein natives Android/iOS, kein echtes Handy, keine echten Dienste (SMS, E-Mail, Zahlung, Karten).
- **Konsole:** echter Server mit frischer Datenbank; Testdaten entstehen nur über die API (Testzahlung, kein echtes Geld).
- **Kartenkacheln** (OpenStreetMap) können in der Prüfumgebung fehlen. Leere Kartenflächen sind dann kein App-Fehler.
- *direkt angesprungen* heißt: Die Seite wurde innerhalb der App per Adresse geöffnet, nicht über die Bedienung. Ob die Seite über die Bedienung erreichbar ist, zeigen die Klicktests (\`e2e/tests\`), nicht dieser Katalog.
- **Kein Test:** Der Rundgang prüft keine Inhalte. Ein Bild beweist nur, dass die Seite in diesem Zustand angezeigt wurde.
- Bedienelemente: automatisch aus den sichtbaren Knöpfen, Links, Reitern und Feldern gelesen; Auswahl, nicht vollständig.

## Abdeckung
| Bereich | Routen/Ansichten | aufgenommen | nicht erreicht |
|---|---|---|---|
| App | ${appRouten.length} | ${app.aufgenommen} | ${appRouten.length - app.aufgenommen} |
| Konsole | ${konsoleRouten.length} | ${kon.aufgenommen} | ${konsoleRouten.length - kon.aufgenommen} |

## App (${appRouten.length} Routen)
${app.md}

## Support-Konsole (${konsoleRouten.length} Ansichten)
${kon.md}

## Protokollierte Fehler im Rundgang (${fehlerListe.length})
${fehlerListe.length ? fehlerListe.map(z => `- \`${z.bereich}:${z.route}\` (${z.rolle}, ${z.zustand}): ${zelle(z.fehler.split('\n')[0])}`).join('\n') : 'Keine.'}
`;
writeFileSync(join(out, `SEITENKATALOG_${lauf}.md`), md);
console.log(`Seitenkatalog: ${join(out, `SEITENKATALOG_${lauf}.md`)} · App ${app.aufgenommen}/${appRouten.length} · Konsole ${kon.aufgenommen}/${konsoleRouten.length} · Fehler ${fehlerListe.length}`);
