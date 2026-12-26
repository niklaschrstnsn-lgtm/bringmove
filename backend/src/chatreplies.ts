/* Fertige Nachrichten zum Antippen.
 *  - Fragen zu Festpreis-Angeboten (listing:), also vor der Buchung: nur diese Nachrichten (Eigentümer 23.12.2026).
 *  - Auftrags-Chat (order:), also nach der Buchung: Knöpfe und freier Text (Eigentümer 25.12.2026). Freier Text läuft durch den
 *    Filter (contact.ts) und die Sperre nach drei Versuchen (watch.ts); die Knöpfe gehen auch dann noch.
 * Marktplatz (item:) und Support (support:) haben freien Text ohne feste Knöpfe vom Server.
 * Die App holt die Knöpfe hier ab (GET /api/threads/:thread/replies). OLD: Schnellantworten älterer App-Versionen, gelten weiter. */
import { fail } from './domain.ts';

type Role = 'customer' | 'driver';
const ORDER: Record<Role, string[]> = {
  driver: ['Bin in 10 Minuten da.', 'Stehe vor der Tür.', 'Ich verspäte mich etwas.', 'Niemand öffnet.', 'Kann ich früher kommen?', 'Danke!'],
  customer: ['Bin zu Hause.', 'Bitte klingeln.', 'Komme gleich runter.', 'Ja, das passt.', 'Nein, das passt leider nicht.', 'Danke!'],
};
const LISTING: Record<Role, string[]> = {
  customer: ['Ist morgen noch frei?', 'Ist am Wochenende noch frei?', 'Passt ein Sofa?', 'Passt ein Schrank?', 'Passt eine Waschmaschine?', 'Passt ein Fahrrad?', 'Passen mehrere Kartons?', 'Hilfst du beim Tragen?', 'Danke!'],
  driver: ['Ja, das passt.', 'Nein, leider nicht.', 'Buch mich gern direkt.', 'Danke!'],
};
const OLD: Record<'order' | 'listing', string[]> = {
  order: ['Bin in 10 Min. da.', 'Bin am Lieferort.', 'Die neue Zeit passt mir leider nicht. Bitte komm im vereinbarten Zeitfenster.'],
  listing: ['Passt mein Gegenstand?', 'Welcher Tag passt dir?'],
};
const kindOf = (thread: string) => (thread.startsWith('order:') ? 'order' as const : thread.startsWith('listing:') ? 'listing' as const : null);

/** Freier Text zusätzlich zu den Knöpfen? */
export const freeText = (thread: string) => kindOf(thread) === 'order';
/** Knöpfe für diese Unterhaltung; null = keine festen Nachrichten, nur freier Text */
export function repliesFor(thread: string, role: Role): string[] | null {
  const k = kindOf(thread);
  return k === 'order' ? ORDER[role] : k === 'listing' ? LISTING[role] : null;
}
/** Eine der fertigen Nachrichten (auch die älterer App-Versionen)? */
export function isReply(thread: string, role: Role, body: string) {
  const list = repliesFor(thread, role);
  return !!list && (list.includes(body) || OLD[kindOf(thread)!].includes(body));
}
export function assertReply(thread: string, role: Role, body: string) {
  if (!repliesFor(thread, role) || isReply(thread, role, body)) return;
  fail(400, 'buttons_only', 'Hier schickst du fertige Fragen und Antworten über die Knöpfe. Einzelheiten gibst du beim Buchen an.');
}
