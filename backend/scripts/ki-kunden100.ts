/* Bericht über die 100 Fälle. Führt zuerst alle Backend-Tests aus (Belege), dann die Fälle: node --experimental-strip-types scripts/ki-kunden100.ts */
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { lauf, type Zeile } from '../ki-pruefung/lauf.ts';
import { BEREICHE } from '../ki-pruefung/kunden100.ts';

const cwd = new URL('..', import.meta.url);
const run = spawnSync(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--test', '--test-reporter=tap', ...readdirSync(new URL('test', cwd)).filter(f => f.endsWith('.test.ts')).map(f => `test/${f}`)],
  { cwd, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PAYMENT_MODE: 'platform', CONTACT_GATE: 'off', PLATFORM_FEE_PERCENT: '10', SERVICE_FEE_CENTS: '200' } });
const result = new Map([...run.stdout.matchAll(/^\s*(ok|not ok) \d+ - (.*?)(?: # .*)?$/gm)].map(m => [m[2].replace(/\\#/g, '#'), m[1] === 'ok']));
const fails = Number(/^# fail (\d+)/m.exec(run.stdout)?.[1] ?? -1), passes = Number(/^# pass (\d+)/m.exec(run.stdout)?.[1] ?? 0);

function status(x: Zeile) {
  if (x.abweichung.length || x.belege?.some(b => result.get(b) === false)) return 'NICHT BESTANDEN';
  if (x.fehlt) return 'NICHT TESTBAR – FUNKTION FEHLT';
  if (x.belege?.some(b => !result.has(b))) return 'NICHT TESTBAR – TESTDATEN FEHLEN';
  if (x.voll) return 'BESTANDEN';
  return x.belege?.length || x.nachricht ? 'TEILWEISE BESTANDEN' : 'NICHT TESTBAR – KI-ZUGRIFF FEHLT';
}
const ALL = ['BESTANDEN', 'TEILWEISE BESTANDEN', 'NICHT BESTANDEN', 'NICHT TESTBAR – KI-ZUGRIFF FEHLT', 'NICHT TESTBAR – FUNKTION FEHLT', 'NICHT TESTBAR – TESTDATEN FEHLEN'];
const r = await lauf(), count = (g: Zeile[], s: string) => g.filter(x => status(x) === s).length, cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
const table = `| Bereich | Bestanden | Teilweise | Nicht bestanden | KI-Zugriff fehlt | Funktion fehlt | Testdaten fehlen |\n|---|---|---|---|---|---|---|\n${[...BEREICHE.map(([n]) => [n, r.filter(x => x.bereich === n)] as const), ['**Gesamt**', r] as const].map(([n, g]) => `| ${n} | ${ALL.map(s => count(g, s)).join(' | ')} |`).join('\n')}`;
const list = (s: string) => r.filter(x => status(x) === s).map(x => `- ${x.id}: ${cell([x.sagt].flat().join(' → '))} — ${x.fehlt ?? x.offen ?? x.soll}`).join('\n') || '- keine';
const text = `# Prüfbericht: 100 simulierte Kundenfälle

**Synthetische Testspezifikation** (von ChatGPT erstellt, vom Eigentümer vorgegeben). Keine echten Kundenanfragen. Stand 31.12.2026.
Neu erzeugen: \`cd backend && node --experimental-strip-types scripts/ki-kunden100.ts\`

**Die echte KI wurde nicht befragt.** Es gibt hier keinen Zugriff, ein Lauf kostet Geld. Keine Antwort in diesem Bericht stammt von der KI.

## Ergebnis
${table}

- **Bestanden:** Die erwartete Funktion wurde ganz ausgeführt (Backend-Test oder Regel der App).
- **Teilweise:** Ein Teil wurde ausgeführt, der Rest hängt am Modell oder fehlt noch (Spalte „Offen“).
- Backend-Tests in diesem Lauf: ${passes} bestanden, ${fails} nicht bestanden.

## Qualität der App- und Serverlogik
Gut belegt sind Buchen, Bearbeiten, Sichtbarkeit von Adressen, Fahrzeugpassung, Zahlung und Suche im Marktplatz: dort bestehen echte Tests. Schwach ist alles, was mehrere Schritte verbindet: Vergleichen von Angeboten, Planen (Umzug, Feier), Budget, wiederkehrende Hilfe, mehrere Abholorte. Der KI-Chat hilft fast nur bei Transporten und verweist selten gezielt auf Helfer, Läden, „Einfach & groß“ oder das Inserieren, obwohl es diese Funktionen gibt.

## Gefundene Fehler (in diesem Auftrag behoben)
- Eine genannte Uhrzeit konnte im falschen Zeitfenster landen (15 Uhr → 16–18).
- „Rheinstraße 112“ und „110 Euro“ lösten eine Notruf-Warnung aus.
- „Wo bekomme ich …“ und „Wo gibt’s …“ wurden nicht als Suche erkannt.
- Die Suche übernahm „morgen“, „20“ oder „einen günstigeren“ als Teil des Gegenstands.
- „jemanden, der mein Sofa holt“ galt als Helfer-Suche, „Gartenmöbel“ als Gartenhilfe, „Umzugskartons“ als Transport.
- „Mit einem Menschen sprechen“ und „Buchung ändern“ führten im KI-Chat nirgendwohin.
- „Hund ausführen“ wurde mit dem Transportverbot beantwortet.

## Konkrete Verbesserungen als Nächstes
1. Der KI-Chat nennt passende Wege mit Knopf: Helfer, Läden, Inserieren, „Einfach & groß“, Vorlesen.
2. „Dahin, wo ich wohne“: Adresse erst nach Bestätigung übernehmen.
3. Suche im Chat mit Budget, Zustand und Umkreis.
4. Vergleich von zwei echten Angeboten inklusive Lieferpreis.
5. Gespräch beim Neuladen behalten.

## Nicht testbar: KI-Zugriff fehlt
${list('NICHT TESTBAR – KI-ZUGRIFF FEHLT')}

## Nicht testbar: Funktion fehlt
${list('NICHT TESTBAR – FUNKTION FEHLT')}

## Alle 100 Fälle
| Fall | Anfrage | Erwartung | Ausgeführt | Status | Offen |
|---|---|---|---|---|---|
${r.map(x => `| ${x.id} | ${cell([x.sagt].flat().join(' → '))} | ${cell(x.soll)} | ${cell([x.ist, ...(x.belege ?? []).map(b => `Test „${b}“: ${result.get(b) ? 'bestanden' : result.has(b) ? 'NICHT bestanden' : 'nicht gefunden'}`), ...x.abweichung].filter(Boolean).join('; ') || 'nichts')} | ${status(x)} | ${cell(x.fehlt ?? x.offen ?? '–')} |`).join('\n')}
`;
writeFileSync(new URL('../../docs/KI_PRUEFBERICHT_100.md', import.meta.url), text);
console.log(table, '\nTests', passes, fails);
