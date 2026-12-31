/* Tag und Uhrzeit aus den Worten des Kunden (KI-Gespräch). Feste Regeln statt KI: Eine genannte Uhrzeit wird nie in ein anderes Zeitfenster
 * verschoben, relative Tage werden ab heute gerechnet, Unklares wird nachgefragt. Umlaute in Mustern nur als \uXXXX (Browser-Demo). */
import { SLOTS } from './domain.ts';

const WEEK = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const plain = (s: string) => s.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss').replace(/\s+/g, ' ');
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export type DayHeard = { day?: string; ask?: string; named: boolean };
/** named: In der Nachricht steht überhaupt ein Tag (dann darf die KI ihn setzen) */
export function dayFrom(said: string, today: string, days: string[]): DayHeard {
  const s = plain(said).replace(/\bguten morgen\b/g, ' '), ok = (iso: string): DayHeard => days.includes(iso) ? { day: iso, named: true } : { named: true, ask: 'So weit im Voraus geht es noch nicht, h\u00f6chstens 14 Tage. Welcher Tag passt dir?' };
  if (/\buebermorgen\b/.test(s)) return ok(addDays(today, 2));
  const names = WEEK.filter(w => new RegExp(`\\b${w}(?:s)?\\b`).test(s));
  if (names.length > 1 || (names.length === 1 && /\boder\b/.test(s) && /\b(heute|morgen)\b/.test(s))) return { named: true, ask: 'Welcher Tag soll es genau sein?' };
  if (names.length === 1) {
    const w = WEEK.indexOf(names[0]), next = /\bnaechst\w*\b|\bkommend\w*\b/.test(s);
    const isToday = new Date(today + 'T12:00:00Z').getUTCDay() === w;
    if (isToday && !next) return { named: true, ask: 'Meinst du heute oder in einer Woche?' };
    for (let i = 1; i <= 7; i++) if (new Date(addDays(today, i) + 'T12:00:00Z').getUTCDay() === w) return ok(addDays(today, i));
  }
  if (/\bheute\b/.test(s)) return ok(today);
  if (/\bmorgen\b/.test(s) && !/\b(am|jeden|in der) morgen\b/.test(s)) return ok(addDays(today, 1));
  return { named: /\b(egal|bald\w*|sofort|jederzeit)\b|\b\d{1,2}\.\s?(\d{1,2}\b|januar|februar|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)|\bwochenende\b|\bwoche\b|\b(am|den|der) \d{1,2}\./.test(s) };
}

export type TimeHeard = { time?: string; slot?: string; ask?: string; named: boolean };
const hours = () => `zwischen ${Number(SLOTS[0].slice(0, 2))} und ${Number(SLOTS.at(-1)!.slice(6, 8))} Uhr`;
/** bare: Gerade wurde nach der Uhrzeit gefragt, dann reicht „15“ */
export function timeFrom(said: string, bare = false): TimeHeard {
  const s = plain(bare && /^\s*\d{1,2}[.!]?\s*$/.test(said) ? `${said.replace(/\D/g, '')} uhr` : said), early = /\b(frueh|morgens|vormittag\w*)\b/.test(s), pm = (h: number) => h >= 1 && h <= 7 && !early ? h + 12 : h;
  const slotOf = (h: number) => SLOTS.find(x => h >= Number(x.slice(0, 2)) && h < Number(x.slice(6, 8)));
  const range = /\b(?:zwischen|von) (\d{1,2})(?::\d\d)?(?: uhr)? (?:und|bis) (\d{1,2})(?::\d\d)? ?uhr\b/.exec(s) ?? /\b(\d{1,2}) ?(?:-|\u2013|bis) ?(\d{1,2}) uhr\b/.exec(s);
  if (range) {
    const from = pm(Number(range[1])), to = pm(Number(range[2])), slot = slotOf(from);
    return slot && to <= Number(slot.slice(6, 8)) ? { slot, named: true } : { named: true, ask: `Abgeholt wird in einem Fenster von zwei Stunden, ${hours()}. Welches passt dir am besten?` };
  }
  if (/\b(?:bis|spaetestens|vor) (?:um )?\d{1,2}(?::\d\d)? ?uhr\b/.test(s)) return { named: true, ask: 'Ab wann kann abgeholt werden?' };
  const half = /\bhalb (\d{1,2})\b(?! (?:meter|kilo|kg|stunde))/.exec(s);
  const m = half ?? /\b(\d{1,2})(?:[:.](\d\d))? ?uhr\b/.exec(s) ?? /\b(?:um|gegen) (\d{1,2})(?:[:.](\d\d))?(?=$| herum| rum|[,.!?])/.exec(s);
  if (m) {
    const h = pm(Number(m[1]) - (half ? 1 : 0)), min = half ? '30' : m[2] ?? '00', slot = slotOf(h);
    if (h > 23 || Number(min) > 59) return { named: false };
    return slot ? { time: `${String(h).padStart(2, '0')}:${min}`, slot, named: true } : { named: true, ask: `Um diese Zeit geht es leider nicht, m\u00f6glich ist es ${hours()}. Wann passt es dir?` };
  }
  return { named: /\b(uhr|frueh|morgens|vormittags?|mittags?|nachmittags?|abends?|egal|jederzeit|zeitfenster)\b/.test(s) };
}
