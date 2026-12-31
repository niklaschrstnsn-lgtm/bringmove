/* „Das kann BringMove schon“: Passt ein Satz klar zu einer vorhandenen Funktion, zeigt die App den Knopf dazu (KI-Chat und die Leiste der
 * Startseite). Feste Regeln auf dem Gerät, nichts geht an die KI. Nur eindeutige Fälle: Alles mit Transport bleibt beim normalen Weg.
 * Ist ein Bereich noch zu, sagt die App das ehrlich und zeigt keinen Knopf. Reine Regeln, ohne React. */
export type Pointer = { say: string; label?: string; to?: string; action?: 'easy' | 'talk' };
export type Open = { services: boolean; market: boolean; talk: boolean; easy: boolean };

const MOVE = /transport|liefer|abhol|geholt|\bhol(?:t|en|e)?\b|\bbring|mitnehm|umzug|umzieh|kurier|entsorg|\bfahrer\b/i;
const EASY = /(?:kenne? mich|komme?)\b.*\b(?:app|apps|handy)\b.*\bnicht\b|\bmit (?:apps|der app|dem handy)\b.*\bnicht (?:klar|zurecht|aus)\b|schrift\b.*\b(?:zu klein|gr\u00f6\u00dfer)|gr\u00f6\u00dfere schrift|(?:app|das hier) ist (?:mir )?zu (?:kompliziert|schwer)/i;
const TALK = /vorlesen|\blies\b.*\bvor\b|\bsprich\b.*\bmit mir\b/i;
const SELL = /verkaufen|\bloswerden\b|los ?werden\b|inserieren|anzeige (?:aufgeben|erstellen|einstellen)/i;
const WORK = /(?:auf|ab)(?:zu)?bauen|montieren|rasen\w*m\u00e4h|\brasen\b.*m\u00e4h|\bgarten\b(?!m\u00f6bel|stuhl|tisch|bank|liege|haus|ger\u00e4t)|\bputz(?:en|hilfe|frau)\b|reinigungskraft|\bwohnung\b.*(?:putzen|streichen)|handwerker|kleine reparaturen/i;

export function pointerFor(said: string, open: Open): Pointer | null {
  if (open.easy && EASY.test(said)) return { say: 'Kein Problem. BringMove gibt es auch groß und einfach, mit einer Frage nach der anderen.', label: 'Große, einfache Ansicht', action: 'easy' };
  if (open.talk && TALK.test(said)) return { say: 'Gern. Im Gespräch lese ich dir meine Antworten vor und höre danach zu.', label: 'Mit der KI sprechen', action: 'talk' };
  if (SELL.test(said)) return open.market ? { say: 'Zum Verkaufen oder Verschenken stellst du ein Inserat ein. Veröffentlicht wird es erst, wenn du auf den Knopf tippst.', label: 'Artikel verkaufen', to: '/market/sell' }
    : { say: 'Verkaufen kannst du hier noch nicht, der Marktplatz ist noch nicht offen.' };
  if (!MOVE.test(said) && WORK.test(said)) return open.services ? { say: 'Dafür gibt es bei uns Helfer. Du beschreibst kurz, was zu tun ist, und sie melden sich mit ihrem Preis.', label: 'Helfer anfragen', to: '/helfer/neu' }
    : { say: 'Helfer und Handwerker vermitteln wir noch nicht, der Bereich ist noch nicht offen.' };
  return null;
}
