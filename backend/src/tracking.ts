/* Live-Verfolgung einer Fahrt: Standort, Straße, gefahrene Strecke und Fahrzeit.
 *
 * - Die Fahrer-App schickt während einer aktiven Fahrt alle paar Sekunden Position, Richtung, Tempo und
 *   (auf dem Handy per Betriebssystem ermittelt) den Straßennamen.
 * - Wegpunkte werden nur während der Fahrt gespeichert und nach Zustellung/Storno gelöscht (Datenschutz).
 * - Fahrzeit: mit ORS_API_KEY über das echte Straßennetz (OpenRouteService), sonst Schätzung über Luftlinie.
 *   Ergebnisse werden pro Auftrag zwischengespeichert, damit das Kontingent reicht. */
import { config } from './config.ts';
import { all, one, run, now, type Row } from './db.ts';
import { DISTRICTS, km, etaMinutes, num } from './domain.ts';
import { trackInfo } from './orders.ts';

const RIDE = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
const TRAIL_MAX = 300;

/** Position des Fahrers speichern (POST /api/driver/location) */
export function recordPosition(uid: string, b: Record<string, any>) {
  const lat = num(b, 'lat', -90, 90), lng = num(b, 'lng', -180, 180);
  const street = typeof b.street === 'string' ? b.street.trim().slice(0, 80) || null : null;
  const heading = Number.isFinite(Number(b.heading)) && b.heading !== null ? Math.round(Number(b.heading)) % 360 : null;
  const speed = Number.isFinite(Number(b.speed)) && Number(b.speed) >= 0 ? Math.min(60, Number(b.speed)) : null; // m/s
  run('UPDATE drivers SET lat = ?, lng = ?, location_at = ?, street = ?, heading = ?, speed = ? WHERE user_id = ?', lat, lng, now(), street, heading, speed, uid);
  const o = one(`SELECT id FROM orders WHERE (assigned_driver_id = ? OR (driver_id = ? AND assigned_driver_id IS NULL)) AND status IN ('in_transit') ORDER BY confirmed_at DESC LIMIT 1`, uid, uid);
  if (o) {
    const last = one('SELECT at FROM ride_track WHERE order_id = ? ORDER BY at DESC LIMIT 1', o.id);
    if (!last || now() - last.at >= 4000) run('INSERT INTO ride_track (order_id, lat, lng, at) VALUES (?,?,?,?)', o.id, lat, lng, now());
    run(`DELETE FROM ride_track WHERE order_id = ? AND at < (SELECT at FROM ride_track WHERE order_id = ? ORDER BY at DESC LIMIT 1 OFFSET ${TRAIL_MAX - 1})`, o.id, o.id);
  }
  // Wegpunkte abgeschlossener Fahrten sofort löschen
  run(`DELETE FROM ride_track WHERE order_id IN (SELECT id FROM orders WHERE status NOT IN (${RIDE.map(() => '?').join(',')}))`, ...RIDE);
  return { ok: true };
}

/* ---------- OpenRouteService (optional) ---------- */
type Pt = { lat: number; lng: number };
const routeCache = new Map<string, { at: number; from: Pt; minutes: number; km: number; line: [number, number][] }>();

