/* Servicegebiete (Masterplan „Fundament“, Expansion): Welche PLZ BringMove gerade bedient,
 * steht in der Tabelle `service_areas` (Darmstadt = Gebiet 1, angelegt in Migration 07).
 * Seit 07.12.2026 kennt BringMove alle deutschen Zustell-PLZ (plz.ts). Neue Gebiete legt das Team in der Konsole an –
 * als ganzer Ort (alle PLZ von „Frankfurt am Main“) oder als Umkreis um eine PLZ – und schaltet sie per Klick frei
 * (Recht `system.manage`, Inhaber). Pausiert = keine neuen Aufträge und Inserate; Laufendes bleibt unberührt.
 * Nachfrage außerhalb der Gebiete (Warteliste, Fahrer, PLZ-Abfragen in der App) zeigt GET /api/staff/demand. */
import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { all, one, run, id, now } from './db.ts';
import { DISTRICTS, fail, place, setAreaCheck, berlinDate, type AreaState } from './domain.ts';
import { requireStaff, audit } from './staff.ts';
import { plz, plzWithin, searchTowns, town, mapPlaces, STATES } from './plz.ts';
import { throttle } from './ratelimit.ts';
import { requireAuth } from './auth.ts';

const optionalAuth = (req: any) => { if (!req.headers.authorization) return null; try { return requireAuth(req); } catch { return null; } };

function areaRows() { return all('SELECT id, zips, active FROM service_areas').map(a => ({ id: a.id as string, active: !!a.active, zips: new Set(JSON.parse(a.zips) as string[]) })); }

/** Zustand einer PLZ: in einem aktiven Gebiet, nur in pausierten oder in keinem */
export function areaStateOf(zip: string): AreaState {
  if (!place(zip)) return null;
  const areas = areaRows();
  if (!areas.length) return DISTRICTS[zip] ? 'active' : null; // ältere Datenbank ohne Gebiete: wie bisher
  let paused = false;
  for (const a of areas) if (a.zips.has(zip)) { if (a.active) return 'active'; paused = true; }
  return paused ? 'paused' : null;
}
setAreaCheck(areaStateOf);
export const isServiced = (zip: string) => areaStateOf(zip) === 'active';

export function serviceAreas() {
  return all('SELECT * FROM service_areas ORDER BY created_at').map(a => {
    const zips = JSON.parse(a.zips) as string[];
    return {
      id: a.id, name: a.name, active: !!a.active, createdAt: a.created_at,
      zipCount: zips.length,
      districts: zips.filter(z => place(z)).map(z => ({ zip: z, name: place(z)!.name })),
    };
  });
}

/** Neues Gebiet (pausiert) aus einem Ort oder einem Umkreis um eine PLZ */
export function areaFromBody(b: Record<string, any>) {
  if (b.town) {
    const t = town(String(b.town), b.state ? String(b.state) : undefined) ?? fail(404, 'not_found', 'Diesen Ort kennen wir nicht.');
    return { name: String(b.name || t!.name).slice(0, 80), zips: t!.zips };
  }
  const zip = String(b.zip ?? ''), p = place(zip);
  if (!p) fail(400, 'validation', 'Bitte gib eine gültige PLZ an.');
  const r = Number(b.radiusKm);
  if (!(r >= 1 && r <= 60)) fail(400, 'validation', 'Umkreis: 1 bis 60 km.');
  const zips = plzWithin(p!, r).map(x => x.zip);
  if (!zips.includes(zip)) zips.unshift(zip);
  return { name: String(b.name || `${p!.name} + ${r} km`).slice(0, 80), zips };
}

/** Nur ein gekürzter Hash (Konto oder IP) – zum Zählen „einmal pro Person und Tag“, nicht zum Zuordnen */
const who = (req: any) => createHash('sha256').update(optionalAuth(req)?.userId ?? 'ip:' + String(req.ip)).digest('base64url').slice(0, 16);
/** Abfrage einer PLZ außerhalb der Gebiete merken (einmal pro Person, PLZ und Tag) – zeigt die Nachfrage in der Konsole */
function noteInterest(zip: string, req: any, source: string) {
  run('INSERT OR IGNORE INTO area_interest (zip, day, who, source, created_at) VALUES (?,?,?,?,?)', zip, berlinDate(), who(req), source, now());
}

