/* Anzeige → Anfrage: füllt das Formular aus dem Link und dem eingefügten Anzeigentext aus (Wunsch Eigentümer, 23.12.2026).
 * Feste Regeln, keine KI: läuft nur auf dem Gerät, der Text wird nirgendwohin geschickt und die Anzeige wird NICHT abgerufen.
 * Eigene Eingaben des Kunden werden nie überschrieben; was nicht dasteht, bleibt leer. */
import { adGuess, adSiteName, money, textGuess, floorLabel } from './format';
import type { Req } from './draft';

export type AdInfo = { title?: string; category?: string; size?: string; furniture?: string; weight?: string; price?: string; zip?: string; street?: string;
  floor?: number; elevator?: boolean; dims?: string; fragile?: boolean; assembly?: string };

/** Link aus geteiltem Text lösen („Schau dir … an https://…“) */
export function splitAd(raw: string): { url: string; rest: string } | null {
  const m = raw.match(/(?:https?:\/\/|www\.)\S+/i);
  if (!m || !adSiteName(m[0])) return null;
  return { url: m[0], rest: raw.replace(m[0], ' ').trim() };
}
// In Anzeigen-Adressen stehen Umlaute als „ue“; nur bekannte Wörter zurückwandeln („Neue“ bleibt „Neue“)
const UMLAUT: [RegExp, string][] = [[/kuehl/gi, 'kühl'], [/stuehle/gi, 'stühle'], [/spuel/gi, 'spül'], [/schraenke/gi, 'schränke'], [/geraet/gi, 'gerät'], [/buecher/gi, 'bücher'], [/moebel/gi, 'möbel'], [/gruen/gi, 'grün'], [/weiss/gi, 'weiß'], [/tuerig/gi, 'türig'], [/kuech/gi, 'küch']];
const nice = (t: string) => { const s = UMLAUT.reduce((x, [re, to]) => x.replace(re, to), t); return s ? s[0].toUpperCase() + s.slice(1) : s; };

const KINDS: [RegExp, string, string][] = [ // Endungen, damit auch „Holztisch“ oder „Kinderbett“ erkannt werden
  [/(sofa|couch|schrank|bett|wohnwand|sideboard|matratze)\b/, 'Möbel', 'L'], [/(tisch|stuhl|stühle|stuehle|regal|kommode|sessel|hocker|spiegel|lampe|vitrine)\b/, 'Möbel', 'M'],
];
const FURN: [RegExp, string][] = [[/sofa|couch/, 'Sofa'], [/(?<!kühl)(?<!kuehl)(?<!gefrier)schrank|vitrine/, 'Schrank'], [/bett/, 'Bett'], [/tisch/, 'Tisch'], [/stuhl|stühle|stuehle|hocker/, 'Stuhl'], [/kommode|sideboard/, 'Kommode'], [/regal/, 'Regal'], [/küche|kueche/, 'Küche']];
const HEAVY = /waschmaschine|trockner|kühlschrank|kuehlschrank|gefrier|geschirrsp|kleiderschrank|sofa|couch|wohnwand|boxspring|klavier|laufband/;
const MEDIUM = /sessel|kommode|tisch|regal|fahrrad|e-?bike|fernseher|backofen|herd|matratze/;
const LIGHT = /stuhl|hocker|lampe|karton|mikrowelle|monitor|drucker|nachttisch/;

