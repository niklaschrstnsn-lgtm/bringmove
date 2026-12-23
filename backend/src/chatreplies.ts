/* Fertige Nachrichten statt freiem Text (Eigentümer 23.12.2026): im Auftrags-Chat (order:) und bei Fragen zu Festpreis-Angeboten (listing:).
 * Alles, was der Kurier braucht, steht schon im Auftrag. So lassen sich keine Kontaktdaten austauschen und nichts an der App vorbei absprechen.
 * Marktplatz (item:) und Support (support:) behalten freien Text. Alte Nachrichten bleiben lesbar.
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

/** Knöpfe für diese Unterhaltung; null = freier Text erlaubt */
export function repliesFor(thread: string, role: Role): string[] | null {
  const k = kindOf(thread);
  return k === 'order' ? ORDER[role] : k === 'listing' ? LISTING[role] : null;
}
export function assertReply(thread: string, role: Role, body: string) {
  const list = repliesFor(thread, role);
  if (!list || list.includes(body) || OLD[kindOf(thread)!].includes(body)) return;
  fail(400, 'buttons_only', kindOf(thread) === 'order'
    ? 'Hier schickst du fertige Nachrichten über die Knöpfe. Alles Wichtige steht im Auftrag. Bei Problemen hilft dir der Support.'
    : 'Hier schickst du fertige Fragen und Antworten über die Knöpfe. Einzelheiten gibst du beim Buchen an.');
}
