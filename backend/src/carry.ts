/* Trage-Angabe im Angebot (Freigabe Eigentümer 23.12.2026): Der Kurier sagt vor der Buchung, ob und wie weit er trägt.
 *
 *  - Gefragt wird nur, wenn Tragen gewünscht ist: Helfer, Stockwerk oder „aus der/in die Wohnung“.
 *  - Tragen steckt im einen Lieferpreis des Kuriers. Es gibt keinen Zuschlag und keine Nachforderung an der Tür.
 *  - Die Angabe aus dem gebuchten Angebot gilt als vereinbart und steht bei Kunde, Kurier und Team am Auftrag.
 *
 * Eigene Tabelle offer_carry (Migration 2026-12-23-03); keine Zeile = keine Angabe (ältere Angebote und App-Stände, Festpreis-Buchung).
 */
import { one, run, now, type Row } from './db.ts';
import { fail } from './domain.ts';
import { detailsOf } from './details.ts';

export const CARRY_PLACES: Record<string, string> = { flat: 'Trägt bis in die Wohnung', door: 'Trägt bis zur Haustür', none: 'Trägt nicht' };

/** Wünscht der Kunde Hilfe beim Tragen? */
export function carryWanted(o: Row): boolean {
  if (o.helpers || o.pickup_floor || o.drop_floor) return true;
  const d = detailsOf(o.id);
  return d?.pickup_place === 'flat' || d?.drop_place === 'flat';
}
/** Angabe aus dem Angebot lesen; null = keine (nicht gefragt oder älterer App-Stand) */
export function carryPledgeFrom(b: Record<string, any>, o: Row, helpers: number): string | null {
  if (b.carryTo == null || b.carryTo === '' || !carryWanted(o)) return null;
  const v = String(b.carryTo);
  if (!Object.hasOwn(CARRY_PLACES, v)) fail(400, 'carry', 'Bitte wähle, ob und wie weit du trägst.');
  if (v === 'none' && helpers) fail(400, 'carry', 'Du trägst nicht, bringst aber Helfer mit. Bitte prüfe deine Angaben.');
  return v;
}
export function saveCarryPledge(offerId: string, place: string | null) {
  run('DELETE FROM offer_carry WHERE offer_id = ?', offerId);
  if (place) run('INSERT INTO offer_carry (offer_id, place, created_at) VALUES (?,?,?)', offerId, place, now());
}
const out = (r?: Row) => r ? { key: r.place as string, label: CARRY_PLACES[r.place] } : null;
export const carryPledgeOf = (offerId: string) => out(one('SELECT place FROM offer_carry WHERE offer_id = ?', offerId));
/** Vereinbart: Angabe aus dem gebuchten Angebot */
export const carryAgreed = (o: Row) => o.driver_id
  ? out(one(`SELECT c.place FROM offers f JOIN offer_carry c ON c.offer_id = f.id WHERE f.order_id = ? AND f.driver_id = ? AND f.status = 'accepted'`, o.id, o.driver_id)) : null;
