/* Fahrzeug auswählen (Freigabe Eigentümer 22.12.2026): Der Kunde kann zu einer Anfrage eine Mindest-Fahrzeugstufe wählen.
 *
 *  - Ohne Wahl („Passend“, Standard) gilt wie bisher: alle Kuriere, deren Transportart und Fahrzeug passen.
 *  - „Mindestens Kombi oder Van“: nur Autos der Klassen Kombi, Van oder Transporter. Wählbar ab Größe M.
 *  - „Transporter“: nur Transporter. Wählbar ab Größe L oder bei mindestens 3 Teilen der Größe M/L.
 *  Kuriere ohne bekannte Fahrzeugklasse (alte Konten) sehen Anfragen mit Stufe nicht.
 *  Schwellen sind eine Annahme vom 22.12.2026 – der Eigentümer kann sie ändern (NEED_RULES).
 *
 * Gespeichert in der eigenen Tabelle order_vehicle_needs (Migration 2026-12-22-04): keine Zeile = „Passend“.
 * Festpreis-Direktbuchungen haben keine Stufe – dort steht das Fahrzeug des Kuriers schon fest.
 */
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';
import { vehicleInfo } from './vehicles.ts';

export const VEHICLE_NEEDS = ['kombi', 'transporter'] as const;
export type VehicleNeed = typeof VEHICLE_NEEDS[number];
export const NEED_LABEL: Record<VehicleNeed, string> = { kombi: 'Mindestens Kombi oder Van', transporter: 'Transporter' };
/** Mindest-Fahrzeugklasse je Stufe */
const MIN_RANK: Record<VehicleNeed, number> = { kombi: 1, transporter: 2 };
const TYPE_RANK: Record<string, number> = { Kleinwagen: 0, Kombi: 1, Van: 1, Transporter: 2 };
const SIZE_RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
/** Ab wann eine Stufe wählbar ist */
export const NEED_RULES = { kombiFromSize: 'M', transporterFromSize: 'L', transporterFromBigPieces: 3 } as const;

type Piece = { quantity: number; size: string };
/** Welche Stufen passen zu Größe (größtes Teil) und Liste? */
export function allowedNeeds(size: string, items?: Piece[] | null): VehicleNeed[] {
  const big = (items ?? []).filter(i => SIZE_RANK[i.size] >= SIZE_RANK.M).reduce((s, i) => s + i.quantity, 0);
  const out: VehicleNeed[] = [];
  if (SIZE_RANK[size] >= SIZE_RANK[NEED_RULES.kombiFromSize]) out.push('kombi');
  if (SIZE_RANK[size] >= SIZE_RANK[NEED_RULES.transporterFromSize] || big >= NEED_RULES.transporterFromBigPieces) out.push('transporter');
  return out;
}

/** Stufe aus einer Anfrage lesen und prüfen; null = „Passend“ */
export function needFrom(b: Record<string, any>, size: string, items: Piece[] | null, direct: boolean): VehicleNeed | null {
  const raw = b.vehicleNeed;
  if (raw === undefined || raw === null || raw === '' || raw === 'any') return null;
  if (!(VEHICLE_NEEDS as readonly string[]).includes(raw)) fail(400, 'validation', 'Unbekannte Fahrzeugwahl.');
  if (direct) fail(400, 'vehicle_need_direct', 'Bei Festpreis-Angeboten steht das Fahrzeug des Kuriers schon fest.');
  if (!allowedNeeds(size, items).includes(raw)) fail(400, 'vehicle_need', raw === 'transporter'
    ? 'Einen Transporter kannst du ab Größe „Groß“ oder ab 3 mittleren oder großen Teilen wählen.'
    : 'Ein größeres Fahrzeug kannst du ab Größe „Mittel“ wählen.');
  return raw as VehicleNeed;
}
/** Für den Richtwert (ohne Fehler): gültige Stufe oder null */
export const looseNeed = (raw: unknown): VehicleNeed | null => ((VEHICLE_NEEDS as readonly unknown[]).includes(raw) ? raw as VehicleNeed : null);

export function saveNeed(orderId: string, need: VehicleNeed) {
  run('INSERT INTO order_vehicle_needs (order_id, need, created_at) VALUES (?,?,?)', orderId, need, now());
}
export function needOf(orderId: string | null | undefined): VehicleNeed | null {
  return orderId ? (one('SELECT need FROM order_vehicle_needs WHERE order_id = ?', orderId)?.need as VehicleNeed | undefined) ?? null : null;
}
/** Stufe eines Auftrags: aus der Anfrage (o.vehicle_need) oder gespeichert */
export const needOfOrder = (o: Record<string, any>): VehicleNeed | null => (o.vehicle_need !== undefined ? o.vehicle_need : needOf(o.id));

/** Erfüllt das Auto des Kuriers die Stufe? Ohne bekannte Fahrzeugklasse nein */
export function vehicleMeets(d: Record<string, any>, need: VehicleNeed | null): boolean {
  if (!need) return true;
  const type = vehicleInfo(d).type;
  return type != null && (TYPE_RANK[type] ?? -1) >= MIN_RANK[need];
}

/** Für Auftragsansichten, Konsole und Datenauskunft */
export function needOut(o: Record<string, any>) {
  const need = needOfOrder(o);
  return need ? { level: need, label: NEED_LABEL[need] } : null;
}
