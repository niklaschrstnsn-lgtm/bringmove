/* Die eine Leiste der Startseite (Wunsch Eigentümer 31.12.2026): Was will die Person? Feste Regeln auf dem Gerät, keine KI.
 * Die KI kommt erst ins Spiel, wenn sie nötig ist (ganze Sätze) und eingeschaltet ist, das entscheidet die Seite (components/OneBar.tsx). */
import { searchFor, stopFor, type Wanted } from './kigespraech';
import type { Way } from './wegweiser';

export type Route =
  | { to: 'stop'; way: Way }
  | { to: 'search'; wanted: Wanted }
  /** klar ein Transport; title = was befördert werden soll */
  | { to: 'transport'; title: string }
  /** unklar: ein Wort wie „Sofa“ oder ein Satz, den die Regeln nicht verstehen */
  | { to: 'open'; title: string; sentence: boolean };

const MOVE = /transport|liefer|abhol|abgeholt|geholt|\bbring|umzug(?!skarton)|umzieh|kurier|entsorg|\bfahrer\b/i;
const HELP = /handwerker|helfer\b|\bputzhilfe|reinigungskraft|rasenm\u00e4h|\bmontage\b/i;
const SHOP = /(\w*l\u00e4den|\w*laden|shops?|gesch\u00e4fte?)\b/i;
const LEAD = /^(?:(?:ich (?:will|m\u00f6chte|muss|brauche)|einen?|transport|lieferung)\s+)*(?:(?:f\u00fcr|von)\s+)?(?:(?:ein|eine|einen|einem|einer|mein|meine|meinen)\s+)?/i;

/** „Ich hätte gern ein Schlafsofa“ ist eine Suche. Nur mit „ein/eine/einen“, und nur in der Leiste: Im KI-Gespräch wäre „ich hätte gern …“ eine Antwort */
const WANT = /^(?:(?:hallo|hi|hey)[\s,!.]+)?(?:ich\s+)?(?:h(?:\u00e4|ae)tte\s+gerne?|(?:will|m\u00f6chte)(?:\s+gerne?)?)\s+(?=(?:eine?n?)\s+(?!anfrage|auftrag|termin|frage|konto|anzeige|inserat))/i;

export function routeOf(text: string): Route {
  const t = text.trim(), way = stopFor(t);
  if (way) return { to: 'stop', way };
  const wanted = searchFor(t.replace(WANT, 'suche '));
  if (wanted) return { to: 'search', wanted };
  const title = /^(transport|lieferung)\b/i.test(t) ? t.replace(LEAD, '') || t : t;
  if (MOVE.test(t)) return { to: 'transport', title };
  if (HELP.test(t)) return { to: 'search', wanted: { kind: 'helper', item: '' } };
  const shop = SHOP.exec(t);
  if (shop) { // „Blumenladen in Darmstadt“ sucht nach Blumen
    const item = shop[1].replace(/l\u00e4den$|laden$|^shops?$|^gesch\u00e4fte?$/i, '') || t.split(/\s+/).find(w => w !== shop[0] && !/^(ein|in|der|die|das|bei)$/i.test(w)) || '';
    return { to: 'search', wanted: { kind: 'thing', item: item.replace(/^./, c => c.toUpperCase()) } };
  }
  return { to: 'open', title: t, sentence: t.split(/\s+/).length > 3 };
}