export function placeInfo(zip: string) {
  const p = place(zip), x = plz(zip);
  if (!p) return { zip, known: false, name: null, town: null, state: null, lat: null, lng: null, serviced: false, paused: false };
  const st = areaStateOf(zip);
  return { zip, known: true, name: p.name, town: x?.town ?? p.name, state: x ? STATES[x.state] ?? x.state : 'Hessen', lat: p.lat, lng: p.lng, serviced: st === 'active', paused: st === 'paused' };
}

/** Nachfrage je Ort: Warteliste, Fahrer mit Standort dort, PLZ-Abfragen in der App (letzte 90 Tage) */
export function demand() {
  type D = { town: string; state: string; zips: Set<string>; waitCustomers: number; waitDrivers: number; waitCompanies: number; waitMarket: number; waitProviders: number; waitShops: number; confirmed: number; drivers: number; lookups: number; serviced: boolean; paused: boolean };
  const by = new Map<string, D>();
  const add = (zip: string | null) => {
    if (!zip) return null;
    const x = plz(zip), p = place(zip);
    if (!p) return null;
    const key = x ? x.town + '|' + x.state : 'Darmstadt|HE';
    let d = by.get(key);
    if (!d) { const st = areaStateOf(zip); d = { town: x?.town ?? 'Darmstadt', state: x ? STATES[x.state] ?? x.state : 'Hessen', zips: new Set(), waitCustomers: 0, waitDrivers: 0, waitCompanies: 0, waitMarket: 0, waitProviders: 0, waitShops: 0, confirmed: 0, drivers: 0, lookups: 0, serviced: st === 'active', paused: st === 'paused' }; by.set(key, d); }
    d.zips.add(zip);
    return d;
  };
  for (const w of all('SELECT role, zip, confirmed_at FROM waitlist')) {
    const d = add(w.zip); if (!d) continue;
    if (w.role === 'customer') d.waitCustomers++; else if (w.role === 'company') d.waitCompanies++; else if (w.role === 'market') d.waitMarket++; else if (w.role === 'provider') d.waitProviders++; else if (w.role === 'shop') d.waitShops++; else d.waitDrivers++;
    if (w.confirmed_at) d.confirmed++;
  }
  for (const r of all("SELECT base_zip FROM drivers WHERE base_zip IS NOT NULL AND COALESCE(account_type, 'private') != 'employee'")) { const d = add(r.base_zip); if (d) d.drivers++; }
  for (const r of all('SELECT zip, COUNT(*) AS n FROM area_interest WHERE created_at > ? GROUP BY zip', now() - 90 * 86_400_000)) { const d = add(r.zip); if (d) d.lookups += r.n; }
  const rows = [...by.values()].map(d => ({ ...d, zips: [...d.zips].sort(), score: d.waitCustomers + d.waitMarket + d.lookups + 2 * (d.waitDrivers + d.waitCompanies + d.drivers) }));
  return {
    outside: rows.filter(r => !r.serviced).sort((a, b) => b.score - a.score),
    inside: rows.filter(r => r.serviced).sort((a, b) => b.score - a.score),
  };
}

