/* Fachliche Regeln und Konstanten von BringMove */
import { randomInt } from 'node:crypto';
import { plz, allPlz } from './plz.ts';
import { forbiddenItem, FORBIDDEN_TEXT, plateFormat, PLATE_TEXT } from './regeln.ts';

export class HttpError extends Error {
  status: number; code: string; details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) { super(message); this.status = status; this.code = code; this.details = details; }
}
export const fail = (status: number, code: string, message: string, details?: unknown): never => { throw new HttpError(status, code, message, details); };

/** Servicegebiet Darmstadt und Umgebung – PLZ → Stadtteil mit ungefährem Mittelpunkt */
export const DISTRICTS: Record<string, { name: string; lat: number; lng: number }> = {
  '64283': { name: 'Darmstadt-Mitte', lat: 49.8728, lng: 8.6512 },
  '64285': { name: 'Darmstadt-Bessungen', lat: 49.8597, lng: 8.6533 },
  '64287': { name: 'Darmstadt-Ost', lat: 49.8711, lng: 8.6772 },
  '64289': { name: 'Darmstadt-Kranichstein', lat: 49.8986, lng: 8.6764 },
  '64291': { name: 'Darmstadt-Arheilgen', lat: 49.9161, lng: 8.6450 },
  '64293': { name: 'Darmstadt-Nord', lat: 49.8890, lng: 8.6420 },
  '64295': { name: 'Darmstadt-West', lat: 49.8680, lng: 8.6250 },
  '64297': { name: 'Darmstadt-Eberstadt', lat: 49.8170, lng: 8.6350 },
  '64347': { name: 'Griesheim', lat: 49.8634, lng: 8.5650 },
  '64319': { name: 'Pfungstadt', lat: 49.8056, lng: 8.6036 },
};

export const CATEGORIES = ['Möbel', 'Elektrogeräte', 'Kartons & Kisten', 'Fahrrad & Sport', 'Sonstiges'];
export const SIZES = ['XS', 'S', 'M', 'L'] as const;
export const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
/** Obergrenze Warenwert in Cent; 0 = keine Grenze (Entscheidung Eigentümer 06.12.2026: Nutzer sind selbst verantwortlich) */
export const MAX_VALUE_CENTS = 0;
export const MAX_CODE_ATTEMPTS = 3;
export const PRICE_HINT: Record<string, [number, number]> = { XS: [8, 12], S: [12, 18], M: [18, 26], L: [28, 40] };

export const ACTIVE = ['open', 'confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
export const RIDE = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];

/* ---------- Validierung ---------- */
type Body = Record<string, any>;
export function str(b: Body, k: string, opts: { min?: number; max?: number; optional?: boolean } = {}): string {
  const v = b?.[k];
  if (v == null || v === '') { if (opts.optional) return ''; fail(400, 'validation', `Feld „${k}“ fehlt.`); }
  if (typeof v !== 'string') fail(400, 'validation', `Feld „${k}“ ist ungültig.`);
  const s = v.trim();
  if (opts.min && s.length < opts.min) fail(400, 'validation', `Feld „${k}“ ist zu kurz.`);
  if (s.length > (opts.max ?? 500)) fail(400, 'validation', `Feld „${k}“ ist zu lang.`);
  return s;
}
export function num(b: Body, k: string, min: number, max: number): number {
  const v = Number(b?.[k]);
  if (!Number.isFinite(v) || v < min || v > max) fail(400, 'validation', `Feld „${k}“ muss zwischen ${min} und ${max} liegen.`);
  return v;
}
export const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s);
export function normPhone(s: string): string {
  const d = s.replace(/[^\d+]/g, '');
  const n = d.startsWith('+') ? d : d.startsWith('00') ? '+' + d.slice(2) : d.startsWith('0') ? '+49' + d.slice(1) : '+49' + d;
  if (!/^\+\d{9,15}$/.test(n)) fail(400, 'phone', 'Bitte gib eine gültige Handynummer ein.');
  return n;
}
/** Name: mindestens ein Buchstabe, keine Zahlen („123“) – gleiche Regel wie in der App (register.tsx) */
export const nameProblem = (s: string) => !/\p{L}/u.test(s) || /\d/.test(s) ? 'Bitte gib deinen Namen ohne Zahlen an.' : null;
export const maskPhone = (p?: string | null) => !p ? null : p.startsWith('+49') ? `+49 ${p.slice(3, 6)} •••• ${p.slice(-4)}` : `${p.slice(0, 6)} •••• ${p.slice(-4)}`;
/* Ob eine PLZ zu einem Servicegebiet gehört, entscheidet serviceareas.ts (Tabelle service_areas) – hier nur der Einstieg,
 * damit domain.ts ohne Datenbank auskommt. 'active' = wird bedient, 'paused' = Gebiet pausiert, null = kein Gebiet. */
