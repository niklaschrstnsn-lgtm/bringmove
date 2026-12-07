/* Alle deutschen Zustell-PLZ mit Ort und Mittelpunkt (Daten in plzdata.ts, erzeugt mit scripts/build-plz.mjs).
 * Grundlage für Servicegebiete in ganz Deutschland, Umkreise der Fahrer und die Umkreissuche im Marktplatz.
 * Daten: GeoNames (CC BY 4.0), PLZ-Liste © OpenStreetMap-Mitwirkende (ODbL) – Namensnennung in docs/DATENQUELLEN.md.
 * Läuft auch im Browser (Demo): keine node:*-Module. */
import { PLZ_DATA } from './plzdata.ts';

export type Plz = { zip: string; town: string; places: string[]; lat: number; lng: number; state: string };

export const STATES: Record<string, string> = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland',
  SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
};

let index: Map<string, Plz> | null = null;
function load() {
  if (index) return index;
  index = new Map();
  for (const line of PLZ_DATA.split(';')) {
    const [zip, names, lat, lng, state] = line.split('|');
    const places = names.split('/');
    // Anzeigename: kürzester Ortsname („Dresden“ statt „Dresden Innere Altstadt“)
    const town = places.reduce((a, b) => (b.length < a.length ? b : a));
    index.set(zip, { zip, town, places, lat: Number(lat), lng: Number(lng), state });
  }
  return index;
}

/** Eine PLZ nachschlagen (undefined = keine deutsche Zustell-PLZ) */
export const plz = (zip: string): Plz | undefined => load().get(zip);
export const allPlz = (): Plz[] => [...load().values()];

const R = 6371;
function dist(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Alle PLZ, deren Mittelpunkt höchstens km vom Punkt entfernt liegt (nach Entfernung sortiert) */
export function plzWithin(center: { lat: number; lng: number }, km: number) {
  const dLat = km / 111, dLng = km / (111 * Math.cos(center.lat * Math.PI / 180));
  const out: (Plz & { km: number })[] = [];
  for (const p of load().values()) {
    if (Math.abs(p.lat - center.lat) > dLat || Math.abs(p.lng - center.lng) > dLng) continue;
    const d = dist(center, p);
    if (d <= km) out.push({ ...p, km: Math.round(d * 10) / 10 });
  }
  return out.sort((a, b) => a.km - b.km);
}

const norm = (s: string) => s.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
/** Gehört die PLZ zum Ort? (genauer Name oder Ortsteil „Dresden Neustadt“ zu „Dresden“) */
const inTown = (p: Plz, n: string) => p.places.some(x => { const y = norm(x); return y === n || y.startsWith(n + ' '); });

/** Orte suchen (Name oder PLZ-Anfang): je Ort alle PLZ, Mittelpunkt und Bundesland */
export function searchTowns(q: string, limit = 8) {
  const s = q.trim();
  if (/^\d{2,5}$/.test(s)) {
    const towns = new Map<string, Plz>();
    for (const p of load().values()) if (p.zip.startsWith(s) && !towns.has(p.town + p.state)) towns.set(p.town + p.state, p);
    return [...towns.values()].slice(0, limit).map(p => town(p.town, p.state)!).filter(Boolean);
  }
  const n = norm(s);
  if (n.length < 2) return [];
  const names = new Map<string, { name: string; state: string; exact: boolean }>();
  for (const p of load().values()) {
    const t = norm(p.town);
    if (t.startsWith(n) && !names.has(p.town + p.state)) names.set(p.town + p.state, { name: p.town, state: p.state, exact: t === n });
  }
  return [...names.values()]
    .map(x => ({ ...town(x.name, x.state)!, exact: x.exact }))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.zips.length - a.zips.length || a.name.localeCompare(b.name, 'de'))
    .slice(0, limit).map(({ exact: _e, ...t }) => t);
}

/** Ein Ort mit allen PLZ (optional nur in einem Bundesland) */
export function town(name: string, state?: string) {
  const n = norm(name);
  const ps = allPlz().filter(p => (!state || p.state === state) && inTown(p, n));
  if (!ps.length) return null;
  const lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length, lng = ps.reduce((s, p) => s + p.lng, 0) / ps.length;
  const st = state ?? ps[0].state;
  return { name: ps.find(p => norm(p.town) === n)?.town ?? name, state: st, stateName: STATES[st] ?? st, zips: ps.map(p => p.zip), lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
}

/**
 * Orte für die Karte rund um einen Punkt: PLZ werden zu Orten zusammengefasst (Mittelpunkt, Anzahl PLZ =
 * grobe Größe). So lässt sich ohne Kartendienst zeigen, welche Orte im Umkreis liegen.
 */
export function mapPlaces(center: { lat: number; lng: number }, km: number) {
  const by = new Map<string, { name: string; lat: number; lng: number; n: number; zips: string[] }>();
  for (const p of plzWithin(center, km)) {
    const k = p.town + p.state;
    const t = by.get(k) ?? { name: p.town, lat: 0, lng: 0, n: 0, zips: [] };
    t.lat += p.lat; t.lng += p.lng; t.n++; t.zips.push(p.zip);
    by.set(k, t);
  }
  return [...by.values()].map(t => ({ name: t.name, lat: Math.round(t.lat / t.n * 1000) / 1000, lng: Math.round(t.lng / t.n * 1000) / 1000, size: t.n, km: Math.round(dist(center, { lat: t.lat / t.n, lng: t.lng / t.n }) * 10) / 10 }))
    .sort((a, b) => b.size - a.size || a.km - b.km);
}
