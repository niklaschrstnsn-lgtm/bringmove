/* Live-Verfolgung einer Lieferfahrt: Position (nur mit Freigabe des Kuriers, location.ts) und Fahrzeit.
 *
 * - Ohne Freigabe: Status und geschätzte Ankunft, keine Position.
 * - Fahrzeit: mit ORS_API_KEY über das echte Straßennetz (OpenRouteService), sonst Schätzung über Luftlinie.
 * - Straßenname: kommt aus derselben Routenantwort, keine zusätzliche Abfrage. Ohne Schlüssel zeigt ihn nur die Karte.
 *   Ergebnisse werden pro Auftrag zwischengespeichert, damit das Kontingent reicht. */
import { config } from './config.ts';
import { run, now, type Row } from './db.ts';
import { fail, num, place, km, etaMinutes } from './domain.ts';
import { trackInfo } from './orders.ts';
import { activeShare, isPrecise } from './location.ts';
import { canDrive, rideDriverId } from './team.ts';
import { throttle } from './ratelimit.ts';

/* ---------- OpenRouteService (optional) ---------- */
type Pt = { lat: number; lng: number };
const routeCache = new Map<string, { at: number; from: Pt; minutes: number; km: number; line: [number, number][]; streets: { from: number; to: number; name: string }[] }>();

