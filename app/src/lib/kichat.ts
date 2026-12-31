/* KI-Assistent der normalen Ansicht (customer/ki.tsx, Wunsch Eigentümer 31.12.2026): dasselbe Gespräch wie „Sprechen“ (lib/gespraech.ts), hier mit „du“,
 * mit Orten und Maßen aus dem ersten Satz und mit KI auch bei späteren Antworten. Reine Regeln, ohne React.
 * Adresse, Name und Nummer fragt das Gespräch mit festen Regeln ab, diese Antworten gehen nie an die KI (AI_STEPS). Test: e2e/tests/app/ki-assistent.spec.ts */
import type { AiSuggestion } from './ai';
import { question, stepOf, type Data, type Env, type Heard, type Step, type Talk } from './gespraech';

/* ---------- „Sie“ → „du“ für die festen Texte aus gespraech.ts und wegweiser.ts; der Test prüft jeden davon ---------- */
const WORDS: [RegExp, string][] = [
  [/Im nächsten Schritt sagen Sie uns/g, 'Im nächsten Schritt sagst du uns'], [/Bitte sagen Sie sie noch einmal/g, 'Bitte sag sie noch einmal'], [/Bitte sehen Sie alles/g, 'Bitte sieh dir alles'],
  [/Den geben Sie bitte der Person weiter/g, 'Den gibst du bitte der Person weiter'], [/wenn Sie selbst auf (.+?) tippen/g, 'wenn du selbst auf $1 tippst'], [/die Sie schon kennen/g, 'die du schon kennst'], [/bevor Sie zusagen/g, 'bevor du zusagst'],
  [/Sagen Sie bitte/g, 'Sag mir bitte'], [/Bitte sagen Sie Straße/g, 'Bitte sag mir Straße'], [/Bitte nennen Sie/g, 'Bitte nenn mir'], [/Sagen Sie/g, 'Sag'], [/sagen Sie/g, 'sag'], [/Rufen Sie/g, 'Ruf'], [/rufen Sie/g, 'ruf'], [/Geben Sie/g, 'Gib'], [/Legen Sie/g, 'Leg'],
  [/wählen Sie/g, 'wähl'], [/Öffnen Sie/g, 'Öffne'], [/schreiben Sie/g, 'schreib'], [/Fragen Sie/g, 'Frag'], [/Brauchen Sie/g, 'Brauchst du'], [/[Mm]öchten Sie/g, 'möchtest du'], [/Sind Sie/g, 'Bist du'], [/Sie sind/g, 'Du bist'], [/Sie können/g, 'Du kannst'], [/können Sie/g, 'kannst du'],
  [/Sie bekommen/g, 'Du bekommst'], [/Sie sehen/g, 'Du siehst'], [/sehen Sie/g, 'siehst du'], [/finden Sie/g, 'findest du'], [/erreichen Sie/g, 'erreichst du'], [/für Sie/g, 'für dich'], [/\bIhnen/g, 'dir'],
  [/\bIhre(r|n|m)? (?=[A-ZÄÖÜ])/g, 'deine$1 '],
];
export const du = (text: string) => WORDS.reduce((t, [re, by]) => t.replace(re, by), text).replace(/(^|[.?!] |: )([a-zäöü])/g, (_, a: string, b: string) => a === ': ' ? a + b : a + b.toUpperCase());

