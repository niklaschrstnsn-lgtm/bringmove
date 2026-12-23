/* Anfrage verfeinern (Masterplan Paket 5, Freigabe Eigentümer 23.12.2026): freiwillige Zusatzangaben zu einer Anfrage.
 *
 *  - Art des Möbelstücks (nur Kategorie „Möbel“), Haken zerbrechlich / empfindlich / gut verpackt
 *  - Übergabeort je Seite: Abholung aus Wohnung, vor dem Gebäude, aus Geschäft oder Lager; Lieferung bis zur Haustür,
 *    in die Wohnung oder an einen anderen Übergabeort (mit kurzer Beschreibung)
 *  - Zugangshinweise je Seite und ein Ansprechpartner am Lieferort (Name, Telefon optional)
 *
 * Wer was sieht: Art, Haken und Übergabeort sehen Kuriere schon vor der Buchung (wichtig für ihr Angebot).
 * Zugangshinweis Abholung erst nach bestätigter Zahlung (wie die Abholadresse); Zugangshinweis Lieferung, Übergabeort-
 * Beschreibung und Ansprechpartner erst nach der Abholung (wie die Lieferadresse). Der Preis-Richtwert ändert sich nicht.
 *
 * Gespeichert in der eigenen Tabelle order_details (Migration 2026-12-23-01): keine Zeile = keine Zusatzangaben.
 */
import { one, run, now, type Row } from './db.ts';
import { fail, normPhone } from './domain.ts';

export const FURNITURE = ['Sofa', 'Schrank', 'Bett', 'Tisch', 'Stuhl', 'Kommode', 'Regal', 'Küche', 'Sonstige Möbel'];
export const PICKUP_PLACES: Record<string, string> = { flat: 'Aus der Wohnung', curb: 'Vor dem Gebäude', shop: 'Aus einem Geschäft', storage: 'Aus einem Lager' };
export const DROP_PLACES: Record<string, string> = { door: 'Bis zur Haustür', flat: 'In die Wohnung', other: 'Anderer Übergabeort' };

const text = (v: unknown, max: number, what: string) => {
  const s = v == null ? '' : String(v).trim().replace(/\s+/g, ' ');
  if (s.length > max) fail(400, 'details', `${what}: bitte höchstens ${max} Zeichen.`);
  return s;
};

/** Zusatzangaben aus der Anfrage lesen und prüfen; null = keine */
export function detailsFrom(b: Record<string, any>, category: string) {
  const d = b.details;
  if (d == null || typeof d !== 'object') return null;
  const furniture = d.furnitureType ? String(d.furnitureType) : '';
  if (furniture && (category !== 'Möbel' || !FURNITURE.includes(furniture))) fail(400, 'details', 'Unbekannte Art des Möbelstücks.');
  const pickupPlace = d.pickupPlace ? String(d.pickupPlace) : '';
  if (pickupPlace && !PICKUP_PLACES[pickupPlace]) fail(400, 'details', 'Unbekannter Abholort.');
  const dropPlace = d.dropPlace ? String(d.dropPlace) : '';
  if (dropPlace && !DROP_PLACES[dropPlace]) fail(400, 'details', 'Unbekannter Übergabeort.');
  const dropPlaceNote = text(d.dropPlaceNote, 120, 'Übergabeort');
  if (dropPlace === 'other' && dropPlaceNote.length < 3) fail(400, 'drop_place_note', 'Bitte beschreibe kurz den Übergabeort.');
  const contactName = text(d.dropContactName, 80, 'Ansprechpartner');
  const rawPhone = text(d.dropContactPhone, 40, 'Telefon');
  let contactPhone = '';
  if (rawPhone) { try { contactPhone = normPhone(rawPhone); } catch { contactPhone = ''; } }
  if (rawPhone && contactPhone.replace(/\D/g, '').length < 9) fail(400, 'drop_contact_phone', 'Bitte gib eine gültige Telefonnummer für den Ansprechpartner an.');
  const out = {
    furniture_type: furniture || null, fragile: d.fragile === true ? 1 : 0, sensitive: d.sensitive === true ? 1 : 0, packed: d.packed === true ? 1 : 0,
    pickup_place: pickupPlace || null, drop_place: dropPlace || null, drop_place_note: dropPlace === 'other' ? dropPlaceNote : null,
    pickup_access: text(d.pickupAccess, 200, 'Zugangshinweis Abholung') || null, drop_access: text(d.dropAccess, 200, 'Zugangshinweis Lieferung') || null,
    drop_contact_name: contactName || null, drop_contact_phone: contactPhone || null,
  };
  return Object.values(out).some(v => v) ? out : null;
}
export function saveDetails(orderId: string, d: NonNullable<ReturnType<typeof detailsFrom>>) {
  run(`INSERT INTO order_details (order_id, furniture_type, fragile, sensitive, packed, pickup_place, drop_place, drop_place_note, pickup_access, drop_access, drop_contact_name, drop_contact_phone, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, orderId, d.furniture_type, d.fragile, d.sensitive, d.packed, d.pickup_place, d.drop_place, d.drop_place_note, d.pickup_access, d.drop_access, d.drop_contact_name, d.drop_contact_phone, now());
}
export const detailsOf = (orderId: string): Row | undefined => one('SELECT * FROM order_details WHERE order_id = ?', orderId);

/** Sicht je nach Rolle: full = Auftraggeber/Team; pickup = Kurier nach Zahlung; drop = Kurier nach Abholung */
export function detailsOut(orderId: string, see: { full?: boolean; pickup?: boolean; drop?: boolean } = {}) {
  const d = detailsOf(orderId);
  if (!d) return null;
  const pickup = see.full || see.pickup, drop = see.full || see.drop;
  return {
    furnitureType: d.furniture_type ?? null, fragile: !!d.fragile, sensitive: !!d.sensitive, packed: !!d.packed,
    pickupPlace: d.pickup_place ? { key: d.pickup_place, label: PICKUP_PLACES[d.pickup_place] } : null,
    dropPlace: d.drop_place ? { key: d.drop_place, label: DROP_PLACES[d.drop_place], note: drop ? d.drop_place_note ?? null : null } : null,
    pickupAccess: pickup ? d.pickup_access ?? null : null,
    dropAccess: drop ? d.drop_access ?? null : null,
    dropContact: drop && d.drop_contact_name ? { name: d.drop_contact_name, phone: d.drop_contact_phone ?? null } : null,
  };
}
/** Kurzform für Kurier-Karten, z. B. „Sofa · zerbrechlich · in die Wohnung“ */
export function detailsTags(orderId: string): string[] {
  const d = detailsOf(orderId);
  if (!d) return [];
  return [d.furniture_type, d.fragile ? 'zerbrechlich' : null, d.sensitive ? 'empfindlich' : null, d.packed ? 'gut verpackt' : null,
    d.drop_place === 'flat' ? 'in die Wohnung' : null].filter(Boolean) as string[];
}
