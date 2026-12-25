/* Ansicht „Einfach & groß“ (Nachtest 25.12.2026, Punkt 3): Überall „Sie“. Jeder Text der App und jede Meldung vom Server wird umgestellt und danach auf Reste von „du“ geprüft. */
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { sie } from '../../../app/src/lib/sie';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
/** Texte aus dem Quelltext: Zeichenketten und Text zwischen Elementen; ${…} wird zu einem Namen */
function texts(file: string): string[] {
  const src = readFileSync(join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const out: string[] = [];
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) out.push(m[1] ?? m[2]);
  for (const m of src.matchAll(/`((?:[^`\\]|\\.)*)`/g)) out.push(m[1].replace(/\$\{[^{}]*\}/g, 'Kim'));
  for (const m of src.matchAll(/>([^<>{}=;]*[A-Za-zÄÖÜäöüß]{2}[^<>{}=;]*)</g)) out.push(m[1]);
  return out.map(t => t.replaceAll('\\n', '\n').trim()).filter(t => /[a-zäöüß] |^[A-ZÄÖÜ][a-zäöüß]+/.test(t) && !/\$\{|=>|className|^SELECT|^INSERT|^UPDATE|^DELETE/.test(t));
}
const DU = /(^|[^A-Za-zÄÖÜäöüß])(du|dir|dich|dein(e|en|em|er|es|s)?|hast|bist|kannst|willst|möchtest|musst|darfst|wirst|siehst|bekommst|gibst|brauchst|findest)(?![A-Za-zÄÖÜäöüß])/i;
/** Aufforderungen mit „du“ am Anfang eines Satzes */
const DO = /(^|[.!?\n–] ?)(Wähle|Gib|Schreib|Schreibe|Prüfe|Bestätige|Tippe|Melde|Lade|Füge|Schick|Nenne|Zeig|Zeige|Beschreibe|Bewerte|Öffne|Warte|Versuche) /;
/** Nicht für Kunden: Kurier-, Laden- und Marktplatzseiten; sie.ts und wegweiser.ts enthalten die Regeln selbst */
const OTHER = /\/(driver|shop|local|market|prototype)\/|lib\/(sie|wegweiser|regeln|places|company|local\w*|market)\.ts|TeamInvite|ShopDesk|ShopManage|Local|console/;

test('„Sie“ in allen Texten der Kundenansicht und in allen Meldungen vom Server', () => {
  const left: string[] = []; let changed = 0;
  for (const f of [...files('app/src'), ...files('backend/src')].filter(f => !OTHER.test(f))) for (const t of texts(f)) {
    const s = sie(t); if (s !== t) changed++;
    const hit = DU.exec(s) ?? DO.exec(s);
    if (hit) left.push(`${f}: „${hit[2]}“ in: ${s.slice(0, 160)}`);
  }
  expect(left).toEqual([]);
  expect(changed).toBeGreaterThan(400); // sonst hat die Suche nichts gefunden
});

test('Beispiele, die leicht schiefgehen', () => {
  const pairs: [string, string][] = [
    ['Du bekommst Angebote', 'Sie bekommen Angebote'], ['Wähle dein Zeitfenster', 'Wählen Sie Ihr Zeitfenster'], ['Gib den Code nicht vorab weiter.', 'Geben Sie den Code nicht vorab weiter.'],
    ['Bitte gib deine Handynummer an.', 'Bitte geben Sie Ihre Handynummer an.'], ['Ich bestätige die Übergabe', 'Ich bestätige die Übergabe'], ['Der Kurier bringt es dir.', 'Der Kurier bringt es Ihnen.'], ['Suche', 'Suche'],
  ];
  for (const [du, want] of pairs) expect(sie(du)).toBe(want);
});
