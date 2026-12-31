/* Passt es wirklich ins Auto? (Freigabe Eigentümer 31.12.2026, docs/KI_GESAMTVERMITTLUNG.md Schritt 1)
 *
 *  - Maße des Gegenstands sind freiwillig (Länge, Breite, Höhe in cm), gespeichert in order_dims. Keine Zeile = unbekannt.
 *  - Abgeglichen wird nur mit Fahrzeugen aus dem Katalog (vehicles.ts, Ladefläche L × B × H). „Anderes Fahrzeug“ und alte Konten
 *    werden nicht ausgeschlossen: Über sie wissen wir nichts, also behaupten wir nichts.
 *  - Großzügig gerechnet: Der Gegenstand darf gedreht werden, die längste Seite darf schräg liegen (Diagonale aus Länge und Höhe).
 *    Lieber einmal zu oft gefragt als einen Kurier ausgeschlossen, der es schafft. Was nicht passt, passt aber auch schräg nicht.
 *  - order_reach merkt sich, welche Kuriere zu einer Anfrage schon eine Meldung bekommen haben (nur Zahl für den Kunden, keine Namen).
 */
import { one, run, all, now, type Row } from './db.ts';
import { fail } from './domain.ts';
import { vehicleById } from './vehicles.ts';

export type Dims = { length: number; width: number; height: number };
const MAX_CM = 600;

/** Maße aus der Anfrage: `dims: {length, width, height}` in cm, alles optional. null = keine Angabe */
export function dimsFrom(b: Record<string, any>): Dims | null {
  const d = b.dims;
  if (d == null || typeof d !== 'object') return null;
  const read = (k: 'length' | 'width' | 'height', label: string) => {
    const v = d[k];
    if (v == null || v === '') return 0;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 1 || n > MAX_CM) fail(400, 'dims', `${label}: bitte in Zentimetern zwischen 1 und ${MAX_CM} angeben.`);
    return Math.round(n);
  };
  const out = { length: read('length', 'Länge'), width: read('width', 'Breite'), height: read('height', 'Höhe') };
  return out.length || out.width || out.height ? out : null;
}
export function saveDims(orderId: string, d: Dims | null) {
  run('DELETE FROM order_dims WHERE order_id = ?', orderId);
  if (d) run('INSERT INTO order_dims (order_id, length, width, height, created_at) VALUES (?,?,?,?,?)', orderId, d.length, d.width, d.height, now());
}
/** Maße eines Auftrags; ein Auftrag aus dem Speicher (ohne id) darf sie in `dims` mitbringen */
export function dimsOf(o: Record<string, any>): Dims | null {
  if (o.dims !== undefined) return o.dims;
  if (!o.id) return null;
  const r = one('SELECT length, width, height FROM order_dims WHERE order_id = ?', o.id);
  return r ? { length: r.length, width: r.width, height: r.height } : null;
}
export const dimsOut = (o: Record<string, any>) => dimsOf(o);
export const dimsText = (d: Dims) => [d.length, d.width, d.height].map(v => v || '?').join(' × ') + ' cm';

/** Passt der Gegenstand auf diese Ladefläche [Länge, Breite, Höhe]? Fehlende Maße zählen als 0 */
export function fitsCargo(d: Dims, cargo: readonly [number, number, number]): boolean {
  const [a, b, c] = [d.length, d.width, d.height].sort((x, y) => y - x);
  const [A, B, C] = [...cargo].sort((x, y) => y - x);
  return b <= B && c <= C && a <= Math.hypot(A, C);
}
/** Auto des Kuriers und Maße des Auftrags: false nur, wenn wir sicher wissen, dass es nicht passt */
export function carHolds(driver: Record<string, any>, o: Record<string, any>): boolean {
  const v = vehicleById(driver.vehicle_model), d = dimsOf(o);
  return !v || !d || fitsCargo(d, v.cargo);
}

/** Meldung an einen Kurier merken (area.ts notifyNearby) */
export function rememberReach(orderId: string, driverId: string) {
  run('INSERT OR IGNORE INTO order_reach (order_id, driver_id, at) VALUES (?,?,?)', orderId, driverId, now());
}
/** Wie vielen Kurieren haben wir diese Anfrage schon gemeldet? */
export const reachOf = (orderId: string): number => one('SELECT COUNT(*) n FROM order_reach WHERE order_id = ?', orderId)!.n as number;
export const reachedDrivers = (orderId: string): string[] => all('SELECT driver_id FROM order_reach WHERE order_id = ?', orderId).map((r: Row) => r.driver_id as string);
