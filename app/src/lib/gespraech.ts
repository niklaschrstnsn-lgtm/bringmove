/* „Sprechen wie am Telefon“ (Ansicht „Einfach & groß“): feste Fragen, feste Regeln, kein Sprachmodell. Hier steht nur das Verstehen,
 * die Seite dazu ist customer/sprechen.tsx. Der Reihe nach wird gefragt, was in den Angaben noch fehlt; am Ende geht alles in die Übersicht
 * von customer/anfrage.tsx. Abgeschickt wird nur dort und nur mit dem Knopf. Notfall, Betrug, Personen und Verbotenes: lib/wegweiser.ts.
 * Test: e2e/tests/app/sprechen.spec.ts */
import { DISTRICTS, floorLabel, sizeName, textGuess } from './format';
import { ASK_ITEM, itemRule } from './regeln';
import { thingOf, wayFor, type Way } from './wegweiser';
import type { AiSuggestion } from './ai';

type Spot = { street?: string; zip?: string; /** vom Kunden bestätigt */ ok?: boolean; floor?: number; lift?: boolean };
export type Data = { title?: string; titleOk?: boolean; itemOk?: string; size?: string; assembly?: string; pickup: Spot; /** '' = unbekannt */ person?: string; /** '' = keine Nummer */ phone?: string; phoneOk?: boolean; drop: Spot; helpers?: number; /** JJJJ-MM-TT */ day?: string; slot?: string; /** Maße als Hinweis für den Kurier (kichat.ts) */ note?: string; /** genaue Wunschzeit HH:MM */ time?: string };
export type Step = 'was' | 'wasOk' | 'erlaubt' | 'groesse' | 'montage' | 'abholort' | 'abholortOk' | 'abholstock' | 'abhollift' | 'person' | 'nummer' | 'nummerOk' | 'ziel' | 'zielOk' | 'zielstock' | 'ziellift' | 'tragen' | 'tag' | 'uhr' | 'pruefen' | 'falsch' | 'fertig';
export type Talk = { d: Data; past: Data[]; misses: number; /** nach „Nein“ bei der Zusammenfassung */ wrong?: boolean; done?: boolean };
/** Was die Seite dazugibt: Adresse des Kunden, mögliche Tage und Zeiten, nachgeschlagene Postleitzahlen */
export type Env = { home?: { street: string; zip: string; floor?: number; elevator?: boolean } | null; days: string[]; slots: (day: string) => string[]; place: (zip: string) => { ok: boolean; name: string | null; problem: string | null } | undefined };
export type Option = { label: string; said: string };

