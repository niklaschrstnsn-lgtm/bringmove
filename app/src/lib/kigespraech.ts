/* Die KI führt das Gespräch (customer/ki.tsx, docs/KI_GESPRAECH.md). Hier steht, was die App selbst erledigt, ohne KI:
 *  - Notfall, Betrug und Verbotenes erkennen feste Regeln VOR dem Aufruf (wayFor, itemRule), dann geht nichts an die KI.
 *  - Adressen liest die App selbst aus (addressIn). Die KI erfährt nur „vorhanden“, der Server bekommt die PLZ, um das Gebiet zu prüfen.
 *  - Am Ende wird daraus der Stand für die Übersicht (Data → reqFromTalk). Reine Regeln, ohne React. Test: e2e/tests/app/ki-gespraech.spec.ts */
import type { ChatFields } from './ai';
import { addressIn, type Data } from './gespraech';
import { wayFor, type Way } from './wegweiser';

/* ---------- „Sie“ → „du“ für die festen Texte aus wegweiser.ts ---------- */
const WORDS: [RegExp, string][] = [
  [/Sind Sie in Gefahr/g, 'Bist du in Gefahr'], [/Sie sind nicht allein/g, 'Du bist nicht allein'], [/ist für Sie da/g, 'ist für dich da'], [/für Sie/g, 'für dich'], [/Geben Sie/g, 'Gib'], [/Legen Sie/g, 'Leg'],
  [/rufen Sie/g, 'ruf'], [/Rufen Sie/g, 'Ruf'], [/wählen Sie/g, 'wähl'], [/Fragen Sie/g, 'Frag'], [/die Sie schon kennen/g, 'die du schon kennst'], [/Brauchen Sie/g, 'Brauchst du'], [/Sie können/g, 'Du kannst'],
  [/Ihre(r|n|m)? (?=[A-ZÄÖÜ])/g, 'deine$1 '], [/\bIhnen\b/g, 'dir'], [/\bSie\b/g, 'du'],
];
export const du = (text: string) => WORDS.reduce((t, [re, by]) => t.replace(re, by), text);

const HUMAN = /\bmit (?:einem |einer |echten )*(?:menschen|mensch|mitarbeiter\w*)\b|\b(?:kundendienst|kundenservice|support)\b|\br\u00fcckruf\b/i;
const ORDER = /\b(?:stornier\w*|abbestell\w*)|\b(?:auftrag|buchung|anfrage|termin)\b.*\b(?:absagen|verschieben)|\b(?:auftrag|buchung|anfrage|termin)\b.*(?:\u00e4ndern|l\u00f6schen)|\bwo (?:ist|bleibt) (?:mein|der) (?:kurier|fahrer|auftrag|paket|lieferung)\b|\bwo (?:ist|bleibt) meine lieferung\b/i;
const CARE = /\b(?:ausf\u00fchren|gassi|sitten|betreu\w*|f\u00fcttern)\b/i;
/** Darf die Nachricht an die KI? Sonst die feste Antwort: Notfall, Betrug, Personen, Verbotenes */
export function stopFor(said: string): Way | null {
  // Zahlen sind hier Hausnummern, Preise oder Telefonnummern, kein Notruf („Rheinstraße 112“, „110 Euro“), außer jemand schreibt nur die Notrufnummer
  const w = wayFor(/^\W*(die |den )?(notruf )?(110|112|116 ?117)\W*$/i.test(said) ? said : said.replace(/\d+(?=(\s*(?:\u20ac|euro|eur\b))?)/gi, (_, money) => money ? '5' : ' '));
  // Mensch gewünscht oder Auftrag absagen/ändern/suchen: Dafür hat die App feste Wege, die KI kann dort nichts tun
  if (!w.alarm && HUMAN.test(said)) return { kind: 'human', say: 'Gern. Unser Team antwortet dir im Chat.', buttons: [{ label: 'Kontakt aufnehmen', to: '/help/kontakt' }] };
  if (!w.alarm && ORDER.test(said)) return { kind: 'orders', say: 'Deine Aufträge findest du in der Liste. Dort siehst du den Stand und was sich noch ändern oder absagen lässt.', buttons: [{ label: 'Meine Aufträge öffnen', to: '/customer/orders' }] };
  // „Hund ausführen“ ist kein Transport: nicht mit dem Transportverbot antworten
  if (w.kind === 'forbidden' && CARE.test(said)) return { ...w, say: 'Tierbetreuung vermittelt BringMove noch nicht. Tiere transportieren unsere Kuriere auch nicht.', buttons: [] };
  return w.alarm || ['person', 'forbidden', 'medicine'].includes(w.kind) ? { ...w, say: du(w.say) } : null;
}

