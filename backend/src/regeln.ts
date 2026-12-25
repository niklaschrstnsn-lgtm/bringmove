/* Gemeinsame Regeln für App und Backend: verbotene Gegenstände und deutsche Kennzeichen.
 * Diese Datei gibt es zweimal mit genau demselben Inhalt: backend/src/regeln.ts und app/src/lib/regeln.ts.
 * backend/test/regeln.test.ts schlägt fehl, sobald die beiden voneinander abweichen. */

/* ---------- Verbotene Gegenstände ----------
 * Geprüft wird jedes Wort für sich, nicht mehr jeder Wortteil: „Waffeleisen“, „Hundebett“ und „Sortierregal“ sind erlaubt,
 * „Waffe“, „Schäferhund“ und „Benzinkanister“ bleiben gesperrt. */

/** Immer gesperrt, auch als Teil eines Wortes */
const ALWAYS = /benzin|gasflasche|munition|feuerwerk/;
/** Gesperrt, außer das Wort endet auf ein Möbelstück oder Schild („Medikamentenschrank“, „Gefahrenschild“) */
const STUFF = /gefahr|lebensmittel|medikament|waffe(?!l)/;
const STUFF_OK = /(regale?|schrank|schränke|tresore?|waagen?|schild|schilder)$/;
/** Lebende Tiere: das Wort selbst oder am Ende eines Wortes („Hauskatze“) */
const DOG_CAT = /(hund|hunde|hunden|hundes|katze|katzen)$/;
const DOG_CAT_OK = /^(möbel|transport|roll|stoff|plüsch|kuschel|spielzeug|holz|deko|porzellan|stein|lauf|glücks|wink|geld)(hund|hunde|hunden|katze|katzen)$/;
const ANIMAL = /^(haus|wild|nutz|klein|jung|zoo|heim|lebend|weide|zucht|herden|reit|säuge|mutter|schlacht|versuchs|kriech|wasser|huf|pelz|last|zirkus|farm|fund|raub|beutel|faul|murmel|gürtel|stink|trampel|ren)?(tier|tiere|tieren|tieres|tiers)$/;
/** Tierkinder, tote Tiere und das Fahren von Tieren: „Hundewelpe“, „Tierkadaver“, „Hund-Transport“ */
const YOUNG = /(hunde?|katzen?|tier)(welpe|welpen|baby|babys|junge|jungen|kadaver|transport|transporte|umzug|überführung|taxi)$/;
/** Zubehör in zwei Wörtern: „Hunde Bett“, „Katzen Kratzbaum“ */
const GEAR = '(?:kratz|transport|schlaf|reise)?(?:bett|betten|korb|körbe|körbchen|box|boxen|käfig|käfige|hütte|haus|baum|bäume|möbel|napf|näpfe|leine|decke|kissen|klappe|toilette|klo|treppe|rampe|anhänger|gitter|zubehör|spielzeug)';
const GEAR_WORDS = new RegExp(`(^| )(?:hunde?|katzen?|haustier|tier) (?=${GEAR}( |$))`, 'g');
/** „Transportbox für Katzen“, „Bett für meinen Hund“, „Bild mit Hund“ */
const FOR_ANIMAL = /(^| )für (?:(?:den|die|das|einen|eine|ein|meinen|meine|unseren|unsere|große|großen|kleine|kleinen|zwei) )*(?:\p{L}*hunde?n?|\p{L}*katzen?|haustiere?|kleintiere?|tiere?)(?= |$)/gu;
const PICTURE = /(^| )(bild|bilder|gemälde|poster|figur|figuren|statue|skulptur|stofftier|plüschtier|kuscheltier) (?:(?:mit|von|einer|eines|einem) )?(?:hund|hunde|hunden|hundes|katze|katzen|tier|tiere|tieren)(?= |$)/g;

/** Darf dieser Gegenstand nicht transportiert werden? */
export function forbiddenItem(name: string): boolean {
  const words = name.normalize('NFC').toLowerCase()
    .replace(/(\p{L})[-‐‑–](?=\p{L})/gu, '$1') // „Hunde-Bett“ ist ein Wort
    .replace(/[^\p{L}]+/gu, ' ').trim()
    .replace(PICTURE, '$1$2').replace(FOR_ANIMAL, '$1').replace(GEAR_WORDS, '$1');
  return words.split(' ').some(w => ALWAYS.test(w) || (STUFF.test(w) && !STUFF_OK.test(w))
    || (DOG_CAT.test(w) && !DOG_CAT_OK.test(w)) || ANIMAL.test(w) || YOUNG.test(w));
}
export const FORBIDDEN_TEXT = 'Dieser Gegenstand darf nicht transportiert werden.';

/* ---------- Kennzeichen ---------- */
/** Ort (1–3 Buchstaben), Trennung, 1–2 Buchstaben, 1–4 Ziffern, wahlweise E oder H und Saison (Monate, z. B. 04-10) */
const PLATE = /^([A-ZÄÖÜ]{1,3})(?:\s*-\s*|\s+)([A-Z]{1,2})\s*-?\s*([1-9]\d{0,3})\s*([EH])?(?:\s*\(?(\d{1,2})\s*[-–/]\s*(\d{1,2})\)?)?$/;
export const PLATE_TEXT = 'Bitte prüfe das Kennzeichen. Schreib es wie im Fahrzeugschein mit Bindestrich, z. B. DA-AB 123. Mit E, H oder Saison: DA-AB 123E, DA-AB 123H oder DA-AB 123 04-10.';

/** Einheitliche Schreibweise („da ab123e“ → „DA-AB 123E“) oder null, wenn es kein deutsches Kennzeichen sein kann */
export function plateFormat(input: string): string | null {
  const m = PLATE.exec(input.normalize('NFC').trim().toUpperCase());
  if (!m) return null;
  const [, place, letters, digits, kind = '', from, to] = m;
  if (place.length + letters.length + digits.length > 8) return null; // höchstens 8 Zeichen
  let season = '';
  if (from && to) {
    const a = Number(from), b = Number(to);
    if (a < 1 || a > 12 || b < 1 || b > 12 || a === b) return null;
    season = ` ${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
  }
  return `${place}-${letters} ${digits}${kind}${season}`;
}
