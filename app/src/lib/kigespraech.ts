/* Die KI führt das Gespräch (customer/ki.tsx, docs/KI_GESPRAECH.md). Hier steht, was die App selbst erledigt, ohne KI:
 *  - Notfall, Betrug und Verbotenes erkennen feste Regeln VOR dem Aufruf (wayFor, itemRule), dann geht nichts an die KI.
 *  - Adressen liest die App selbst aus (addressIn). Die KI erfährt nur „vorhanden“, der Server bekommt die PLZ, um das Gebiet zu prüfen.
 *  - Am Ende wird daraus der Stand für die Übersicht (Data → reqFromTalk). Reine Regeln, ohne React. Test: e2e/tests/app/ki-gespraech.spec.ts */
import type { ChatFields } from './ai';
import { addressIn, STREET_KIND, type Data } from './gespraech';
import { wayFor, type Way } from './wegweiser';

/* ---------- „Sie“ → „du“ für die festen Texte aus wegweiser.ts ---------- */
const WORDS: [RegExp, string][] = [
  [/Sind Sie in Gefahr/g, 'Bist du in Gefahr'], [/Sie sind nicht allein/g, 'Du bist nicht allein'], [/ist für Sie da/g, 'ist für dich da'], [/für Sie/g, 'für dich'], [/Geben Sie/g, 'Gib'], [/Legen Sie/g, 'Leg'],
  [/rufen Sie/g, 'ruf'], [/Rufen Sie/g, 'Ruf'], [/wählen Sie/g, 'wähl'], [/Fragen Sie/g, 'Frag'], [/die Sie schon kennen/g, 'die du schon kennst'], [/Brauchen Sie/g, 'Brauchst du'], [/Sie können/g, 'Du kannst'],
  [/Ihre(r|n|m)? (?=[A-ZÄÖÜ])/g, 'deine$1 '], [/\bIhnen\b/g, 'dir'], [/\bSie\b/g, 'du'],
];
export const du = (text: string) => WORDS.reduce((t, [re, by]) => t.replace(re, by), text);

/** Darf die Nachricht an die KI? Sonst die feste Antwort: Notfall, Betrug, Personen, Verbotenes */
export function stopFor(said: string): Way | null {
  const w = wayFor(said);
  return w.alarm || ['person', 'forbidden', 'medicine'].includes(w.kind) ? { ...w, say: du(w.say) } : null;
}

/* ---------- Suchen statt transportieren (Wunsch Eigentümer 31.12.2026) ---------- */
const TRANSPORT = /(transport|liefer|abhol|abgeholt|bring|umzug|umzieh|fahrer|kurier|entsorg)/i;
const HELP = /(jemand|helfer|hilfe|handwerker|aufbau|abbau|montage|montier|garten|putz|reinig|streich|tragen|schlepp)/i;
const GROUP = /\bgruppen?\b/i;
const FILLER = /^(?:(?:nach|ein|eine|einen|einem|einer|ne|nen|mir|noch|nur|mal|gerade|jetzt|erstmal|erst|hier|in der n\u00e4he|gebrauchte[nrs]?|neue[nrs]?|g\u00fcnstige[nrs]?|billige[nrs]?|sch\u00f6ne[nrs]?)\s+)+/i;
export type Wanted = { kind: 'thing' | 'helper' | 'group'; /** '' = ohne Gegenstand („ich suche nur eins“) */ item: string };
/** Will die Person etwas finden oder kaufen? null = nein, dann führt die KI das Gespräch */
export function searchFor(said: string): Wanted | null {
  const t = said.trim().replace(/^(?:(?:hallo|hi|hey|also|nein|ne)[\s,!.]+)+/i, '');
  if (TRANSPORT.test(t)) return null;
  const m = /^(?:ich\s+)?(?:suche|such|brauche)\b(.*)$/i.exec(t) ?? /^(?:wo (?:gibt es|finde ich)|gibt es|finde mir|zeig mir)\b(.*)$/i.exec(t)
    ?? /^ich\s+(?:will|m\u00f6chte|w\u00fcrde gerne?)\s+(.*?)\s*(?:kaufen|finden)\b/i.exec(t);
  if (!m) return null;
  if (HELP.test(t)) return { kind: 'helper', item: '' };
  const item = m[1].split(/[.,!?;]| f\u00fcr | in | bis | unter | aus /i)[0].trim().replace(FILLER, '').replace(FILLER, '').trim();
  if (GROUP.test(t)) return { kind: 'group', item: item.replace(GROUP, '').trim() };
  if (/^brauche\b|^ich\s+brauche\b/i.test(t) && !item) return null;
  if (/^(?:meine?[nrs]?)\b/i.test(item)) return null;
  if (!item || /^(?:ein[se]?|nur|welche[sn]?|etwas|was)\b/i.test(item) || item.split(/\s+/).length > 3) return { kind: 'thing', item: '' };
  return { kind: 'thing', item: item.replace(/^./, c => c.toUpperCase()) };
}

