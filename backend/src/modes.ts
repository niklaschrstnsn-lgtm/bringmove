/* Transportarten: Auto, Lastenrad, Fahrrad, zu Fuß.
 *
 * Fahrer geben an, wie sie unterwegs sind (drivers.modes, mehrere möglich, Standard „car“).
 * Aus Größe, Gewicht, Strecke und Zusatzleistungen eines Auftrags ergibt sich, welche Transportarten ihn
 * sicher übernehmen können. Meldungen, „Passt zu dir“, Angebote und Festpreise gibt es nur für passende Aufträge; ansehen darf jeder Kurier alle (marketOthers).
 * Fürs Auto entscheidet wie bisher das Fahrzeug (fitsSize in vehicles.ts) – ein Kleinwagen sieht kein Sofa.
 *
 * Grenzen (Entscheidung Eigentümer 16.12.2026):
 *   zu Fuß     XS, bis ca. 5 kg,  bis 2 km
 *   Fahrrad    XS/S, bis ca. 15 kg, bis 8 km
 *   Lastenrad  bis M, bis ca. 40 kg, bis 8 km
 *   Auto       wie bisher nach Fahrzeug
 * Mehrere Gegenstände (items.ts): zusätzlich höchstens 2 Teile zu Fuß, 3 mit dem Fahrrad, 6 mit dem Lastenrad
 * (Vorschlag 22.12.2026, vom Eigentümer anpassbar).
 * Strecke = Luftlinie zwischen den PLZ-Mittelpunkten (tripKm). Gewicht kommt aus der Einschätzung des Kunden.
 */
import { fail, place, km as kmBetween } from './domain.ts';
import { vehicleInfo } from './vehicles.ts';
import { piecesOf } from './items.ts';
import { needOfOrder, vehicleMeets, NEED_LABEL } from './vehicleneed.ts';
import { carHolds, dimsOf, dimsText } from './cargo.ts';

export const MODES = ['car', 'cargobike', 'bike', 'foot'] as const;
export type Mode = typeof MODES[number];
export const MODE_LABEL: Record<Mode, string> = { car: 'Auto', cargobike: 'Lastenrad', bike: 'Fahrrad', foot: 'Zu Fuß' };

const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
type Limit = { maxSize: 'XS' | 'S' | 'M'; maxKm: number; kg: number; weights: string[]; maxPieces: number };
/** Grenzen der Transportarten ohne Auto. `weights`: erlaubte Gewichtseinschätzungen (null = keine Angabe) */
export const MODE_LIMITS: Record<Exclude<Mode, 'car'>, Limit> = {
  foot: { maxSize: 'XS', maxKm: 2, kg: 5, weights: ['light', 'unknown'], maxPieces: 2 },
  bike: { maxSize: 'S', maxKm: 8, kg: 15, weights: ['light', 'unknown'], maxPieces: 3 },
  cargobike: { maxSize: 'M', maxKm: 8, kg: 40, weights: ['light', 'medium', 'unknown'], maxPieces: 6 },
};

/** Transportarten eines Fahrers (alte Konten ohne Angabe = Auto) */
export function driverModes(d: { modes?: string | null } | null | undefined): Mode[] {
  const list = String(d?.modes ?? '').split(',').filter((m): m is Mode => (MODES as readonly string[]).includes(m));
  return list.length ? list : ['car'];
}
export const hasCar = (d: { modes?: string | null }) => driverModes(d).includes('car');

/** Eingabe prüfen: Liste von Transportarten, mindestens eine, ohne Doppelte */
export function modesFrom(raw: unknown): Mode[] {
  const arr = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? raw.split(',') : [];
  const list = MODES.filter(m => arr.includes(m));
  if (!list.length || list.length !== new Set(arr).size) fail(400, 'modes', 'Bitte wähle aus, wie du unterwegs bist: Auto, Lastenrad, Fahrrad oder zu Fuß.');
  return list;
}