/* ---------- Suchen statt transportieren (Wunsch Eigentümer 31.12.2026) ---------- */
const TRANSPORT = /(transport|liefer|abhol|abgeholt|bring|umzug(?!skarton)|umzieh|fahrer|kurier|entsorg|geholt|\bhol(?:t|en|e)?\b)/i;
const HELP = /(jemand|helfer|(?<!nach)hilfe|handwerker|aufbau|abbau|montage|montier|garten(?!m\u00f6bel|st\u00fchl|stuhl|tisch|bank|liege|haus|ger\u00e4t)|putz|reinig|streich|tragen|schlepp)/i;
const GROUP = /\bgruppen?\b/i;
const FILLER = /^(?:(?:nach|ein|eine|einen|einem|einer|ne|nen|mir|noch|nur|mal|gerade|jetzt|erstmal|erst|hier|in der n\u00e4he|gebrauchte[nrs]?|neue[nrs]?|g\u00fcnstige[nrs]?|billige[nrs]?|sch\u00f6ne[nrs]?)\s+)+/i;
export type Wanted = { kind: 'thing' | 'helper' | 'group'; /** '' = ohne Gegenstand („ich suche nur eins“) */ item: string };
const COMPARE = /\b(?:g\u00fcnstiger|billiger|besser|ander|gr\u00f6\u00dfer|kleiner)e[nrs]?\b/i;
/** Zeitwort, Anzahl oder „den billigsten“ vor dem Gegenstand */
const WHEN = /^(?:(?:heute|morgen|jetzt|sofort|den|die|das|der|billigsten|g\u00fcnstigsten|besten|\d+)\s+)+/i;
/** Will die Person etwas finden oder kaufen? null = nein, dann führt die KI das Gespräch */
export function searchFor(said: string): Wanted | null {
  const t = said.trim().replace(/^(?:(?:hallo|hi|hey|also|nein|ne)[\s,!.]+)+/i, '');
  if (TRANSPORT.test(t)) return null;
  const m = /^(?:ich\s+)?(?:suche|such|brauche)\b(.*)$/i.exec(t) ?? /^(?:wo (?:gibt(?:\s+es|['\u2019]?s)|finde ich|bekomme ich|kriege ich)|gibt(?:\s+es|['\u2019]?s)|finde mir|zeig mir)(?![A-Za-z\u00c0-\u024f])(.*)$/i.exec(t)
    ?? /^ich\s+(?:will|m\u00f6chte|w\u00fcrde gerne?)\s+(.*?)\s*(?:kaufen|finden)\b/i.exec(t);
  if (!m || COMPARE.test(t)) return null; // „einen günstigeren Laden“ meint etwas aus dem Gespräch
  if (HELP.test(t)) return { kind: 'helper', item: '' };
  const item = m[1].split(/[.,!?;]| f\u00fcr | in | bis | unter | aus /i)[0].trim().replace(FILLER, '').replace(FILLER, '').replace(WHEN, '').replace(FILLER, '').trim();
  if (GROUP.test(t)) return { kind: 'group', item: item.replace(GROUP, '').trim() };
  if (/^brauche\b|^ich\s+brauche\b/i.test(t) && !item) return null;
  if (/^(?:meine?[nrs]?)\b/i.test(item)) return null;
  if (!item || /^(?:ein[se]?|nur|welche[sn]?|etwas|was|das|dies\w*|es|alles|alle|mehrere|viele|ein paar)(?![A-Za-z\u00c0-\u024f])/i.test(item) || item.split(/\s+/).length > 3) return { kind: 'thing', item: '' };
  return { kind: 'thing', item: item.replace(/^./, c => c.toUpperCase()) };
}

/* ---------- Adressen ---------- */
export type Spot = { street?: string; zip?: string; floor?: number; lift?: boolean };
export type Places = { pickup: Spot; drop: Spot };
const HOME = /\b(bei mir|zu mir|(zu|nach) hause|daheim|meine (eigene )?(adresse|wohnung)|bei uns|zu uns)\b/i;
const full = (s: Spot) => !!s.street && !!s.zip;
const LEAD = /^(?:(?:lieferung|abholung|liefern|abholen|bringen|ziel|nach|zu|und|dann|bitte|an|die|adresse|ist)[\s:,]+)+/i;
const tidy = (a: Spot): Spot => a.street ? { ...a, street: a.street.replace(LEAD, '').replace(/^./, c => c.toUpperCase()) } : a;
/** Bis zu zwei Adressen aus einer Nachricht. asking: wonach die KI zuletzt gefragt hat */
export function readPlaces(said: string, before: Places, asking: string | null | undefined, home?: { street: string; zip: string } | null): Places {
  const found: Spot[] = [];
  const first = tidy(addressIn(said));
  if (first.street || first.zip) {
    found.push(first);
    const at = first.street ? said.indexOf(first.street.split(' ')[0]) : -1, rest = at >= 0 ? said.slice(at + first.street!.length) : '';
    const second = rest ? tidy(addressIn(rest.replace(first.zip ?? '#', ' '))) : {};
    if (second.street && second.street !== first.street) found.push(second);
  } else if (home && HOME.test(said) && (asking === 'pickupAddress' || asking === 'dropAddress')) found.push({ street: home.street, zip: home.zip });
  if (!found.length) return before;
  const next: Places = { pickup: { ...before.pickup }, drop: { ...before.drop } };
  for (const s of found) {
    // nur die Postleitzahl: zur Adresse, der sie noch fehlt
    const into: 'pickup' | 'drop' = !s.street ? (next.pickup.street && !next.pickup.zip ? 'pickup' : 'drop')
      : found.length === 1 && asking === 'dropAddress' ? 'drop' : found.length === 1 && asking === 'pickupAddress' ? 'pickup' : !full(next.pickup) && s === found[0] ? 'pickup' : 'drop';
    next[into] = { ...next[into], ...(s.street ? { street: s.street } : {}), ...(s.zip ? { zip: s.zip } : {}) };
  }
  return next;
}
export const haveOf = (p: Places) => ({ pickupAddress: full(p.pickup), dropAddress: full(p.drop), pickupZip: p.pickup.zip, dropZip: p.drop.zip });

/** Stand für die Übersicht (request.tsx ?step=4&ki=1) */
export const dataOf = (f: ChatFields, p: Places): Data => ({ title: f.title, titleOk: !!f.title, size: f.size, assembly: f.assembly, helpers: f.helpers ?? (f.size === 'L' || f.weight === 'heavy' ? 1 : undefined),
  day: f.day, slot: f.slot, note: f.measure, time: f.time,
  pickup: { street: p.pickup.street, zip: p.pickup.zip, ok: full(p.pickup), floor: f.pickupFloor, lift: f.pickupLift },
  drop: { street: p.drop.street, zip: p.drop.zip, ok: full(p.drop), floor: f.dropFloor, lift: f.dropLift } });