/* ---------- Adressen ---------- */
export type Spot = { street?: string; zip?: string; floor?: number; lift?: boolean };
export type Places = { pickup: Spot; drop: Spot; /** neue Adresse, bei der unklar ist, welche sie ersetzt: Die App fragt nach */ open?: Spot };
const PICK_WORD = /abhol|abzuholen|abgeholt|startadresse/i, DROP_WORD = /liefer|zielort|\bziel\b|zustell|\bnach\b|\bhin(?:bringen)?\b/i;
/** Nennt der Satz genau eine Seite? */
const sideIn = (said: string): 'pickup' | 'drop' | null => PICK_WORD.test(said) === DROP_WORD.test(said) ? null : PICK_WORD.test(said) ? 'pickup' : 'drop';
const HOME = /\b(bei mir|zu mir|(zu|nach) hause|daheim|meine (eigene )?(adresse|wohnung)|bei uns|zu uns)\b/i;
const full = (s: Spot) => !!s.street && !!s.zip;
const LEAD = /^(?:(?:lieferung|abholung|liefern|abholen|bringen|ziel|nach|zu|und|dann|bitte|an|die|adresse|ist)[\s:,]+)+/i;
const tidy = (a: Spot): Spot => a.street ? { ...a, street: a.street.replace(LEAD, '').replace(/^./, c => c.toUpperCase()) } : a;
/** Uhrzeiten sind keine Hausnummern („morgen um 15 Uhr“) */
const noTimes = (s: string) => s.replace(/\b(?:um|gegen|ab|bis|von)?\s*\d{1,2}(?:[:.]\d\d)?\s*uhr\b/gi, ' ').replace(/\b(?:um|gegen) \d{1,2}(?:[:.]\d\d)?(?![\w\u00c0-\u024f])(?=\s*(?:[,.!?]|$))/gi, ' ').replace(/\s+/g, ' ').trim();
/** Im freien Gespräch zählt nur, was wie eine Adresse aussieht („Ich habe 3 Kartons“ ist keine) */
const looksStreet = (a: Spot, asked: boolean) => { const name = a.street!.replace(/\s+\d+\w?$/, ''); return asked || !!a.zip || STREET_KIND.test(name) || /^(am|im|an|auf|unter|ober|hinter|vor|zum|zur)\b/i.test(name); };
/** Bis zu zwei Adressen aus einer Nachricht. asking: wonach die KI zuletzt gefragt hat */
export function readPlaces(said: string, before: Places, asking: string | null | undefined, home?: { street: string; zip: string } | null): Places {
  const found: Spot[] = [];
  const told = noTimes(said), asked = asking === 'pickupAddress' || asking === 'dropAddress';
  const read = (text: string): Spot => { const a = tidy(addressIn(text)); return a.street && !looksStreet(a, asked) ? { zip: a.zip } : a; };
  const first = read(told);
  if (first.street || first.zip) {
    found.push(first);
    const at = first.street ? told.indexOf(first.street.split(' ')[0]) : -1, rest = at >= 0 ? told.slice(at + first.street!.length) : '';
    const second = rest ? read(rest.replace(first.zip ?? '#', ' ')) : {};
    if (second.street && second.street !== first.street) found.push(second);
  } else if (home && HOME.test(said) && (asking === 'pickupAddress' || asking === 'dropAddress')) found.push({ street: home.street, zip: home.zip });
  const side = sideIn(said);
  if (!found.length) { // „Abholung“ als Antwort auf die Rückfrage
    return before.open && side ? { pickup: before.pickup, drop: before.drop, [side]: { ...before.open } } : before;
  }
  const next: Places = { pickup: { ...before.pickup }, drop: { ...before.drop } };
  const one = found.length === 1 ? found[0] : null;
  // Beide Adressen stehen schon und es ist nicht klar, welche sich ändert: nichts überschreiben, nachfragen
  if (one?.street && !side && asking !== 'pickupAddress' && asking !== 'dropAddress' && full(before.pickup) && full(before.drop) && one.street !== before.pickup.street && one.street !== before.drop.street) return { ...next, open: one };
  for (const s of found) {
    // nur die Postleitzahl: zur Adresse, der sie noch fehlt
    const into: 'pickup' | 'drop' = one && side ? side : !s.street ? (next.pickup.street && !next.pickup.zip ? 'pickup' : 'drop')
      : found.length === 1 && asking === 'dropAddress' ? 'drop' : found.length === 1 && asking === 'pickupAddress' ? 'pickup' : !full(next.pickup) && s === found[0] ? 'pickup' : 'drop';
    next[into] = { ...next[into], ...(s.street ? { street: s.street } : {}), ...(s.zip ? { zip: s.zip } : {}) };
  }
  return next;
}
export const haveOf = (p: Places) => ({ pickupAddress: full(p.pickup), dropAddress: full(p.drop), pickupZip: p.pickup.zip, dropZip: p.drop.zip, pickupStreet: !!p.pickup.street, dropStreet: !!p.drop.street });

/** Stand für die Übersicht (request.tsx ?step=4&ki=1) */
export const dataOf = (f: ChatFields, p: Places): Data => ({ title: f.title, titleOk: !!f.title, size: f.size, assembly: f.assembly, helpers: f.helpers ?? (f.size === 'L' || f.weight === 'heavy' ? 1 : undefined),
  day: f.day, slot: f.slot, note: f.measure,
  pickup: { street: p.pickup.street, zip: p.pickup.zip, ok: full(p.pickup), floor: f.pickupFloor, lift: f.pickupLift },
  drop: { street: p.drop.street, zip: p.drop.zip, ok: full(p.drop), floor: f.dropFloor, lift: f.dropLift } });
