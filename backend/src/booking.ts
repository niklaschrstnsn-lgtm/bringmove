/* Buchungssperre bis zum echten Start (Eigentümer 24.12.2026): Solange BOOKINGS nicht „open“ ist, können im Live-Betrieb nur
 * freigegebene Konten Transporte anfragen, Angebote abgeben und buchen – und nur untereinander. Alle anderen melden sich an und sehen sich um.
 * Schon gebuchte Lieferungen laufen normal zu Ende; zurückziehen, stornieren und schreiben geht immer. */
import { one } from './db.ts';
import { config } from './config.ts';
import { fail } from './domain.ts';

/** Darf dieses Konto anfragen, anbieten und buchen? Freigegebene Konten brauchen eine bestätigte E-Mail-Adresse */
export function bookingFor(uid: string): boolean {
  if (config.bookings) return true;
  const u = config.bookingEmails.length ? one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid) : null;
  return !!u?.email_verified && config.bookingEmails.includes(String(u.email).toLowerCase());
}
/** other = die andere Seite (Kurier bzw. Kunde): Ein freigegebenes Konto soll auch niemanden sonst zu einer Lieferung bringen */
export function assertBooking(uid: string, other?: string | null) {
  if (!bookingFor(uid)) fail(403, 'booking_closed', 'Buchen geht noch nicht. Du kannst dich schon umsehen, zum Start schalten wir es frei.');
  if (other && !bookingFor(other)) fail(409, 'booking_closed_other', 'Das geht noch nicht: Das andere Konto ist für Buchungen noch nicht freigeschaltet.');
}