export const newTalk = (): Talk => ({ d: { pickup: {}, drop: {} }, past: [], misses: 0 });
const plain = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- Zahlen ---------- */
const UNITS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwoelf', 'dreizehn', 'vierzehn', 'fuenfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS: Record<string, number> = { zwanzig: 20, dreissig: 30, vierzig: 40, fuenfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
function wordNumber(w: string): number | null {
  if (w === 'zwo') return 2;
  const u = UNITS.indexOf(w); if (u >= 0) return u;
  if (TENS[w]) return TENS[w];
  const m = /^(ein|zwei|drei|vier|fuenf|sechs|sieben|acht|neun)und(\w+)$/.exec(w);
  return m && TENS[m[2]] ? TENS[m[2]] + (m[1] === 'ein' ? 1 : UNITS.indexOf(m[1])) : null;
}
/** „Rheinstraße fünf“ → „Rheinstraße 5“ */
const withDigits = (s: string) => s.replace(/[A-Za-zÄÖÜäöüß]+/g, w => { const n = wordNumber(plain(w)); return n == null ? w : String(n); });

/* ---------- Ja und Nein ---------- */
const NO = /\b(nein|nee|ne|noe|nicht|falsch|kein\w*|niemals|stimmt nicht)\b/, YES = /\b(ja|jawohl|jo|jep|genau|richtig|stimmt|korrekt|klar|gern\w*|natuerlich|passt|in ordnung|okay|ok|sicher|doch|bitte)\b/;
export const yesNo = (said: string): boolean | null => { const s = plain(said); return NO.test(s) ? false : YES.test(s) ? true : null; };
const UNSURE = /\b(weiss (ich |es )?(\w+ )?nicht|weiss nicht|keine ahnung|unbekannt|egal|unsicher|kenne ich nicht)\b/;

/* ---------- Größe, Stockwerk ---------- */
export function sizeIn(said: string): string | null {
  const s = plain(said);
  if (/\b(sehr klein\w*|ganz klein\w*|winzig\w*|rucksack|handtasche|tasche|umschlag)\b/.test(s)) return 'XS';
  if (/\bnicht (so |sehr |besonders |ganz so )?gross\b|\b(mittel\w*|normal\w*|stuhl|kommode|halbwegs)\b/.test(s)) return 'M';
  if (/\b(gross\w*|riesig\w*|waschmaschine|schrank|sofa|sperrig\w*)\b/.test(s)) return 'L';
  if (/\b(klein\w*|karton|kiste|paket|schuhkarton)\b/.test(s)) return 'S';
  return null;
}
const ORDER = ['erst', 'zweit', 'dritt', 'viert', 'fuenft', 'sechst', 'siebt', 'acht', 'neunt', 'zehnt'];
export function floorIn(said: string): number | null {
  const s = plain(withDigits(said));
  if (/\b(keller|untergeschoss|souterrain)\b/.test(s)) return -1;
  if (/\b(erdgeschoss|parterre|ebenerdig|unten|eg)\b/.test(s)) return 0;
  const n = /\b(\d{1,2})\b/.exec(s); if (n) return Number(n[1]) <= 10 ? Number(n[1]) : null;
  const o = ORDER.findIndex(x => new RegExp(`\\b${x}e[nrms]?\\b`).test(s)); if (o >= 0) return o + 1;
  return null;
}
const liftIn = (said: string): boolean | null => { const s = plain(said); return !/\b(aufzug|fahrstuhl|lift)\b/.test(s) ? null : !/\b(ohne|kein\w*|nicht|nein)\b/.test(s); };

/* ---------- Adresse ---------- */
const DIGIT_ZIP = [/(?<!\d)\d{5}(?!\d)/, /(?<!\d)\d{2}[ .]\d{3}(?!\d)/, /(?<!\d)(?:\d ){4}\d(?!\d)/, /(?<!\d)\d{2} \d{2} \d(?!\d)/];
const NAMES: [RegExp, string][] = [[/\bbessungen\b/, '64285'], [/\bkranichstein\b/, '64289'], [/\barheilgen\b/, '64291'], [/\beberstadt\b/, '64297'], [/\bgriesheim\b/, '64347'], [/\bpfungstadt\b/, '64319'],
  [/\bdarmstadt (stadt)?mitte\b|\b(innenstadt|stadtmitte)\b/, '64283'], [/\bdarmstadt ost\b/, '64287'], [/\bdarmstadt nord\b/, '64293'], [/\bdarmstadt west\b/, '64295']];
const KIND = /(stra(ß|ss)e|str\.?|weg|platz|allee|gasse|ring|ufer|damm|pfad|steig|promenade|chaussee|landstr(aße)?|berg|hof|markt|graben|wiese|garten|feld)$/i;
const STOP = new Set('ich du er sie es wir ihr wohne wohnt wohnen bei beim meiner meinem meine mein unserer unserem seiner ihrer schwester bruder tochter sohn mutter vater freundin freund nachbarin nachbar enkel enkelin bekannten tante onkel ist das die der den dem in und nach zur zum zu von vom aus aber nein ja bitte also adresse abholen geholt gebracht bringen holen soll sollen es genau hier dort lautet heisst strasse:'.split(' '));
/** Straße mit Hausnummer und Postleitzahl aus einem gesprochenen Satz */
export function addressIn(said: string): { street?: string; zip?: string } {
  const read = (text: string) => {
    let rest = text, zip: string | undefined;
    for (const re of DIGIT_ZIP) { const m = re.exec(rest); if (m) { zip = m[0].replace(/\D/g, ''); rest = rest.slice(0, m.index) + ' , ' + rest.slice(m.index + m[0].length); break; } }
    rest = rest.replace(/\b(haus)?nummer\b|\bnr\.?(?= ?\d)/gi, ' ');
    const m = /^(.*?[A-Za-zÄÖÜäöüß.])[\s,]+(\d{1,4})(?:\s?([a-hA-H])(?![A-Za-zÄÖÜäöüß]))?(?!\d)/.exec(rest);
    let street: string | undefined, after = rest;
    if (m) {
      const words = m[1].split(/[\s,]+/).filter(Boolean), out: string[] = [];
      for (let i = words.length - 1; i >= 0 && out.length < 5; i--) {
        const w = plain(words[i]);
        if (out.length && /^(am|im|an|auf|unter|ober|hinter|vor)$/.test(w)) { if (!KIND.test(out.at(-1)!) || out.length > 1) out.unshift(words[i]); break; } // „Am Karlshof“, „An der Kirche“
        if (out.length && /^(der|den|dem)$/.test(w) && /^(an|auf|in|unter|hinter|vor)$/.test(plain(words[i - 1] ?? '')) && !KIND.test(out.at(-1)!)) { out.unshift(words[i - 1], words[i]); break; }
        if (STOP.has(w)) break;
        out.unshift(words[i]);
        if (/.{4,}/.test(words[i]) && KIND.test(words[i]) && !/^(stra(ß|ss)e|weg|platz|allee|gasse|ring|ufer|damm|markt)$/i.test(words[i])) { if (/(hof|berg|markt|graben|wiese|garten|feld|ufer|damm)$/i.test(words[i]) && /^(am|im)$/.test(plain(words[i - 1] ?? ''))) out.unshift(words[i - 1]); break; } // „Rheinstraße“ ist vollständig, „Heidelberger Straße“ braucht das Wort davor
      }
      const name = out.join(' ');
      if (name.replace(/[^A-Za-zÄÖÜäöüß]/g, '').length >= 3 && !/^(stra(ß|ss)e|weg|platz)$/i.test(name)) { street = `${name[0].toUpperCase()}${name.slice(1)} ${m[2]}${m[3] ? m[3].toLowerCase() : ''}`; after = rest.slice(m[0].length); }
    }
    if (!zip) zip = NAMES.find(([re]) => re.test(plain(after)))?.[1];
    return { street, zip };
  };
  const a = read(said); if (a.street && a.zip) return a;
  const b = read(withDigits(said)); return { street: a.street ?? b.street, zip: a.zip ?? b.zip };
}
const AT_HOME = /\b(bei mir|zu mir|(zu|nach) hause|daheim|meine (eigene )?(adresse|wohnung)|meiner (adresse|wohnung)|hier bei mir|bei uns|zu uns)\b/;

/* ---------- Telefonnummer, Name ---------- */
export function phoneIn(said: string): string | null {
  const t = said.replace(/\+\s?49/g, ' 0049 '), d = withDigits(t).replace(/\D/g, '').replace(/^0049/, '0').replace(/^00/, '0');
  return d.length ? d : null;
}
export function nameIn(said: string): string {
  const parts = said.trim().replace(/[.!?]+$/, '').split(/\b(?:heißt|heisst|ist|steht|lautet|heiße)\b/i);
  const t = parts.at(-1)!.replace(/^[\s,:]+/, '').replace(/^(der name|an der klingel|die|der|das|mein|meine|bei)\s+/i, '').trim();
  return t.slice(0, 60);
}

/* ---------- Tag und Uhrzeit ---------- */
const WEEK = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'], MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
/** days: mögliche Tage ab heute (JJJJ-MM-TT), today: heute. 'no' = verstanden, aber nicht möglich */
export function dayIn(said: string, days: string[], today: string): string | 'no' | null {
  const s = plain(withDigits(said)), plus = (n: number) => { const x = new Date(today + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, ok = (iso: string) => days.includes(iso) ? iso : 'no';
  if (/\buebermorgen\b/.test(s)) return ok(plus(2));
  if (/\b(heute|sofort|jetzt)\b/.test(s)) return ok(today);
  const inDays = /\bin (\d+|einer|einem) (tag\w*|woche\w*)\b/.exec(s); if (inDays) return ok(plus((/^\d/.test(inDays[1]) ? Number(inDays[1]) : 1) * (inDays[2].startsWith('w') ? 7 : 1)));
  const date = /\b(\d{1,2})(?:ten|sten)? (?:(\d{1,2})\b(?! uhr)|(januar|februar|maerz|april|mai|juni|juli|august|september|oktober|november|dezember))/.exec(s) ?? /\b(?:am|der|den|dem) (\d{1,2})(?! uhr|\d)\b/.exec(s);
  if (date) { const dd = Number(date[1]), mm = date[3] ? MONTHS.indexOf(date[3]) + 1 : date[2] ? Number(date[2]) : 0;
    for (let i = 0; i <= 366; i++) { const iso = plus(i); if (Number(iso.slice(8)) === dd && (!mm || Number(iso.slice(5, 7)) === mm)) return ok(iso); }
    return 'no'; }
  const w = WEEK.findIndex(x => new RegExp(`\\b${x}\\b`).test(s) || x === 'samstag' && /\bsonnabend\b/.test(s));
  if (w >= 0) { for (let i = /\bnaechst\w*\b/.test(s) ? 1 : 0; i < 8; i++) if (new Date(plus(i) + 'T12:00:00Z').getUTCDay() === w && (i > 0 || days.includes(today))) return ok(plus(i)); return 'no'; }
  if (/\bmorgen\b/.test(s) && !/\b(am|jeden) morgen\b/.test(s)) return ok(plus(1));
  if (/\b(egal|bald\w*|schnell\w*|moeglichst|frueh\w*moeglich|naechste\w* moeglich\w*)\b/.test(s)) return days.find(d => d > today) ?? days[0] ?? 'no';
  return null;
}
/** Zeitfenster zu einer Uhrzeit. bare: Eine Zahl allein ist die Uhrzeit (Antwort auf „Um wie viel Uhr?“) */
export function slotIn(said: string, slots: string[], bare = true): string | 'no' | null {
  const s = plain(withDigits(said)), at = (h: number) => slots.find(x => h >= Number(x.slice(0, 2)) && h < Number(x.slice(6, 8))) ?? 'no', early = /\b(frueh|morgens|vormittag\w*)\b/.test(s);
  const half = /\bhalb (\d{1,2})\b/.exec(s), m = half ?? /\b(?:zwischen|von) (\d{1,2})(?: uhr)? (?:und|bis) \d/.exec(s) ?? /\b(\d{1,2})(?: \d\d)? uhr\b/.exec(s) ?? /\b(?:um|ab|gegen|zwischen|von) (\d{1,2})\b/.exec(s) ?? (bare ? /\b(\d{1,2})\b/.exec(s) : null);
  if (m) { let h = Number(m[1]) - (half ? 1 : 0); if (h >= 1 && h <= 7 && !early) h += 12; return h > 24 ? null : at(h); }
  if (/\bnachmittag\w*\b/.test(s)) return at(14);
  if (/\bvormittag\w*\b/.test(s)) return at(10);
  if (/\bmittag\w*\b/.test(s)) return at(12);
  if (/\babend\w*\b/.test(s)) return at(18);
  if (/\b(frueh|morgens|am morgen)\b/.test(s)) return at(8);
  if (bare && /\b(egal|immer|jederzeit|ganz gleich)\b/.test(s)) return slots.includes('10:00–12:00') ? '10:00–12:00' : slots[0] ?? 'no';
  return null;
}

/* ---------- Ablauf ---------- */
const same = (a: Spot, b?: { street: string; zip: string } | null) => !!b && !!a.street && a.street === b.street.trim() && a.zip === b.zip;
export const furnitureIn = (d: Data) => textGuess(d.title ?? '')?.category === 'Möbel';
const askFor = (title?: string) => { const r = itemRule(title ?? ''); return r?.kind === 'ask' ? ASK_ITEM[r.group] : null; };
/** Die erste Angabe, die noch fehlt */
export function stepOf(t: Talk, env: Env): Step {
  const d = t.d, ask = askFor(d.title), home = same(d.pickup, env.home);
  if (t.done) return 'fertig';
  if (!d.title) return 'was';
  if (!d.titleOk) return 'wasOk';
  if (ask && d.itemOk !== ask) return 'erlaubt';
  if (!d.size) return 'groesse';
  if (furnitureIn(d) && d.assembly === undefined) return 'montage';
  if (!d.pickup.street || !d.pickup.zip) return 'abholort';
  if (!d.pickup.ok) return 'abholortOk';
  if (d.pickup.floor === undefined) return 'abholstock';
  if (d.pickup.floor > 0 && d.pickup.lift === undefined) return 'abhollift';
  if (!home && d.person === undefined) return 'person';
  if (!home && d.phone === undefined) return 'nummer';
  if (!home && d.phone && !d.phoneOk) return 'nummerOk';
  if (!d.drop.street || !d.drop.zip) return 'ziel';
  if (!d.drop.ok) return 'zielOk';
  if (d.drop.floor === undefined) return 'zielstock';
  if (d.drop.floor > 0 && d.drop.lift === undefined) return 'ziellift';
  if ((d.size === 'M' || d.size === 'L') && d.helpers === undefined) return 'tragen';
  if (!d.day) return 'tag';
  if (!d.slot) return 'uhr';
  return t.wrong ? 'falsch' : 'pruefen';
}
const yes: Option[] = [{ label: 'Ja', said: 'ja' }, { label: 'Nein', said: 'nein' }];
const opt = (...x: [string, string][]): Option[] => x.map(([label, said]) => ({ label, said }));
const dayName = (iso: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
const slotName = (s: string) => `zwischen ${Number(s.slice(0, 2))} und ${Number(s.slice(6, 8))} Uhr`;
const placeName = (zip: string, env: Env) => env.place(zip)?.name ?? DISTRICTS[zip] ?? '';
const full = (p: Spot, env: Env) => `${p.street}, ${p.zip} ${placeName(p.zip!, env)}`.trim();
const upstairs = (p: Spot) => p.floor === undefined ? '' : p.floor === 0 ? ', Erdgeschoss' : p.floor < 0 ? ', Keller' : `, ${p.floor}. Stock ${p.lift ? 'mit' : 'ohne'} Aufzug`;

export function question(t: Talk, env: Env): { text: string; options: Option[]; /** freie Antwort möglich (Eingabefeld) */ free?: boolean; digits?: boolean } {
  const d = t.d, step = stepOf(t, env), today = env.days[0];
  const spot = (p: Spot, what: string): string => p.street ? `Wie lautet die Postleitzahl von ${p.street}?` : p.zip ? 'Wie heißen Straße und Hausnummer?' : what;
  switch (step) {
    case 'was': return { text: 'Was soll ein Kurier für Sie holen oder bringen?', options: [], free: true };
    case 'wasOk': return { text: `Ich habe verstanden: ${d.title}. Stimmt das?`, options: yes };
    case 'erlaubt': return { text: `Eine kurze Frage dazu: ${askFor(d.title)!.replace(/^Ich bestätige: /, '')} Stimmt das?`, options: yes };
    case 'groesse': return { text: 'Wie groß ist es? Sehr klein, klein, mittel oder groß?', options: opt(['Sehr klein, wie ein Rucksack', 'sehr klein'], ['Klein, wie ein Karton', 'klein'], ['Mittel, wie ein Stuhl', 'mittel'], ['Groß, wie eine Waschmaschine', 'groß']) };
    case 'montage': return { text: 'Soll der Kurier etwas abbauen oder aufbauen?', options: opt(['Nein', 'nein'], ['Nur abbauen', 'abbauen'], ['Nur aufbauen', 'aufbauen'], ['Abbauen und aufbauen', 'beides']) };
    case 'abholort': return { text: spot(d.pickup, `Wo soll es abgeholt werden? Sagen Sie bitte Straße, Hausnummer und Postleitzahl.${env.home ? ' Oder sagen Sie: bei mir zu Hause.' : ''}`), options: env.home && !d.pickup.street ? opt(['Bei mir zu Hause', 'bei mir zu Hause']) : [], free: true, digits: !!d.pickup.street };
    case 'ziel': return { text: spot(d.drop, `Wohin soll es gebracht werden? Sagen Sie bitte Straße, Hausnummer und Postleitzahl.${env.home && !same(d.pickup, env.home) ? ' Oder sagen Sie: zu mir nach Hause.' : ''}`), options: env.home && !same(d.pickup, env.home) && !d.drop.street ? opt(['Zu mir nach Hause', 'zu mir nach Hause']) : [], free: true, digits: !!d.drop.street };
    case 'abholortOk': return { text: `Abgeholt wird hier: ${full(d.pickup, env)}. Stimmt das?`, options: yes };
    case 'zielOk': return { text: `Gebracht wird es hierhin: ${full(d.drop, env)}. Stimmt das?`, options: yes };
    case 'abholstock': case 'zielstock': return { text: step === 'abholstock' ? 'In welchem Stockwerk wird es abgeholt?' : 'In welches Stockwerk soll es gebracht werden?', options: opt(['Erdgeschoss', 'Erdgeschoss'], ['1. Stock', 'erster Stock'], ['2. Stock', 'zweiter Stock'], ['3. Stock', 'dritter Stock']), free: true };
    case 'abhollift': case 'ziellift': return { text: 'Gibt es dort einen Aufzug, der groß genug ist?', options: yes };
    case 'person': return { text: 'Welcher Name steht dort an der Klingel?', options: opt(['Weiß ich nicht', 'weiß ich nicht']), free: true };
    case 'nummer': return { text: 'Wie lautet die Handynummer der Person, bei der abgeholt wird? Sie bekommt den Abholcode per SMS. Ohne Nummer geht es auch.', options: opt(['Keine Handynummer', 'keine Nummer']), free: true, digits: true };
    case 'nummerOk': return { text: `Die Nummer ist: ${d.phone}. Stimmt das?`, options: yes };
    case 'tragen': return { text: 'Braucht der Kurier Hilfe beim Tragen?', options: opt(['Nein', 'nein'], ['Ja, ein Helfer', 'ein Helfer'], ['Ja, zwei Helfer', 'zwei Helfer']) };
    case 'tag': return { text: 'An welchem Tag soll es sein?', options: env.days.slice(0, 4).map(x => ({ label: x === today && x === env.days[0] && isToday(x) ? 'Heute' : dayName(x), said: `am ${Number(x.slice(8))}. ${Number(x.slice(5, 7))}.` })), free: true };
    case 'uhr': return { text: `Zu welcher Uhrzeit am ${dayName(d.day!)}?`, options: env.slots(d.day!).map(s => ({ label: `${Number(s.slice(0, 2))} bis ${Number(s.slice(6, 8))} Uhr`, said: `${Number(s.slice(0, 2))} Uhr` })) };
    case 'pruefen': return { text: `Ich fasse zusammen: ${d.title}, Größe ${sizeName(d.size!).toLowerCase()}. Abholen: ${full(d.pickup, env)}${upstairs(d.pickup)}. Hinbringen: ${full(d.drop, env)}${upstairs(d.drop)}. ${dayName(d.day!)}, ${slotName(d.slot!)}. Stimmt das alles?`, options: yes };
    case 'falsch': return { text: 'Was möchten Sie ändern?', options: opt(['Den Gegenstand', 'Gegenstand'], ['Die Größe', 'Größe'], ['Wo abgeholt wird', 'Abholort'], ['Wohin es soll', 'Zielort'], ['Tag oder Uhrzeit', 'Uhrzeit'], ['Doch nichts', 'nichts']) };
    default: return { text: 'Vielen Dank. Ich zeige Ihnen jetzt die Übersicht. Bitte sehen Sie alles noch einmal an. Abgeschickt wird erst, wenn Sie selbst auf „Anfrage abschicken“ tippen.', options: [] };
  }
}
const isToday = (iso: string) => iso === isoToday();
/** Postleitzahl und Handynummer Ziffer für Ziffer vorlesen */
export const aloud = (text: string) => text.replace(/\b\d{5,}\b/g, d => d.split('').join(' ')).replace(/[„“]/g, '');

export type Heard = { talk: Talk; /** vor der nächsten Frage */ lead: string; /** Gespräch anhalten und das hier zeigen */ way?: Way; bye?: boolean };
const HELP = /\b(hilfe|menschen|mitarbeiter\w*|kundendienst|support)\b/;
const NOT_UNDERSTOOD = 'Das habe ich leider nicht verstanden.';

/** Eine Antwort verarbeiten. Verändert talk nicht, gibt den neuen Stand zurück */
/** KI-Hilfe: Vorschlag zur ersten Antwort einfügen. Nur was noch fehlt und möglich ist; den Gegenstand bestätigt der Kunde wie immer mit „Ja“ */
export function withAi(before: Talk, h: Heard, s: AiSuggestion, env: Env, /** Bezeichnung der KI geht vor (KI-Assistent) */ first = false): Heard {
  const known = h.talk.d.title, better = s.title && itemRule(s.title)?.kind !== 'block' && ['move', 'ask'].includes(wayFor(s.title).kind) ? s.title : undefined, title = first ? better ?? known : known ?? better;
  if (!title) return h;
  const day = s.day && env.days.includes(s.day) ? s.day : undefined, slot = day && s.slot && env.slots(day).includes(s.slot) ? s.slot : undefined;
  const d: Data = { ...h.talk.d, title, titleOk: false, size: s.size ?? h.talk.d.size, ...(s.assembly && furnitureIn({ ...h.talk.d, title }) ? { assembly: s.assembly } : {}), ...(s.helpers !== undefined ? { helpers: s.helpers } : {}), ...(day ? { day, slot } : {}) };
  return { talk: { d, past: known ? h.talk.past : [...before.past, before.d].slice(-30), misses: 0 }, lead: day ? `Ich habe mir gemerkt: ${dayName(day)}${slot ? `, ${slotName(slot)}` : ''}.` : '' };
}
export function hear(t: Talk, said: string, env: Env): Heard {
  const step = stepOf(t, env), s = plain(said), d = t.d;
  const next = (x: Partial<Data>, lead = ''): Heard => ({ talk: { d: { ...d, ...x }, past: [...t.past, d].slice(-30), misses: 0 }, lead });
  const again = (lead = NOT_UNDERSTOOD): Heard => ({ talk: { ...t, misses: t.misses + 1 }, lead: t.misses ? `${lead} Sie können auch unten tippen.` : lead });
  if (!s) return again();

  // Überall: Notfall und Betrug zuerst. Hausnummer 112 oder „0151 112…“ ist kein Notruf, deshalb ohne Zahlen, außer jemand sagt nur die Nummer
  const words = said.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim(), alarm = wayFor(/^\W*(die |den )?(notruf )?(110|112|116 ?117)\W*$/i.test(said) ? said : words);
  const open = step === 'abholort' || step === 'ziel' || step === 'person' || step === 'nummer';
  if (alarm.alarm && (alarm.kind === 'emergency' || !open)) return { talk: t, lead: '', way: alarm };
  if (/\b(auflegen|abbrechen|tschuess|auf wiederhoeren|auf wiedersehen|gespraech beenden|aufhoeren)\b/.test(s)) return { talk: t, lead: '', bye: true };
  if (step !== 'was' && step !== 'person' && HELP.test(s) && !/\bhelfer\b/.test(s) && step !== 'tragen') return { talk: t, lead: '', way: wayFor(/\bhilfe\b/.test(s) ? 'Hilfe' : 'Mitarbeiter') };
  if (/^(bitte )?(wie bitte|was|noch ?mal|noch einmal|wiederholen|wiederholen sie( bitte)?|(sagen sie das )?bitte noch ?(ein)?mal|ich habe sie nicht verstanden|nicht verstanden)( bitte)?$/.test(s)) return { talk: t, lead: '' };
  if (/^(bitte )?((eine frage )?zurueck|zurueck bitte|gehen sie zurueck|das war falsch|ich habe mich versprochen)( bitte)?$/.test(s)) return t.past.length ? { talk: { d: t.past.at(-1)!, past: t.past.slice(0, -1), misses: 0 }, lead: 'Gut, noch einmal.' } : { talk: t, lead: '' };

  const yn = yesNo(said);
  const spotHeard = (k: 'pickup' | 'drop'): Heard => {
    const old = d[k], a = addressIn(old.street && !old.zip && !/[a-zäöüß]{4}/i.test(said) ? said.replace(/\D/g, '').slice(0, 5) || withDigits(said).replace(/\D/g, '') : said);
    if (!a.street && AT_HOME.test(s)) {
      if (!env.home) return again('Ihre Adresse kenne ich noch nicht. Bitte sagen Sie Straße, Hausnummer und Postleitzahl.');
      if (k === 'drop' && same(d.pickup, env.home)) return again('Dort wird es schon abgeholt. Bitte nennen Sie eine andere Adresse.');
      return next({ [k]: { street: env.home.street.trim(), zip: env.home.zip, floor: env.home.floor, lift: env.home.elevator, ok: true } });
    }
    const p: Spot = { street: a.street ?? old.street, zip: a.zip ?? old.zip }, spokenFloor = /\b(stock\w*|geschoss|og|etage|erdgeschoss|parterre)\b/.test(s) ? floorIn(said.replace(p.street ?? ' ', ' ').replace(/\d{5}/, ' ')) : null;
    if (!a.street && !a.zip) return again(old.street ? 'Ich brauche die Postleitzahl, das sind fünf Ziffern.' : NOT_UNDERSTOOD);
    if (p.zip) { const x = env.place(p.zip); if (x && !x.ok) return { talk: { ...t, d: { ...d, [k]: {} }, misses: t.misses + 1 }, lead: `${x.problem ?? 'Dort fahren unsere Kuriere noch nicht.'} Bitte nennen Sie eine andere Adresse.` }; }
    if (k === 'drop' && p.street === d.pickup.street && p.zip === d.pickup.zip) return again('Dort wird es schon abgeholt. Bitte nennen Sie eine andere Adresse.');
    return next({ [k]: { ...p, ...(spokenFloor != null ? { floor: spokenFloor, lift: liftIn(said) ?? undefined } : {}) } });
  };
  const spotOk = (k: 'pickup' | 'drop'): Heard => {
    const a = addressIn(said);
    if (yn !== true && (a.street || a.zip && a.zip !== d[k].zip)) { return spotHeard(k); }
    return yn == null ? again('Bitte sagen Sie Ja oder Nein.') : yn ? next({ [k]: { ...d[k], ok: true } }) : next({ [k]: {} }, 'Entschuldigung. Dann noch einmal.');
  };
  const floorHeard = (k: 'pickup' | 'drop'): Heard => {
    const f = floorIn(said), l = liftIn(said);
    if (f != null) return next({ [k]: { ...d[k], floor: f, lift: l ?? undefined } });
    return UNSURE.test(s) ? next({ [k]: { ...d[k], floor: 0 } }, 'Dann trage ich Erdgeschoss ein. Sie können es in der Übersicht ändern.') : again(`${NOT_UNDERSTOOD} Sagen Sie zum Beispiel: ${floorLabel(0)} oder zweiter Stock.`);
  };
  const yesOr = (onYes: Partial<Data>, onNo: Partial<Data>, noLead = ''): Heard => yn == null ? again('Bitte sagen Sie Ja oder Nein.') : yn ? next(onYes) : next(onNo, noLead);

  switch (step) {
    case 'was': case 'wasOk': {
      if (step === 'wasOk' && yn != null && s.split(' ').length <= 3) return yn ? next({ titleOk: true }) : next({ title: undefined, size: undefined, assembly: undefined }, 'Entschuldigung. Dann noch einmal.');
      const text = step === 'wasOk' ? said.replace(/^\s*(nein|nee|nicht)[\s,.]*/i, '') : said, way = wayFor(text), thing = thingOf(text);
      if (way.kind === 'move' || way.kind === 'ask' && thing && !/^(wer|wie|warum|was|wann|wo|welche\w*|erzaehl\w*|xyz)\b/.test(plain(text))) {
        if (!thing) return { talk: { ...t, misses: 0 }, lead: 'Gern. Was ist es denn?' };
        return next({ title: thing.slice(0, 80), titleOk: false, itemOk: undefined, assembly: undefined });
      }
      if (way.kind === 'ask') return again(/^(hallo|guten|gruess|moin|servus|hi|hey)\b/.test(s) ? 'Guten Tag!' : NOT_UNDERSTOOD);
      if (['person', 'forbidden', 'food', 'medicine', 'notyet', 'costs'].includes(way.kind)) return { talk: t, lead: way.say };
      return { talk: t, lead: '', way };
    }
    case 'erlaubt': return yn == null ? again('Bitte sagen Sie Ja oder Nein.') : yn ? next({ itemOk: askFor(d.title)! }) : next({ title: undefined, titleOk: false }, 'Dann dürfen unsere Kuriere das leider nicht transportieren.');
    case 'groesse': { const z = sizeIn(said); return z ? next({ size: z }) : again(`${NOT_UNDERSTOOD} Sagen Sie zum Beispiel: klein oder groß.`); }
    case 'montage': {
      const off = /\b(abbau\w*|abgebaut|abzubauen|auseinander\w*|zerleg\w*)\b/.test(s), up = /\b(aufbau\w*|aufgebaut|aufzubauen|zusammen\w*|montier\w*)\b/.test(s);
      if (/\b(beides|beide)\b/.test(s) || off && up && yn !== false) return next({ assembly: 'both' });
      if (yn === false) return next({ assembly: 'none' });
      return off ? next({ assembly: 'disassemble' }) : up ? next({ assembly: 'assemble' }) : again(yn ? 'Abbauen, aufbauen oder beides?' : NOT_UNDERSTOOD);
    }
    case 'abholort': return spotHeard('pickup');
    case 'ziel': return spotHeard('drop');
    case 'abholortOk': return spotOk('pickup');
    case 'zielOk': return spotOk('drop');
    case 'abholstock': return floorHeard('pickup');
    case 'zielstock': return floorHeard('drop');
    case 'abhollift': return yesOr({ pickup: { ...d.pickup, lift: true } }, { pickup: { ...d.pickup, lift: false } });
    case 'ziellift': return yesOr({ drop: { ...d.drop, lift: true } }, { drop: { ...d.drop, lift: false } });
    case 'person': return UNSURE.test(s) || /^(nein|kein\w*( name)?)$/.test(s) ? next({ person: '' }) : nameIn(said).length < 2 ? again() : next({ person: nameIn(said) });
    case 'nummer': {
      const n = phoneIn(said);
      if (n && n.length >= 5) return n.length >= 9 && n.length <= 15 && n.startsWith('0') ? next({ phone: n, phoneOk: false }) : again('Die Nummer war nicht vollständig. Bitte sagen Sie sie noch einmal, mit der Null am Anfang.');
      return yn === false || UNSURE.test(s) || /\bohne\b/.test(s) ? next({ phone: '' }, 'Gut. Sie bekommen später einen Abholcode. Den geben Sie bitte der Person weiter.') : again('Bitte sagen Sie die Nummer Ziffer für Ziffer, oder sagen Sie: keine Nummer.');
    }
    case 'nummerOk': return yesOr({ phoneOk: true }, { phone: undefined }, 'Entschuldigung. Dann noch einmal.');
    case 'tragen': {
      const x = plain(withDigits(said));
      return /\b(2|beide|zu zweit)\b/.test(x) ? next({ helpers: 2 }) : yn === false || /\b(allein|alleine)\b/.test(x) || UNSURE.test(s) ? next({ helpers: 0 }) : /\b(1|ein|einen|einer|helfer)\b/.test(x) || yn ? next({ helpers: 1 }) : again();
    }
    case 'tag': {
      const day = dayIn(said, env.days, isoToday()); if (!day) return again(`${NOT_UNDERSTOOD} Sagen Sie zum Beispiel: morgen oder am Montag.`);
      if (day === 'no') return again('An diesem Tag geht es leider nicht. Möglich sind die nächsten zwei Wochen.');
      const slot = slotIn(said, env.slots(day), false); return next({ day, slot: slot && slot !== 'no' ? slot : undefined });
    }
    case 'uhr': { const slots = env.slots(d.day!), slot = slotIn(said, slots); return !slot ? again(`${NOT_UNDERSTOOD} Sagen Sie zum Beispiel: 10 Uhr.`) : slot === 'no' ? again(`Zu dieser Zeit geht es leider nicht. Möglich ist es zwischen ${Number(slots[0].slice(0, 2))} und ${Number(slots.at(-1)!.slice(6, 8))} Uhr.`) : next({ slot }); }
    case 'pruefen': return yn == null ? again('Bitte sagen Sie Ja oder Nein.') : { talk: yn ? { ...t, done: true, misses: 0 } : { ...t, wrong: true, misses: 0 }, lead: '' };
    case 'falsch': {
      if (/\b(gegenstand|sache|was)\b/.test(s)) return next({ title: undefined, titleOk: false });
      if (/\b(groesse|gross|klein)\b/.test(s)) return next({ size: undefined, helpers: undefined });
      if (/\b(abhol\w*|abgeholt|wo|start)\b/.test(s)) return next({ pickup: {}, person: undefined, phone: undefined, phoneOk: false });
      if (/\b(ziel\w*|wohin|hinbring\w*|gebracht|lieferadresse)\b/.test(s)) return next({ drop: {} });
      if (/\b(tag|datum|uhrzeit|zeit|wann|uhr|termin)\b/.test(s)) return next({ day: undefined, slot: undefined });
      if (/\b(nichts|doch nichts|alles richtig|passt)\b/.test(s)) return { talk: { ...t, wrong: false, misses: 0 }, lead: '' };
      return again();
    }
    default: return { talk: t, lead: '' };
  }
}
const isoToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

/* ---------- Übergabe an die Übersicht (customer/anfrage.tsx?gesprochen=1), nur im Arbeitsspeicher ---------- */
let kept: { uid: string; d: Data } | null = null;
export const keepSpoken = (uid: string, d: Data | null) => { kept = d ? { uid, d } : null; };
export const spokenFor = (uid?: string) => kept && kept.uid === uid ? kept.d : null;
