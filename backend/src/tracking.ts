/* Live-Verfolgung einer Lieferfahrt: Position (nur mit Freigabe des Kuriers, location.ts) und Fahrzeit.
 *
 * - Ohne Freigabe: Status und geschätzte Ankunft, keine Position.
 * - Fahrzeit: mit ORS_API_KEY über das echte Straßennetz (OpenRouteService), sonst Schätzung über Luftlinie.
 * - Straßenname: kommt aus derselben Routenantwort, keine zusätzliche Abfrage. Ohne Schlüssel zeigt ihn nur die Karte.
 *   Ergebnisse werden pro Auftrag zwischengespeichert, damit das Kontingent reicht. */
import { config } from './config.ts';
import { run, now, type Row } from './db.ts';
import { place, km, etaMinutes } from './domain.ts';
import { trackInfo } from './orders.ts';
import { activeShare, isPrecise } from './location.ts';
import { rideDriverId } from './team.ts';

/* ---------- OpenRouteService (optional) ---------- */
type Pt = { lat: number; lng: number };
const routeCache = new Map<string, { at: number; from: Pt; minutes: number; km: number; line: [number, number][]; streets: { from: number; to: number; name: string }[] }>();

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
  const d = place(o[`${which}_zip`])!;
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
  // Abschnitte der Route mit Straßennamen („-“ = ohne Namen)
  const streets = (f.properties.segments ?? []).flatMap((s: any) => s.steps ?? []).filter((s: any) => s.name && s.name !== '-' && s.way_points)
    .map((s: any) => ({ from: s.way_points[0] as number, to: s.way_points[1] as number, name: String(s.name) }));
  const r = { at: now(), from, streets, minutes: Math.max(1, Math.round(f.properties.summary.duration / 60)), km: Math.round(f.properties.summary.distance / 100) / 10, line: (f.geometry.coordinates as [number, number][]).map(([x, y]) => [y, x] as [number, number]) };
  routeCache.set(orderId, r);
  return r;
}

/** Straße an der Position: nächstes Stück der berechneten Route, höchstens 40 m entfernt – sonst lieber keine Angabe */
export function streetAt(p: Pt, line: [number, number][], streets: { from: number; to: number; name: string }[]): string | null {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180), ky = 110_540;
  let best = 40, at = -1;
  for (let i = 0; i + 1 < line.length; i++) {
    const ax = (line[i][1] - p.lng) * kx, ay = (line[i][0] - p.lat) * ky, dx = (line[i + 1][1] - line[i][1]) * kx, dy = (line[i + 1][0] - line[i][0]) * ky;
    const f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + f * dx, ay + f * dy);
    if (d < best) { best = d; at = i; }
  }
  return at < 0 ? null : streets.find(s => at >= s.from && at < s.to)?.name ?? null;
}

/** Alles, was die Live-Karte braucht. Die Position sehen nur der Kunde und der Kurier selbst – ein Firmenkonto nicht (keine Ortung von Teamfahrern). */
export async function liveTrack(o: Row, viewer: string) {
  const base = trackInfo(o) as ReturnType<typeof trackInfo>;
  const allowed = viewer === o.customer_id || viewer === rideDriverId(o);
  const share = allowed ? activeShare(o) : null, sharing = !!share, precise = !!share && isPrecise(share);
  if (!allowed) { base.driverPosition = null; base.locationAt = null; base.heading = null; }
  let simulated = false;
  const toDrop = ['in_transit', 'at_dropoff'].includes(o.status);
  if (!base.driverPosition) routeCache.delete(o.id); // berechnete Route enthält die Position – ohne Freigabe nicht behalten
  const pickup = await placeOf(o, 'pickup');
  const drop = await placeOf(o, 'drop');
  const target = toDrop ? drop : pickup;
  // Demo: ohne echtes GPS fährt der Kurier nach seiner Freigabe sichtbar von der Abholung zum Ziel (zeitbasiert, deutlich markiert)
  if (config.simulateDrive && sharing && !base.driverPosition && o.status === 'in_transit') {
    const f = Math.max(0.03, Math.min(0.97, base.progress));
    // leichte Kurve statt Luftlinie, damit es nach Straße aussieht
    const bend = Math.sin(f * Math.PI) * 0.004;
    base.driverPosition = { lat: pickup.lat + (drop.lat - pickup.lat) * f + bend, lng: pickup.lng + (drop.lng - pickup.lng) * f - bend };
    simulated = true;
  }
  // Die genaue Abholadresse ist für den Kunden ohnehin bekannt; der Zielpunkt hängt vom Fahrtabschnitt ab
  let eta = base.eta, remainingKm: number | null = null, remainingMin: number | null = null, source: 'route' | 'estimate' = 'estimate';
  let routeLine: [number, number][] = [], street: string | null = null;
  if (['confirmed', 'at_pickup', 'in_transit'].includes(o.status) && base.driverPosition) {
    remainingKm = Math.round(km(base.driverPosition, target) * 1.3 * 10) / 10;
    remainingMin = etaMinutes(km(base.driverPosition, target));
    if (config.orsKey) {
      try { const r = await route(o.id, base.driverPosition, target); remainingKm = r.km; remainingMin = r.minutes; routeLine = r.line; source = 'route'; if (precise && !simulated) street = streetAt(base.driverPosition, r.line, r.streets); } catch { /* Schätzung */ }
    }
    if (o.status === 'in_transit') eta = now() + remainingMin * 60_000;
  } else if (o.status === 'in_transit' && eta) remainingMin = Math.max(1, Math.round((eta - now()) / 60_000));
  return {
    ...base, eta, remainingKm, remainingMin, etaSource: source, simulated, sharing, precise, street,
    pickup, drop, target: toDrop ? 'drop' : 'pickup', route: routeLine,
  };
}