type OrderLike = Record<string, any>;
/** Kann diese Transportart (ohne Auto) den Auftrag übernehmen? `km` = Strecke, null = unbekannt (dann nur Auto) */
export function modeFits(mode: Exclude<Mode, 'car'>, o: OrderLike, km: number | null): boolean {
  const l = MODE_LIMITS[mode];
  if (RANK[o.size] == null || RANK[o.size] > RANK[l.maxSize]) return false;
  if (o.weight && !l.weights.includes(o.weight)) return false;
  // Mehrere Gegenstände: Stückzahl aus der Anfrage (o.pieces) oder aus dem gespeicherten Auftrag
  if ((o.pieces ?? piecesOf(o.id)) > l.maxPieces) return false;
  // Tragehilfe oder Möbelmontage gehören zum Auto-Transport
  if ((o.helpers ?? 0) > 0 || (o.assembly && o.assembly !== 'none')) return false;
  return km != null && km <= l.maxKm;
}

/** Welche Transportarten kommen für einen Auftrag grundsätzlich in Frage? (Auto immer) */
export function orderModes(o: OrderLike, km: number | null): Mode[] {
  // Gewünschte Fahrzeugstufe (vehicleneed.ts): nur noch Auto
  if (needOfOrder(o)) return ['car'];
  return MODES.filter(m => m === 'car' || modeFits(m, o, km));
}

/** Passt das Auto des Fahrers? Ohne bekannte Fahrzeugklasse (alte Konten) wie bisher ja */
export function carFits(d: Record<string, any>, size: string): boolean {
  const fits = vehicleInfo(d).fits;
  return !fits || (RANK[size] ?? 3) <= RANK[fits];
}

/** Mit welchen seiner Transportarten kann der Fahrer den Auftrag übernehmen? Reihenfolge = Vorschlag */
export function fittingModes(d: Record<string, any>, o: OrderLike, km: number | null): Mode[] {
  // Mit gewünschter Fahrzeugstufe nur ein Auto, das sie erfüllt
  const need = needOfOrder(o);
  if (need) return driverModes(d).includes('car') && carFits(d, o.size) && carHolds(d, o) && vehicleMeets(d, need) ? ['car'] : [];
  return driverModes(d).filter(m => (m === 'car' ? carFits(d, o.size) && carHolds(d, o) : modeFits(m, o, km)))
    .sort((a, b) => MODES.indexOf(a) - MODES.indexOf(b));
}

const CAR_FOR: Record<string, string> = { XS: 'ein Auto', S: 'ein Auto', M: 'mindestens einen Kombi', L: 'einen Transporter oder Hochdachkombi' };
const MODE_FOR: Partial<Record<Mode, string>> = { cargobike: 'ein Lastenrad', bike: 'ein Fahrrad' };
/** Was fehlt dem Kurier für diesen Auftrag? null = er kann ihn übernehmen */
export function whyNotFit(d: Record<string, any>, o: OrderLike, km: number | null): string | null {
  if (fittingModes(d, o, km).length) return null;
  const need = needOfOrder(o);
  if (need) return `Der Kunde wünscht ein größeres Fahrzeug: ${NEED_LABEL[need]}`;
  const dims = dimsOf(o);
  if (dims && driverModes(d).includes('car') && carFits(d, o.size) && !carHolds(d, o)) return `Laut Maßen (${dimsText(dims)}) passt es nicht in dein Fahrzeug`;
  const opts = [CAR_FOR[o.size] ?? 'ein Auto', ...orderModes(o, km).map(m => MODE_FOR[m]).filter((x): x is string => !!x)];
  return `Dafür brauchst du ${opts.length > 1 ? `${opts.slice(0, -1).join(', ')} oder ${opts.at(-1)}` : opts[0]}`;
}

/** Größte Größe, die der Kurier mit dieser Transportart schafft */
export function maxSizeFor(d: Record<string, any>, mode: Mode): 'XS' | 'S' | 'M' | 'L' {
  return mode === 'car' ? vehicleInfo(d).fits ?? 'L' : MODE_LIMITS[mode].maxSize;
}

/** Strecke Abholung → Lieferung (PLZ-Mittelpunkte, Luftlinie, eine Nachkommastelle) – wie tripKm in orders.ts */
export function tripKmOf(o: { pickup_zip?: string | null; drop_zip?: string | null }): number | null {
  const a = o.pickup_zip ? place(o.pickup_zip) : null, b = o.drop_zip ? place(o.drop_zip) : null;
  return a && b ? Math.round(kmBetween(a, b) * 10) / 10 : null;
}

/** Für Anzeigen: kurze Beschreibung der Grenzen */
export function limitsOut() {
  return Object.fromEntries(Object.entries(MODE_LIMITS).map(([m, l]) => [m, { maxSize: l.maxSize, maxKm: l.maxKm, kg: l.kg }]));
}