export function registerServiceAreaRoutes(app: FastifyInstance) {
  app.get('/api/service-areas', async () => serviceAreas().filter(a => a.active).map(({ districts, ...a }) => ({ ...a, districts: districts.slice(0, 50) })));

  /** PLZ prüfen (App: Auftrag, Adresse, Inserat, Einsatzgebiet). Außerhalb der Gebiete wird die Nachfrage gezählt. */
  app.get('/api/places/:zip', async req => {
    const zip = String((req.params as any).zip);
    if (!/^\d{5}$/.test(zip)) fail(400, 'validation', 'Bitte gib eine gültige PLZ an.');
    throttle('places:' + who(req), 300, 10 * 60_000);
    const info = placeInfo(zip);
    if (info.known && !info.serviced && optionalAuth(req)?.role !== 'admin') noteInterest(zip, req, String((req.query as any)?.source ?? 'app').slice(0, 20));
    return info;
  });
  /** Orte suchen (Name oder PLZ-Anfang) – Standortwahl im Marktplatz */
  app.get('/api/places', async req => {
    const q = String((req.query as any)?.q ?? '');
    return searchTowns(q).map(t => ({ name: t.name, state: t.stateName, zip: t.zips[0], zipCount: t.zips.length, lat: t.lat, lng: t.lng }));
  });
  /** Orte rund um eine PLZ für die Umkreis-Karte */
  app.get('/api/places/:zip/map', async req => {
    const zip = String((req.params as any).zip), km = Math.min(200, Math.max(1, Number((req.query as any)?.km) || 10));
    const p = place(zip) ?? fail(404, 'not_found', 'Diese PLZ kennen wir nicht.');
    const zips = plzWithin(p!, km * 1.45);
    return { center: { zip, name: p!.name, lat: p!.lat, lng: p!.lng }, km, zipsInside: zips.filter(z => z.km <= km).length,
      places: mapPlaces(p!, km * 1.45).slice(0, 400), dots: zips.slice(0, 800).map(z => [z.lat, z.lng]) };
  });

  app.get('/api/staff/service-areas', async req => { requireStaff(req, 'orders.read'); return serviceAreas(); });
  app.get('/api/staff/places', async req => { requireStaff(req, 'orders.read'); return searchTowns(String((req.query as any)?.q ?? ''), 10).map(t => ({ name: t.name, state: t.state, stateName: t.stateName, zipCount: t.zips.length })); });
  app.post('/api/staff/service-areas/preview', async req => {
    requireStaff(req, 'orders.read');
    const a = areaFromBody((req.body ?? {}) as any);
    const st = a.zips.map(z => areaStateOf(z));
    return { name: a.name, zipCount: a.zips.length, alreadyActive: st.filter(s => s === 'active').length, sample: a.zips.slice(0, 12).map(z => ({ zip: z, name: place(z)!.name })) };
  });
  app.post('/api/staff/service-areas', async req => {
    const s = requireStaff(req, 'system.manage');
    const a = areaFromBody((req.body ?? {}) as any);
    const aid = id('area');
    run('INSERT INTO service_areas (id, name, zips, active, created_at) VALUES (?,?,?,0,?)', aid, a.name, JSON.stringify(a.zips), now());
    audit(s, 'Servicegebiet angelegt', aid, `${a.name} (${a.zips.length} PLZ)`);
    return serviceAreas();
  });
  app.delete('/api/staff/service-areas/:aid', async req => {
    const s = requireStaff(req, 'system.manage');
    const aid = (req.params as any).aid as string;
    const a = one('SELECT * FROM service_areas WHERE id = ?', aid) ?? fail(404, 'not_found', 'Gebiet nicht gefunden.');
    if (a!.active) fail(409, 'active', 'Bitte pausiere das Gebiet zuerst.');
    run('DELETE FROM service_areas WHERE id = ?', aid);
    audit(s, 'Servicegebiet gelöscht', aid, a!.name);
    return serviceAreas();
  });
  app.post('/api/staff/service-areas/:aid/active', async req => {
    const s = requireStaff(req, 'system.manage');
    const aid = (req.params as any).aid as string, active = !!(req.body as any)?.active;
    const a = one('SELECT * FROM service_areas WHERE id = ?', aid) ?? fail(404, 'not_found', 'Gebiet nicht gefunden.');
    run('UPDATE service_areas SET active = ? WHERE id = ?', active ? 1 : 0, aid);
    audit(s, active ? 'Servicegebiet aktiviert' : 'Servicegebiet pausiert', aid, a!.name);
    return serviceAreas();
  });
  app.get('/api/staff/demand', async req => { requireStaff(req, 'orders.read'); return demand(); });
}