/* ---------- Aus dem ersten Satz ---------- */
const NUM = '(\\d{1,3}(?:[.,]\\d{1,2})?|einen|eineinhalb|anderthalb|zwei|zweieinhalb|drei|vier|fünf)';
/** „Die ist 2 Meter“ → „2 Meter“: Hinweis für den Kurier */
export function measureIn(said: string): string | null {
  const all = said.match(new RegExp(`(?<![\\wäöüß])${NUM}(?:\\s*(?:x|×|mal)\\s*${NUM}){0,2}\\s*(?:meter|m|zentimeter|cm)(?![\\wäöüß²])(?:\\s*(?:lang|breit|hoch|tief))?(?:\\s*(?:fünfzig|zwanzig|achtzig|\\d{2})(?![\\d]))?`, 'gi'));
  return all ? all.map(x => x.replace(/\s+/g, ' ').trim()).join(', ').slice(0, 80) : null;
}
const NOT_TOWN = /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Holz|Leder|Metall|Glas|Hause?|Unten|Oben|Meiner?|Meinem|Uhr|Ikea|Ebay|Kleinanzeigen|Morgens|Abends)$/i;
/** „von Köln … bis nach Darmstadt“ → Orte, wie sie gesagt wurden. Ob es sie gibt, prüft die Seite */
export function routeIn(said: string): { from?: string; to?: string } {
  const town = (re: RegExp) => { for (const m of said.matchAll(re)) if (!NOT_TOWN.test(m[1].split(' ')[0])) return m[1]; return undefined; }, T = '([A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?(?: (?:am|an der|im) [A-ZÄÖÜ][a-zäöüß]+| Hbf)?)(?![A-Za-zäöüß])';
  return { from: town(new RegExp(`(?<![A-Za-zäöüß])(?:[Vv]on|[Aa]us|[Ii]n) ${T}`, 'g')), to: town(new RegExp(`(?<![A-Za-zäöüß])(?:[Nn]ach|bis) ${T}`, 'g')) };
}

/* ---------- Fragen ---------- */
export type Towns = { from?: string; to?: string };
export function ask(t: Talk, env: Env, towns: Towns): ReturnType<typeof question> {
  const q = question(t, env), step = stepOf(t, env), home = q.options.length > 0;
  const text = step === 'was' ? 'Was brauchst du?' : step === 'wasOk' ? `Es geht um: ${t.d.title}. Stimmt das?`
    : step === 'abholort' && !t.d.pickup.street && !t.d.pickup.zip ? `${towns.from ? `Wo genau in ${towns.from}` : 'Wo'} soll es abgeholt werden? Schreib mir bitte Straße, Hausnummer und Postleitzahl.${home ? ' Oder ist es bei dir zu Hause?' : ''}`
      : step === 'ziel' && !t.d.drop.street && !t.d.drop.zip ? `An welche Adresse${towns.to ? ` in ${towns.to}` : ''} darf es gehen? Straße, Hausnummer und Postleitzahl bitte.${home ? ' Oder zu dir nach Hause?' : ''}`
        : step === 'fertig' ? 'Super, ich habe alles. Ich öffne dir jetzt die Übersicht. Schau noch einmal drüber, abgeschickt wird erst mit deinem Tipp.' : du(q.text);
  return { ...q, text };
}

/* ---------- KI bei späteren Antworten ---------- */
const AI_STEPS: Step[] = ['groesse', 'montage', 'tragen', 'tag', 'uhr'];
/** Darf diese Antwort an die KI? Nur beim Gegenstand und bei Größe, Montage, Helfern und Zeit, nie bei Adresse, Name oder Nummer */
export const aiMay = (step: Step) => step === 'was' || AI_STEPS.includes(step);
/** Feste Regeln haben die Antwort nicht verstanden: übernehmen, was die KI zu dieser Frage gefunden hat */
export function withAiLater(before: Talk, h: Heard, s: AiSuggestion, env: Env): Heard {
  const step = stepOf(before, env), day = s.day && env.days.includes(s.day) ? s.day : undefined, on = day ?? before.d.day, slot = on && s.slot && env.slots(on).includes(s.slot) ? s.slot : undefined;
  const x: Partial<Data> | null = step === 'groesse' && s.size ? { size: s.size } : step === 'montage' && s.assembly ? { assembly: s.assembly } : step === 'tragen' && s.helpers !== undefined ? { helpers: s.helpers }
    : step === 'tag' && day ? { day, slot } : step === 'uhr' && slot ? { slot } : null;
  return x ? { talk: { ...before, d: { ...before.d, ...x }, past: [...before.past, before.d].slice(-30), misses: 0 }, lead: '' } : h;
}