export function readAd(url: string, text: string): AdInfo {
  const out: AdInfo = {}, t = text.replace(/\u00a0/g, ' ').trim(), g = adGuess(url);
  // Bezeichnung: Titel aus dem Link, sonst „…“ im geteilten Text, sonst eine kurze erste Zeile
  const quoted = t.match(/[„"“]([^„"“”\n]{3,80})[“”"]/)?.[1];
  const line = t.split('\n').map(x => x.trim()).find(x => x.length >= 3 && x.length <= 60 && /[a-zäöü]{3}/i.test(x) && !/[.!:]$|€|^\d{5}\b|^(hallo|hi|biete|verkaufe|ich|wir|preis|vb|details|beschreibung)\b/i.test(x));
  const title = g?.title ? nice(g.title) : quoted ?? line;
  // Letzter Weg: der erkannte Gegenstand selbst („Verkaufe meine Waschmaschine …“)
  const noun = title ? undefined : t.match(/[A-ZÄÖÜ][a-zäöüß]*(?:maschine|schrank|sofa|couch|bett|tisch|stuhl|stühle|regal|kommode|sessel|trockner|fernseher|rad|kartons?)\b|(?:Sofa|Couch|Bett|Tisch|Stuhl|Stühle|Regal|Schrank)\b/)?.[0];
  if (title ?? noun) out.title = (title ?? noun)!.slice(0, 80);
  // Kategorie und Größe nur aus der Bezeichnung; im Text stehen auch andere Dinge („Bettwäsche passt dazu“)
  const name = (out.title ?? '').toLowerCase(), low = t.toLowerCase();
  const guess = (s: string) => { const a = textGuess(s); if (a) return a; const k = KINDS.find(([re]) => re.test(s)); return k ? { category: k[1], size: k[2] } : null; };
  const hit = guess(name), what = name;
  if (hit) { out.category = hit.category; out.size = hit.size; }
  if (hit?.category === 'Möbel') out.furniture = FURN.find(([re]) => re.test(what))?.[1];
  // Maße in cm (oder m): „200 x 90 x 80 cm“ bzw. „B: 80 cm, H: 120 cm, T: 40 cm“
  const n = (s: string) => Number(s.replace(',', '.'));
  const mx = low.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:cm|m)?\s*[x×*]\s*(\d{1,3}(?:[.,]\d{1,2})?)(?:\s*(?:cm|m)?\s*[x×*]\s*(\d{1,3}(?:[.,]\d{1,2})?))?\s*(cm|m)\b/);
  let dims = mx ? [mx[1], mx[2], mx[3]].filter(Boolean).map(s => n(s!) * (mx[4] === 'm' ? 100 : 1)) : [];
  if (dims.length < 2) {
    const one = (k: string) => { const m = low.match(new RegExp(`(?:^|[^a-zäöü])(?:${k})\\s*[:=]?\\s*(?:ca\\.?\\s*)?(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*(cm|m)\\b`)); return m ? n(m[1]) * (m[2] === 'm' ? 100 : 1) : 0; };
    dims = [one('breite|länge|b|l'), one('höhe|h'), one('tiefe|t')].filter(Boolean);
  }
  dims = dims.map(Math.round);
  if (dims.length >= 2 && dims.every(d => d >= 1 && d <= 600)) {
    out.dims = `${dims.join(' × ')} cm`;
    const max = Math.max(...dims);
    out.size = max <= 40 ? 'XS' : max <= 70 ? 'S' : max <= 130 ? 'M' : 'L';
  }
  // Gewicht: Angabe in kg, sonst nach Gegenstand; steht nichts Passendes da, bleibt „Weiß ich nicht“
  const kg = low.match(/(?:gewicht|wiegt|schwer|ca\.?)?[^\d\n]{0,12}(\d{1,3}(?:[.,]\d)?)\s*(?:kg|kilo)\b(?!\s*(?:belast|trag|beladung|füll|wäsche))/);
  const washer = /waschmaschine|trockner/.test(what); // „7 kg“ ist dort die Füllmenge
  if (kg && !washer) out.weight = n(kg[1]) <= 12 ? 'light' : n(kg[1]) <= 30 ? 'medium' : 'heavy';
  else if (hit) out.weight = LIGHT.test(what) ? 'light' : HEAVY.test(what) ? 'heavy' : MEDIUM.test(what) ? 'medium' : undefined;
  // Preis der Anzeige = Warenwert; Neupreise und Versandkosten zählen nicht
  for (const m of t.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{1,5})(?:,(\d{2}))?\s*(?:€|euro\b|eur\b)/gi)) {
    if (/(neupreis|np|uvp|statt|versand|lieferung|original)[^\n,;.€]{0,14}$/i.test(t.slice(Math.max(0, m.index - 24), m.index))) continue;
    out.price = m[1].replace(/\./g, '') + (m[2] && m[2] !== '00' ? `,${m[2]}` : ''); break;
  }
  out.zip = t.match(/(?:^|[^\d])(\d{5})\s+[A-ZÄÖÜ][a-zäöü]/)?.[1];
  out.street = t.match(/((?:[A-ZÄÖÜ][a-zäöüß]+er )?(?:[A-ZÄÖÜ][a-zäöüß-]*(?:straße|strasse|str\.|weg|allee|platz|gasse|ring)|[A-ZÄÖÜ][a-zäöüß]+er (?:Straße|Str\.|Weg|Allee|Platz)) \d{1,3} ?[a-z]?)(?![\wäöü])/)?.[1]?.trim();
  const fl = low.match(/(\d{1,2})\.?\s*(?:og|obergeschoss|obergeschoß|stock|etage)\b/);
  if (fl && Number(fl[1]) <= 10) out.floor = Number(fl[1]); else if (/\b(erdgeschoss|erdgeschoß|ebenerdig|eg)\b/.test(low)) out.floor = 0; else if (/\bim keller\b/.test(low)) out.floor = -1;
  if ((out.floor ?? 0) > 0) out.elevator = /aufzug|fahrstuhl/.test(low) && !/(ohne|kein(en)?) (aufzug|fahrstuhl)/.test(low);
  if (/glas|spiegel|vitrine|porzellan|keramik|marmor|zerbrechlich/.test(`${name} ${low}`)) out.fragile = true;
  if (hit?.category === 'Möbel' && /(muss|müsste|selbst|noch)[^.\n]{0,40}(abgebaut|demontiert|zerlegt|abbau)|selbstabbau/.test(low)) out.assembly = 'disassemble';
  return out;
}

