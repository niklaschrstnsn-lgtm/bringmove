/* Servicegebiete (Masterplan „Fundament“, Vorbereitung Expansion): Welche PLZ BringMove gerade bedient,
 * steht in der Tabelle `service_areas` (Darmstadt = Gebiet 1, angelegt in Migration 07).
 * DISTRICTS in domain.ts bleibt die Liste der bekannten Stadtteile mit Koordinaten (Format nicht umbauen –
 * die Website liest es). Ein Gebiet lässt sich in der Konsole pausieren (Recht `system.manage`, Inhaber):
 * dann nimmt BringMove dort keine neuen Aufträge und Inserate an; Laufendes bleibt unberührt. */
import type { FastifyInstance } from 'fastify';
import { all, one, run } from './db.ts';
import { DISTRICTS, fail, setZipCheck } from './domain.ts';
import { requireStaff, audit } from './staff.ts';

/** PLZ wird gerade bedient (bekannter Stadtteil in einem aktiven Gebiet) */
export function isServiced(zip: string) {
  if (!DISTRICTS[zip]) return false;
  const areas = all('SELECT zips, active FROM service_areas');
  if (!areas.length) return true; // ältere Datenbank ohne Gebiete: alles wie bisher
  return areas.some(a => a.active && (JSON.parse(a.zips) as string[]).includes(zip));
}
setZipCheck(isServiced);

export function serviceAreas() {
  return all('SELECT * FROM service_areas ORDER BY created_at').map(a => ({
    id: a.id, name: a.name, active: !!a.active,
    districts: (JSON.parse(a.zips) as string[]).filter(z => DISTRICTS[z]).map(z => ({ zip: z, name: DISTRICTS[z].name })),
  }));
}

export function registerServiceAreaRoutes(app: FastifyInstance) {
  app.get('/api/service-areas', async () => serviceAreas().filter(a => a.active));
  app.get('/api/staff/service-areas', async req => { requireStaff(req, 'orders.read'); return serviceAreas(); });
  app.post('/api/staff/service-areas/:aid/active', async req => {
    const s = requireStaff(req, 'system.manage');
    const aid = (req.params as any).aid as string, active = !!(req.body as any)?.active;
    const a = one('SELECT * FROM service_areas WHERE id = ?', aid) ?? fail(404, 'not_found', 'Gebiet nicht gefunden.');
    run('UPDATE service_areas SET active = ? WHERE id = ?', active ? 1 : 0, aid);
    audit(s, active ? 'Servicegebiet aktiviert' : 'Servicegebiet pausiert', aid, a!.name);
    return serviceAreas();
  });
}
