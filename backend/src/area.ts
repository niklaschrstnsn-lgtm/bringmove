/* Einsatzgebiet der Fahrer: gewählte PLZ und Umkreis in km. Der GPS-Standort zählt hier bewusst nie (Vorgabe Eigentümer 22.12.2026, location.ts).
 * - Der Markt zeigt standardmäßig nur Aufträge im Umkreis (mit Entfernung), auf Wunsch alle.
 * - Neue Anfragen und wieder frei gewordene Aufträge werden nur Fahrern im Umkreis gemeldet:
 *   online immer, offline nur wenn „auch offline benachrichtigen“ eingeschaltet ist –
 *   und nur, wenn Tag und Zeitfenster zur Verfügbarkeit des Fahrers passen (availability.ts). */
import { testVisible } from './testorders.ts';
import { all, one, run, now, type Row } from './db.ts';
import { place, km, fail, hm } from './domain.ts';
import { expressOf } from './express.ts';
import { notify } from './messaging.ts';
import { config } from './config.ts';
import { fitsSchedule } from './availability.ts';
import { fittingModes, tripKmOf, type Mode } from './modes.ts';
import { vehicleInfo } from './vehicles.ts';
import { limitReached } from './privatelimit.ts';
import { rememberReach } from './cargo.ts';

// Format nicht umbauen: website/build.mjs liest RADIUS_OPTIONS per Regex
export const RADIUS_OPTIONS = [2, 5, 10, 15, 25, 50];

export type Area = { baseZip: string | null; baseDistrict: string | null; radiusKm: number; notifyOffline: boolean };
export function areaOf(d: Row): Area {
  return { baseZip: d.base_zip ?? null, baseDistrict: d.base_zip ? place(d.base_zip)?.name ?? null : null, radiusKm: d.radius_km ?? 10, notifyOffline: !!d.notify_offline };
}

/** Bezugspunkt: gewählte PLZ, sonst keiner (= keine Einschränkung) */
export function basePoint(d: Row): { lat: number; lng: number } | null {
  const z = d.base_zip && place(d.base_zip);
  return z ? { lat: z.lat, lng: z.lng } : null;
}
const pickupPoint = (o: Row) => o.pickup_lat != null ? { lat: o.pickup_lat, lng: o.pickup_lng } : place(o.pickup_zip);

/** Entfernung Fahrer → Abholung in km (eine Nachkommastelle), null ohne Bezugspunkt */
export function distanceKm(d: Row, o: Row): number | null {
  const b = basePoint(d), p = pickupPoint(o);
  return b && p ? Math.round(km(b, p) * 10) / 10 : null;
}
export const inRadius = (d: Row, o: Row) => { const x = distanceKm(d, o); return x == null || x <= (d.radius_km ?? 10); };

const FITS_TEXT: Record<Mode, string> = { car: 'passt zu deinem Auto', cargobike: 'passt auf dein Lastenrad', bike: 'passt aufs Fahrrad', foot: 'zu Fuß machbar' };
/** Warum bekomme ich diese Meldung? Ohne bekannte Fahrzeugklasse (alte Konten) wird nichts behauptet */
const fitsText = (d: Row, mode: Mode) => mode === 'car' && !vehicleInfo(d).fits ? '' : ` · ${FITS_TEXT[mode]}`;

/** Fahrer im Umkreis über eine neue oder wieder freie Anfrage informieren */
/** Meldet die Anfrage allen passenden Kurieren und gibt zurück, wie viele das waren */
/** Welche Kuriere würden wir zu dieser Anfrage gerade anfragen? Gleiche Regeln für die Meldung und für die Zahl vor dem Abschicken.
 *  Ohne Datum (z. B. auf einer Inseratsseite) zählt der Kalender nicht. */
export function fittingCouriers(o: Row, exceptDriver?: string | string[] | null): { d: Row; mode: Mode }[] {
  const drivers = all(`SELECT * FROM drivers WHERE verification = 'verified' AND selfie_status = 'ok' AND (online = 1 OR notify_offline = 1)`);
  const out: { d: Row; mode: Mode }[] = [];
  for (const d of drivers) {
    if ([exceptDriver].flat().includes(d.user_id) || d.user_id === o.customer_id || !testVisible(o, d.user_id) || !inRadius(d, o) || (o.win_date && !fitsSchedule(d, o.win_date, o.win_slot))) continue;
    const [mode] = fittingModes(d, o, tripKmOf(o));
    if (!mode) continue; // passt nicht zu Transportart/Fahrzeug (auch nach Maßen, cargo.ts)
    if (limitReached(d.user_id)) continue; // privat und Jahresgrenze erreicht: kann gerade nichts annehmen
    out.push({ d, mode });
  }
  return out;
}

export function notifyNearby(o: Row, kind: 'new' | 'reopened' | 'changed', exceptDriver?: string | string[] | null): number {
  let sent = 0;
  // Sofort-Transport (express.ts): nur solange die Angebotsfrist läuft
  const express = expressOf(o.id);
  if (express && now() >= express.offer_deadline_at) return 0;
  for (const { d, mode } of fittingCouriers(o, exceptDriver)) {
    const dist = distanceKm(d, o);
    sent++;
    rememberReach(o.id, d.user_id);
    notify(d.user_id, {
      type: 'new_request',
      title: express ? `Sofort-Transport in deiner Nähe – Angebote bis ${hm(express.offer_deadline_at)} Uhr` : kind === 'new' ? 'Neue Transportanfrage in deiner Nähe' : kind === 'changed' ? 'Geänderte Anfrage in deiner Nähe' : 'Auftrag in deiner Nähe wieder frei',
      body: `${o.title}${o.assembly && o.assembly !== 'none' ? ' · mit Montage' : ''} · ${o.pickup_district} → ${o.drop_district}${dist != null ? ` · ${String(dist).replace('.', ',')} km entfernt` : ''}${fitsText(d, mode)}`,
      link: { screen: 'driver/job', params: { id: o.id } }, orderId: o.id,
      ...(o.image ? { image: `${config.publicUrl}/uploads/${o.image}` } : {}),
    });
  }
  return sent;
}

/** PATCH /api/driver/area */
export function setArea(uid: string, b: Record<string, any>) {
  const zip = b.baseZip === null || b.baseZip === '' ? null : String(b.baseZip ?? '');
  if (zip !== null && !place(zip)) fail(400, 'validation', 'Bitte gib eine gültige PLZ an.');
  const r = Number(b.radiusKm);
  if (!RADIUS_OPTIONS.includes(r)) fail(400, 'validation', `Umkreis: ${RADIUS_OPTIONS.join(', ')} km.`);
  run('UPDATE drivers SET base_zip = ?, radius_km = ?, notify_offline = ? WHERE user_id = ?', zip, r, b.notifyOffline === true ? 1 : 0, uid);
  return areaOf(one('SELECT * FROM drivers WHERE user_id = ?', uid)!);
}