export type AreaState = 'active' | 'paused' | null;
let areaCheck: (zip: string) => AreaState = zip => (DISTRICTS[zip] ? 'active' : null);
export const setAreaCheck = (fn: (zip: string) => AreaState) => { areaCheck = fn; };
export const areaState = (zip: string) => areaCheck(zip);
export const zipServiced = (zip: string) => areaCheck(zip) === 'active';

/** Ort zu einer PLZ: Darmstädter Stadtteile aus DISTRICTS, sonst jede deutsche Zustell-PLZ (plz.ts) */
export function place(zip: string | null | undefined): { name: string; lat: number; lng: number } | undefined {
  if (!zip) return undefined;
  const d = DISTRICTS[zip];
  if (d) return d;
  const p = plz(zip);
  return p ? { name: p.town, lat: p.lat, lng: p.lng } : undefined;
}
/** Passt die PLZ zum Ort? Fehlertext oder null. Nur bei klaren Fehlern: Der Ort ist bekannt, liegt aber mehr als 10 km von der PLZ entfernt.
 *  (App-Test 25.12.2026: „BringMove, Darmstadt“ stand 19,7 km entfernt, weil im Profil eine PLZ aus einem anderen Ort eingetragen war.) */
export function zipCityProblem(zip: string, city: string): string | null {
  const p = plz(zip), name = city.trim().toLowerCase();
  if (!p || !name) return null;
  const same = allPlz().filter(x => x.places.some(n => { const l = n.toLowerCase(); return l === name || l.startsWith(name + ' ') || l.startsWith(name + '-') || name.startsWith(l + ' ') || name.startsWith(l + '-'); }));
  if (!same.length || same.some(x => km(x, p) <= 10)) return null;
  return `Die PLZ ${zip} gehört zu ${p.town}, nicht zu ${city.trim()}. Bitte prüfe PLZ und Ort.`;
}
/** Wie district(), aber für neue Aufträge: das Gebiet muss gerade aktiv sein */
export function servicedDistrict(zip: string, field: string) {
  const d = district(zip, field);
  if (!zipServiced(zip)) fail(400, 'service_area', `${field}: In ${d.name} nehmen wir gerade keine neuen Aufträge an.`);
  return d;
}
/** PLZ in einem (aktiven oder pausierten) Servicegebiet */
export function district(zip: string, field: string) {
  const d = place(zip);
  if (!d || !areaCheck(zip)) fail(400, 'service_area', /^\d{5}$/.test(zip) ? `${field}: Diese PLZ liegt außerhalb des Servicegebiets.` : `${field}: Bitte gib eine gültige PLZ an.`);
  return d!;
}
export function street(b: Body, k: string, label: string) {
  const s = str(b, k, { max: 120 });
  if (s.length < 5 || !/\d/.test(s)) fail(400, 'validation', `${label}: Bitte Straße und Hausnummer angeben.`);
  return s;
}
export function checkTitle(title: string) {
  if (title.length < 3) fail(400, 'validation', 'Bitte gib eine Bezeichnung ein.');
  if (forbiddenItem(title)) fail(400, 'prohibited', FORBIDDEN_TEXT);
}
/** Kennzeichen aus einer Eingabe, in einheitlicher Schreibweise */
export function plateFrom(b: Body, k: string): string {
  return plateFormat(str(b, k, { max: 30 })) ?? fail(400, 'plate', PLATE_TEXT);
}
export function strongPassword(pw: string) {
  if (pw.length < 10 || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) fail(400, 'weak_password', 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.');
}

/* ---------- Zeit & Formatierung ---------- */
const TZ = 'Europe/Berlin';
export function berlinDate(ts = Date.now()): string { return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(ts); }
/** Stunde (0–23) in Berlin. Über formatToParts: neuere ICU-Versionen (Node 22.2x, Chrome) formatieren nur die Stunde als „10 Uhr“ */
export function berlinHour(ts = Date.now()): number { return Number(new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).formatToParts(ts).find(p => p.type === 'hour')?.value); }
export function hm(ts: number) { return new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(ts); }
export function addDays(date: string, n: number) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
/** Ein Zeitfenster ist buchbar, wenn es heute frühestens in einer Stunde endet bzw. an einem späteren Tag liegt (max. 14 Tage) */
export function slotAvailable(date: string, slot: string) {
  if (!SLOTS.includes(slot)) return false;
  const today = berlinDate();
  if (date < today || date > addDays(today, 14)) return false;
  if (date > today) return true;
  return Number(slot.slice(6, 8)) - 1 > berlinHour();
}
export function slotEnd(date: string, slot: string): number {
  const m = slot.match(/(\d\d):(\d\d)$/); return berlinTime(date, m ? Number(m[1]) : 20);
}
/** Beginn des Zeitfensters („10:00–12:00“ oder nach einer Verspätung „ab 12:30“) */
export function slotStart(date: string, slot: string): number {
  const m = slot.match(/(\d\d):(\d\d)/); return berlinTime(date, m ? Number(m[1]) : 8, m ? Number(m[2]) : 0);
}
function berlinTime(date: string, h: number, min = 0): number {
  const off = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(new Date(date + 'T12:00:00Z')).find(p => p.type === 'timeZoneName')?.value.replace('GMT', '') || '+1';
  const sign = off.startsWith('-') ? '-' : '+'; const hh = String(Math.abs(parseInt(off, 10)) || 0).padStart(2, '0');
  return new Date(`${date}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00${sign}${hh}:00`).getTime();
}
export function dayLabel(date: string) {
  const today = berlinDate();
  if (date === today) return 'Heute';
  if (date === addDays(today, 1)) return 'Morgen';
  const d = new Date(date + 'T12:00:00Z');
  return `${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getUTCDay()]}, ${date.slice(8, 10)}.${date.slice(5, 7)}.`;
}
/** Wie dayLabel(), aber immer mit Datum: „Heute (25.12.)“ */
export function dayLabelLong(date: string) {
  const l = dayLabel(date);
  return l.includes(',') ? l : `${l} (${date.slice(8, 10)}.${date.slice(5, 7)}.)`;
}
export const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',') + ' €';
export const code6 = () => String(100000 + Math.floor(Math.random() * 900000));
/** 6-stelliger Code aus kryptografisch sicherem Zufall (für vom Support neu erzeugte Abhol- und Übergabe-Codes) */
export const secureCode6 = () => String(randomInt(100000, 1000000));
/** 4-stelliger Übergabe-Code des Kunden (Eigentümer 21.12.2026); nach 3 Fehlversuchen gesperrt (MAX_CODE_ATTEMPTS) */
export const secureCode4 = () => String(randomInt(1000, 10000));
export const shortName = (first: string, last: string) => `${first} ${last.charAt(0)}.`;

/** Luftlinie in km */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
/** Stadtverkehr: ca. 22 km/h im Schnitt, Umwegfaktor 1,3 */
export const etaMinutes = (distKm: number) => Math.max(2, Math.round(distKm * 1.3 / 22 * 60));