async function ors(path: string, body: object) {
  const res = await fetch(`https://api.openrouteservice.org${path}`, { method: 'POST', headers: { authorization: config.orsKey, 'content-type': 'application/json', accept: 'application/json, application/geo+json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`ORS ${res.status}`);
  return res.json() as Promise<any>;
}
async function geocode(street: string, zip: string): Promise<Pt | null> {
  const r = await fetch(`https://api.openrouteservice.org/geocode/search/structured?address=${encodeURIComponent(street)}&postalcode=${zip}&country=DE&size=1`, { headers: { authorization: config.orsKey }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) return null;
  const c = (await r.json() as any).features?.[0]?.geometry?.coordinates;
  return c ? { lng: c[0], lat: c[1] } : null;
}
/** Genaue Koordinaten der Adresse (einmal pro Auftrag ermittelt und gespeichert); ohne Schlüssel Stadtteil-Mitte */
async function placeOf(o: Row, which: 'pickup' | 'drop'): Promise<Pt> {
  const lat = o[`${which}_lat`], lng = o[`${which}_lng`];
  if (lat != null) return { lat, lng };
  const d = DISTRICTS[o[`${which}_zip`]];
  if (config.orsKey) {
    try {
      const p = await geocode(o[`${which}_street`], o[`${which}_zip`]);
      if (p && km(p, d) < 15) { run(`UPDATE orders SET ${which}_lat = ?, ${which}_lng = ? WHERE id = ?`, p.lat, p.lng, o.id); return p; }
    } catch { /* Schätzung */ }
  }
  return { lat: d.lat, lng: d.lng };
}
async function route(orderId: string, from: Pt, to: Pt) {
  const c = routeCache.get(orderId);
  if (c && now() - c.at < 45_000 && km(c.from, from) < 0.3) return c;
  const j = await ors('/v2/directions/driving-car/geojson', { coordinates: [[from.lng, from.lat], [to.lng, to.lat]] });
  const f = j.features?.[0];
  const r = { at: now(), from, minutes: Math.max(1, Math.round(f.properties.summary.duration / 60)), km: Math.round(f.properties.summary.distance / 100) / 10, line: (f.geometry.coordinates as [number, number][]).map(([x, y]) => [y, x] as [number, number]) };
  routeCache.set(orderId, r);
  return r;
}

/** Alles, was die Live-Karte braucht. Der Kunde sieht den Fahrer nur während der eigenen Fahrt. */
export async function liveTrack(o: Row) {
  const base = trackInfo(o) as ReturnType<typeof trackInfo>;
  let simulated = false;
  const d = o.driver_id ? one('SELECT street, heading, speed, location_at FROM drivers WHERE user_id = ?', o.assigned_driver_id ?? o.driver_id) : null;
  const fresh = !!base.driverPosition;
  const toDrop = ['in_transit', 'at_dropoff'].includes(o.status);
  const pickup = await placeOf(o, 'pickup');
  const drop = await placeOf(o, 'drop');
  const target = toDrop ? drop : pickup;
  // Demo: ohne echtes GPS fährt der Fahrer sichtbar von der Abholung zum Ziel (zeitbasiert, deutlich markiert)
  if (config.simulateDrive && !base.driverPosition && o.status === 'in_transit') {
    const f = Math.max(0.03, Math.min(0.97, base.progress));
    // leichte Kurve statt Luftlinie, damit es nach Straße aussieht
    const bend = Math.sin(f * Math.PI) * 0.004;
    base.driverPosition = { lat: pickup.lat + (drop.lat - pickup.lat) * f + bend, lng: pickup.lng + (drop.lng - pickup.lng) * f - bend };
    simulated = true;
  }
  // Die genaue Abholadresse ist für den Kunden ohnehin bekannt; der Zielpunkt hängt vom Fahrtabschnitt ab
  let eta = base.eta, remainingKm: number | null = null, remainingMin: number | null = null, source: 'route' | 'estimate' = 'estimate';
  let routeLine: [number, number][] = [];
  if (['confirmed', 'at_pickup', 'in_transit'].includes(o.status) && base.driverPosition) {
    remainingKm = Math.round(km(base.driverPosition, target) * 1.3 * 10) / 10;
    remainingMin = etaMinutes(km(base.driverPosition, target));
    if (config.orsKey) {
      try { const r = await route(o.id, base.driverPosition, target); remainingKm = r.km; remainingMin = r.minutes; routeLine = r.line; source = 'route'; } catch { /* Schätzung */ }
    }
    if (o.status === 'in_transit') eta = now() + remainingMin * 60_000;
  } else if (o.status === 'in_transit' && eta) remainingMin = Math.max(1, Math.round((eta - now()) / 60_000));
  const trail = simulated ? Array.from({ length: 12 }, (_, i) => { const f = Math.max(0.03, Math.min(0.97, base.progress)) * i / 11, bend = Math.sin(f * Math.PI) * 0.004; return [pickup.lat + (drop.lat - pickup.lat) * f + bend, pickup.lng + (drop.lng - pickup.lng) * f - bend] as [number, number]; })
    : o.status === 'in_transit' ? all('SELECT lat, lng FROM ride_track WHERE order_id = ? ORDER BY at', o.id).map(p => [p.lat, p.lng] as [number, number]) : [];
  return {
    ...base, eta, remainingKm, remainingMin, etaSource: source, simulated,
    pickup, drop, target: toDrop ? 'drop' : 'pickup',
    street: fresh ? d?.street ?? null : null, heading: fresh ? d?.heading ?? null : null,
    speedKmh: fresh && d?.speed != null ? Math.round(d.speed * 3.6) : null,
    trail, route: routeLine,
  };
}
