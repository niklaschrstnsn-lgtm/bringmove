/* Gründe beim Stornieren (Freigabe Eigentümer 23.12.2026).
 *
 *  - Kunde: freiwillig. Den Grund sieht nur das Team in der Konsole, nie der Kurier.
 *  - Kurier: Grund wählt er in der App; der Kunde sieht ihn im Verlauf. Gesundheitsangaben werden nicht erfasst:
 *    „Krankheit / Notfall“ aus älteren App-Ständen wird zu „Persönlicher Grund“, unbekannter Text zu „Sonstiges“.
 *  - Ein Grund hat keine Folgen: keine Gebühr, keine Sperre, keine Rangfolge.
 *
 * Eigene Tabelle order_cancellations (Migration 2026-12-23-02); keine Zeile = kein Grund angegeben. Ein Auftrag kann mehrere
 * Zeilen haben (Kurier storniert, Anfrage wieder offen, später zieht der Kunde zurück). Mit dem Konto werden sie gelöscht.
 */
import { all, one, run, now } from './db.ts';

export type CancelRole = 'customer' | 'driver';
export const CANCEL_REASONS: Record<CancelRole, Record<string, string>> = {
  customer: {
    solved: 'Anders gelöst', date: 'Termin passt nicht mehr', price: 'Preise zu hoch', no_offer: 'Keine passenden Angebote', wrong: 'Angaben waren falsch',
    seller: 'Verkäufer hat abgesagt', no_contact: 'Kurier meldet sich nicht', other: 'Sonstiges',
  },
  driver: { vehicle: 'Fahrzeug defekt', personal: 'Persönlicher Grund', item: 'Gegenstand passt nicht', date: 'Termin nicht zu schaffen', other: 'Sonstiges' },
};
const given = (v: unknown) => (v == null ? '' : String(v).trim());

/** Grund des Kunden: leer oder unbekannt = keine Angabe. Ein Storno scheitert nie am Grund. */
export function customerReason(v: unknown): string | null {
  const s = given(v);
  return Object.hasOwn(CANCEL_REASONS.customer, s) ? s : null;
}
/** Grund des Kuriers: Schlüssel oder (ältere App) der angezeigte Text */
export function driverReason(v: unknown): string | null {
  const s = given(v);
  if (!s) return null;
  if (Object.hasOwn(CANCEL_REASONS.driver, s)) return s;
  if (/krank|notfall/i.test(s)) return 'personal';
  return Object.entries(CANCEL_REASONS.driver).find(([, label]) => label === s)?.[0] ?? 'other';
}
export function saveCancelReason(orderId: string, userId: string, role: CancelRole, reason: string | null, booked: boolean) {
  if (reason) run('INSERT INTO order_cancellations (order_id, user_id, by_role, reason, booked, created_at) VALUES (?,?,?,?,?,?)', orderId, userId, role, reason, booked ? 1 : 0, now());
}
const label = (role: string, reason: string) => CANCEL_REASONS[role as CancelRole]?.[reason] ?? 'Sonstiges';

/** Konsole: alle Gründe zu einem Auftrag, älteste zuerst */
export const cancelReasonsOf = (orderId: string) => all('SELECT by_role, reason, created_at FROM order_cancellations WHERE order_id = ? ORDER BY id', orderId)
  .map(r => ({ by: r.by_role as CancelRole, label: label(r.by_role, r.reason), at: r.created_at as number }));
/** Konsole, Statistik: wie oft welcher Grund; „Ohne Angabe“ = vom Kunden storniert ohne Grund */
export function cancelReasonStats(since: number) {
  const rows = all('SELECT by_role, reason, COUNT(*) n FROM order_cancellations WHERE created_at >= ? GROUP BY by_role, reason ORDER BY n DESC, reason', since);
  const of = (role: CancelRole) => rows.filter(r => r.by_role === role).map(r => ({ label: label(role, r.reason), count: r.n as number }));
  const none = one(`SELECT COUNT(*) n FROM orders o WHERE o.status = 'cancelled' AND o.cancelled_by = 'customer' AND o.cancelled_at >= ?
    AND NOT EXISTS (SELECT 1 FROM order_cancellations c WHERE c.order_id = o.id AND c.by_role = 'customer')`, since)!.n as number;
  return { customer: of('customer'), driver: of('driver'), customerNone: none };
}
/** Datenauskunft: eigene Angaben */
export const cancelReasonsBy = (uid: string) => all('SELECT order_id, by_role, reason, created_at FROM order_cancellations WHERE user_id = ? ORDER BY id', uid)
  .map(r => ({ auftrag: r.order_id as string, grund: label(r.by_role, r.reason), am: new Date(r.created_at).toISOString() }));
export const forgetCancelReasons = (uid: string) => run('DELETE FROM order_cancellations WHERE user_id = ?', uid);