const PRETTY = { light: 'leicht', medium: 'mittel', heavy: 'schwer' } as Record<string, string>;
/** Übernimmt die erkannten Angaben. prev = was zuletzt aus Link/Text kam: nur das und leere Felder werden ersetzt. */
export function fillFrom(x: Req, prev: AdInfo, ad: AdInfo, opt: { maxSize?: string; fixedHelpers?: number } = {}): { req: Req; filled: string[] } {
  const r: Req = { ...x, details: { ...x.details } }, filled: string[] = [];
  const RANK = ['XS', 'S', 'M', 'L'], own = !!x.title.trim() && x.title !== prev.title; // eigene Bezeichnung: Gegenstand nicht mehr anfassen
  const fresh = !own && !!ad.title && ad.title !== prev.title; // neuer Gegenstand erkannt: Kategorie und Größe gehören zum alten
  const free = (cur: unknown, was: unknown) => cur == null || cur === '' || cur === was;
  if (!x.multi) {
    if (!own && ad.title) { r.title = ad.title; filled.push('Bezeichnung'); }
    if (fresh && !ad.category) { r.category = ''; r.kind = x.kind === 'waren' ? 'waren' : 'einzeln'; } // unbekannt: lieber leer als falsch
    if (ad.category && (fresh || (!own && free(x.category, prev.category)))) { r.category = ad.category; r.kind = x.kind === 'waren' ? 'waren' : ad.category === 'Möbel' ? 'moebel' : 'einzeln'; filled.push('Kategorie'); }
    if (r.category !== 'Möbel') { r.assembly = undefined; r.details!.furnitureType = undefined; }
    else if (fresh) r.details!.furnitureType = ad.furniture;
    else if (ad.furniture && !own && free(x.details?.furnitureType, prev.furniture)) r.details!.furnitureType = ad.furniture;
    if (fresh && !ad.size) r.size = '';
    if (ad.size && (fresh || free(x.size, prev.size))) { r.size = opt.maxSize && RANK.indexOf(ad.size) > RANK.indexOf(opt.maxSize) ? opt.maxSize : ad.size; filled.push('Größe'); }
    if (ad.weight && free(x.weight === 'unknown' ? '' : x.weight, prev.weight)) {
      r.weight = ad.weight; filled.push(`Gewicht (${PRETTY[ad.weight]})`);
      if (ad.weight === 'heavy' && !(x.helpers ?? 0) && (opt.fixedHelpers ?? 2) > 0) { r.helpers = 1; filled.push('1 Helfer'); }
    }
  }
  if (ad.fragile && !x.details?.fragile) r.details!.fragile = true;
  if (r.details!.fragile && ad.fragile) filled.push('zerbrechlich');
  if (ad.assembly && r.category === 'Möbel' && (x.assembly ?? 'none') === 'none' && !x.listingId) { r.assembly = ad.assembly; filled.push('Abbau'); }
  if (ad.price && free(x.value, prev.price)) { r.value = ad.price; filled.push(`Warenwert ${money(Number(ad.price.replace(',', '.')))}`); }
  if (ad.street && free(x.pickupStreet, prev.street)) { r.pickupStreet = ad.street; filled.push('Abholstraße'); }
  if (ad.zip && free(x.pickupZip, prev.zip)) { r.pickupZip = ad.zip; filled.push(`PLZ ${ad.zip}`); }
  if (ad.floor != null && free(x.pickupFloor || '', prev.floor)) { r.pickupFloor = ad.floor; r.pickupElevator = !!ad.elevator; filled.push(floorLabel(ad.floor)); }
  const note = (d?: string) => (d ? `Maße laut Anzeige: ${d}` : undefined);
  if (ad.dims && free(x.notes, note(prev.dims))) { r.notes = note(ad.dims)!; filled.push(`Maße ${ad.dims}`); }
  return { req: r, filled };
}
