/* Gelöschte Chats wirklich aus der Datenbank nehmen (Wunsch Eigentümer 25.12.2026).
 * Löschen im Postfach blendet den Chat nur für dieses Konto aus (thread_hides, app.ts). Endgültig gelöscht wird, was ALLE Beteiligten
 * gelöscht haben: alles bis zum frühesten dieser Zeitpunkte. Behält jemand den Chat, bleibt er für diese Person. Ein gelöschtes Konto zählt wie „gelöscht“.
 * Zurückgehalten (held) wird als Nachweis: laufende Aufträge und Käufe, danach noch KEEP_PROOF_DAYS, offene Meldungen, Fälle und Rückforderungen.
 * Läuft sofort beim Löschen und täglich als Aufgabe chats.purge, damit Zurückgehaltenes nach der Frist verschwindet. */
import { all, one, run, tx, now, type Row } from './db.ts';
import { dropPhoto } from './groups.ts';
import { chatState } from './supportbot.ts';

const DAY = 86400_000;
export const KEEP_PROOF_DAYS = 180;

/** Auftrag läuft noch, ist noch nicht lange genug vorbei oder es gibt einen offenen Fall bzw. eine offene Rückforderung */
function orderHeld(o: Row, t: number): boolean {
  if (o.status !== 'delivered' && o.status !== 'cancelled') return true;
  if (Math.max(o.delivered_at ?? 0, o.cancelled_at ?? 0, o.created_at) > t - KEEP_PROOF_DAYS * DAY) return true;
  return !!one('SELECT 1 FROM cases WHERE order_id = ? AND step < 4', o.id) || !!one(`SELECT 1 FROM driver_claims WHERE order_id = ? AND status IN ('review','disputed','confirmed')`, o.id);
}
function purchaseHeld(p: Row, t: number): boolean {
  if (['requested', 'accepted', 'paid', 'disputed'].includes(p.status)) return true;
  return !!p.accepted_at && Math.max(p.completed_at ?? 0, p.cancelled_at ?? 0, p.accepted_at) > t - KEEP_PROOF_DAYS * DAY; // nie angenommene Anfragen sind kein Kauf
}

/** Beteiligte und ob der Chat noch als Nachweis gebraucht wird; null = unbekannte Art, nie anfassen */
function info(thread: string, t: number): { people: string[]; held: boolean } | null {
  const [kind, a, b] = thread.split(':');
  if (kind === 'support') return { people: [a], held: chatState(a) !== 'bot' || !!one('SELECT 1 FROM cases WHERE user_id = ? AND step < 4', a) };
  if (kind === 'person') return { people: [a, b], held: false };
  if (kind === 'order') {
    const o = one('SELECT * FROM orders WHERE id = ?', a); if (!o) return null;
    return { people: [o.customer_id, o.driver_id, o.assigned_driver_id].filter(Boolean), held: orderHeld(o, t) };
  }
  if (kind === 'service') { // Helfer & Handwerker: Anfrage und Helfer
    const j = one('SELECT * FROM service_jobs WHERE id = ?', a); if (!j) return null;
    const mine = j.provider_id === b; // ohne Buchung kein Nachweis nötig
    return { people: [j.customer_id, b], held: j.status === 'open' || (mine && (j.status === 'booked' || Math.max(j.done_at ?? 0, j.ended_at ?? 0) > t - KEEP_PROOF_DAYS * DAY)) };
  }
  if (kind === 'listing') {
    const l = one('SELECT driver_id FROM listings WHERE id = ?', a); if (!l) return null;
    return { people: [l.driver_id, b], held: all('SELECT * FROM orders WHERE listing_id = ? AND customer_id = ?', a, b).some(o => orderHeld(o, t)) };
  }
  if (kind === 'item') {
    const i = one('SELECT seller_id FROM item_threads WHERE thread = ?', thread); if (!i) return null;
    return { people: [i.seller_id, b], held: all('SELECT * FROM purchases WHERE item_id = ? AND buyer_id = ?', a, b).some(p => purchaseHeld(p, t)) };
  }
  return null;
}
/** Bis wann dieses Konto den Chat gelöscht hat (0 = nie) */
function goneUntil(uid: string, thread: string): number {
  const u = one('SELECT deleted_at FROM users WHERE id = ?', uid);
  return !u || u.deleted_at ? Infinity : one('SELECT hidden_at FROM thread_hides WHERE user_id = ? AND thread = ?', uid, thread)?.hidden_at ?? 0;
}

/** Löscht, was alle Beteiligten gelöscht haben. Gibt die Zahl der gelöschten Nachrichten zurück. */
export function purgeThread(thread: string, t = now()): number {
  const c = info(thread, t); if (!c || c.held) return 0;
  const until = Math.min(t, ...c.people.map(uid => goneUntil(uid, thread))); if (!until) return 0;
  // Meldungen aus dem Chat tragen seinen Schlüssel im Text (app.ts, /report)
  if (one(`SELECT 1 FROM reports WHERE status = 'open' AND instr(details, ?) > 0`, `Chat: ${thread}`)) return 0;
  const photos = all('SELECT i.upload_id FROM message_images i JOIN messages m ON m.id = i.message_id WHERE m.thread = ? AND m.created_at <= ?', thread, until).map(r => r.upload_id as string);
  run('DELETE FROM message_images WHERE message_id IN (SELECT id FROM messages WHERE thread = ? AND created_at <= ?)', thread, until);
  const n = Number(run('DELETE FROM messages WHERE thread = ? AND created_at <= ?', thread, until).changes);
  photos.forEach(dropPhoto);
  return n;
}
/** Täglich: auch Chats, bei denen die Frist erst jetzt abgelaufen ist */
export function purgeChats(t = now()): number {
  let n = 0;
  for (const r of all('SELECT DISTINCT thread FROM messages')) n += tx(() => purgeThread(r.thread, t));
  return n;
}