/** HeiGIT hat api.openrouteservice.org am 24.11.2026 abgeschaltet (410). Der Dienst für Adressen (pelias) soll am 31.03.2027 enden, Nachfolger: photon */
const HEIGIT = 'https://api.heigit.org';
/** Nur Dienst und Statuszahl ins Protokoll, nie Adresse oder Position */
const refused = (what: string, status: number) => console.error(`Kartendienst (${what}): Antwort ${status}`);
async function ors(path: string, body: object) {
  const res = await fetch(`${HEIGIT}/openrouteservice${path}`, { method: 'POST', headers: { authorization: config.orsKey, 'content-type': 'application/json', accept: 'application/json, application/geo+json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
  if (!res.ok) { refused('Route', res.status); throw new Error(`ORS ${res.status}`); }
  return res.json() as Promise<any>;
}
async function geocode(street: string, zip: string): Promise<Pt | null> {
  const r = await fetch(`${HEIGIT}/pelias/v1/search/structured?address=${encodeURIComponent(street)}&postalcode=${zip}&country=DE&size=1`, { headers: { authorization: config.orsKey }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) { refused('Adresse', r.status); return null; }
  const f = (await r.json() as any).features?.[0], layer = f?.properties?.layer, c = f?.geometry?.coordinates;
  if (layer && !['address', 'street', 'venue'].includes(layer)) return null; // nur der Ort gefunden: zu ungenau
  return c ? { lng: c[0], lat: c[1] } : null;
}
/** Genaue Koordinaten der Adresse (einmal pro Auftrag ermittelt und gespeichert) oder null */
async function exactPlace(o: Row, which: 'pickup' | 'drop'): Promise<Pt | null> {
  const lat = o[`${which}_lat`], lng = o[`${which}_lng`];
  if (lat != null) return { lat, lng };
  const d = place(o[`${which}_zip`])!;
  if (config.orsKey) {
    try {
      const p = await geocode(o[`${which}_street`], o[`${which}_zip`]);
      if (p && km(p, d) < 15) { run(`UPDATE orders SET ${which}_lat = ?, ${which}_lng = ? WHERE id = ?`, p.lat, p.lng, o.id); return p; }
    } catch { /* Schätzung */ }
  }
  return null;
}
/** … ohne Schlüssel oder ohne Treffer: Stadtteil-Mitte */
const placeOf = async (o: Row, which: 'pickup' | 'drop'): Promise<Pt> => { const p = await exactPlace(o, which); if (p) return p; const d = place(o[`${which}_zip`])!; return { lat: d.lat, lng: d.lng }; };
/** Auto, Rad oder zu Fuß: jede Art hat eigene Wege und Zeiten */
const PROFILE: Record<string, string> = { car: 'driving-car', cargobike: 'cycling-regular', bike: 'cycling-regular', foot: 'foot-walking' };
/** Eigene kurze Texte statt der förmlichen Sätze des Routendienstes */
const TURN = ['Links abbiegen', 'Rechts abbiegen', 'Scharf links abbiegen', 'Scharf rechts abbiegen', 'Leicht links abbiegen', 'Leicht rechts abbiegen', 'Geradeaus weiter', 'In den Kreisverkehr', 'Kreisverkehr verlassen', 'Wenden', 'Ziel erreicht', 'Los geht es', 'Links halten', 'Rechts halten'];
function stepText(s: any, name: string | null) {
  const t = Number(s.type), exit = Number(s.exit_number);
  const what = t === 7 && exit > 0 ? `Im Kreisverkehr die ${exit}. Ausfahrt nehmen` : TURN[t] ?? 'Dem Weg folgen';
  return t !== 10 && name ? `${what}, ${name}` : what;
}
/** Abbiegehinweis: `at` = Punkt der Linie, an dem er gilt; `type` nach OpenRouteService (0 links, 1 rechts, … 10 Ziel) */
export type Step = { at: number; type: number; text: string; name: string | null };
async function directions(from: Pt, to: Pt, mode: string | null) {
  const j = await ors(`/v2/directions/${PROFILE[mode ?? 'car'] ?? PROFILE.car}/geojson`, { coordinates: [[from.lng, from.lat], [to.lng, to.lat]], instructions: true });
  const f = j.features?.[0], raw: any[] = (f.properties.segments ?? []).flatMap((s: any) => s.steps ?? []).filter((s: any) => s.way_points);
  const named = (s: any) => (s.name && s.name !== '-' ? String(s.name) : null);
  return {
    minutes: Math.max(1, Math.round(f.properties.summary.duration / 60)), km: Math.round(f.properties.summary.distance / 100) / 10,
    line: (f.geometry.coordinates as [number, number][]).map(([x, y]) => [y, x] as [number, number]),
    steps: raw.map((s): Step => ({ at: s.way_points[0], type: Number(s.type), text: stepText(s, named(s)), name: named(s) })),
    // Abschnitte der Route mit Straßennamen
    streets: raw.filter(named).map(s => ({ from: s.way_points[0] as number, to: s.way_points[1] as number, name: String(s.name) })),
  };
}
/** POST /api/orders/:oid/route {lat, lng}: Wegbeschreibung für den Kurier ab seiner Position.
 *  Die Position wird nur für diese eine Berechnung benutzt: nicht gespeichert, nicht für den Kunden sichtbar, unabhängig vom Teilen (location.ts). */
export async function navRoute(o: Row | undefined, uid: string, b: Record<string, any>) {
  if (!o || !canDrive(o, uid) || rideDriverId(o) !== uid) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (!['confirmed', 'in_transit'].includes(o!.status)) fail(409, 'state', 'Für diesen Schritt gibt es keine Wegbeschreibung.');
  if (!config.orsKey) fail(503, 'no_navigation', 'Die Wegbeschreibung ist gerade nicht verfügbar. Nutze die Karten-App.');
  const cut = (x: number) => Math.round(x * 1e5) / 1e5, from = { lat: cut(num(b, 'lat', -90, 90)), lng: cut(num(b, 'lng', -180, 180)) };
  throttle(`route:${uid}`, 60, 10 * 60_000, 'Die Route wurde sehr oft neu berechnet. Nutze kurz die Karten-App.');
  const target = o!.status === 'in_transit' ? 'drop' as const : 'pickup' as const, to = await exactPlace(o!, target);
  if (!to) fail(409, 'address', 'Diese Adresse haben wir auf der Karte nicht genau gefunden. Nutze die Karten-App.');
  try { const { streets: _, ...r } = await directions(from, to!, o!.mode); return { ...r, target }; }
  catch { return fail(502, 'route_failed', 'Die Route lässt sich gerade nicht berechnen. Nutze die Karten-App.'); }
}
async function route(orderId: string, from: Pt, to: Pt, mode: string | null) {
  const c = routeCache.get(orderId);
  if (c && now() - c.at < 45_000 && km(c.from, from) < 0.3) return c;
  const { steps: _, ...d } = await directions(from, to, mode), r = { at: now(), from, ...d };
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
      try { const r = await route(o.id, base.driverPosition, target, o.mode); remainingKm = r.km; remainingMin = r.minutes; routeLine = r.line; source = 'route'; if (precise && !simulated) street = streetAt(base.driverPosition, r.line, r.streets); } catch { /* Schätzung */ }
    }
    if (o.status === 'in_transit') eta = now() + remainingMin * 60_000;
  } else if (o.status === 'in_transit' && eta) remainingMin = Math.max(1, Math.round((eta - now()) / 60_000));
  return {
    ...base, eta, remainingKm, remainingMin, etaSource: source, simulated, sharing, precise, street,
    pickup, drop, target: toDrop ? 'drop' : 'pickup', route: routeLine,
  };
}
