/* Auffälligkeiten (Eigentümer 23.12.2026): feste Regeln, keine KI. Der Server zählt und legt eine Meldung in die Konsole
 * (Marktplatz → „Gemeldete Nutzer“, ohne Melder). Konten sperrt nur ein Mensch.
 *  - Marktplatz- und Auftrags-Chat: Kontaktdaten oder Absprachen an BringMove vorbei. Nach dem 3. Versuch ist DIESER Chat für den Absender gesperrt.
 *    Schließt das Team die Meldung mit „Kein Verstoß“, ist der Chat wieder offen.
 *  - Stornos nach der Buchung: ab 3 in 30 Tagen (Kunde oder Kurier).
 *  - Gleicher Name und gleiches Geburtsdatum bei mehreren Kurierkonten, oder ein Kurierkonto war schon gesperrt: Hinweis bei der Prüfung.
 *  - Ausweis nur auf Nachfrage: Das Team kann ihn bei einer Auffälligkeit anfordern; bis dahin gehen keine neuen Buchungen. */
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, str } from './domain.ts';
import { notify } from './messaging.ts';
import { hashCode } from './auth.ts';

const DAY = 86400_000;
export const MAX_ATTEMPTS = 3, CANCEL_COUNT = 3, CANCEL_DAYS = 30, KEEP_DAYS = 90, SUSPENDED_DAYS = 365;
export const AUTO_REASONS = { contact: 'contact', cancels: 'rules' } as const;

/** Automatische Meldung (reporter_id leer). Höchstens eine offene je Person und Regel */
function autoReport(uid: string, reason: string, tag: string, details: string) {
  if (one(`SELECT 1 FROM reports WHERE reporter_id IS NULL AND target_type = 'user' AND target_id = ? AND status = 'open' AND details LIKE ?`, uid, `${tag}%`)) return;
  run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,'user',?,NULL,?,?,'open',?)`, id('rp'), uid, reason, `${tag}\n\n${details}`.slice(0, 5000), now());
}

/* ---------- Marktplatz- und Auftrags-Chat ---------- */
const LOCKED = 'Dieser Chat ist für dich gesperrt, weil mehrmals Kontaktdaten oder Absprachen außerhalb von BringMove erkannt wurden. Unser Team sieht sich das an. Stimmt das nicht, schreib uns im Support-Chat.';
export const chatLocked = (uid: string, thread: string) => !!one('SELECT 1 FROM chat_locks WHERE user_id = ? AND thread = ? AND lifted_at IS NULL', uid, thread);
export function assertChatOpen(uid: string, thread: string) { if (chatLocked(uid, thread)) fail(403, 'chat_locked', LOCKED); }
/** Blockierte Nachricht zählen. Wirft immer: Hinweis (1.), letzte Warnung (2.), Sperre (3.) */
export function blockedAttempt(uid: string, thread: string, found: string[], body: string): never {
  const since = one('SELECT lifted_at FROM chat_locks WHERE user_id = ? AND thread = ?', uid, thread)?.lifted_at ?? 0;
  run('INSERT INTO contact_attempts (id, user_id, thread, found, excerpt, created_at) VALUES (?,?,?,?,?,?)', id('ca'), uid, thread, found.join(', '), body.slice(0, 300), now());
  const list = all('SELECT found, excerpt FROM contact_attempts WHERE user_id = ? AND thread = ? AND created_at > ? ORDER BY created_at, rowid', uid, thread, since);
  if (list.length >= MAX_ATTEMPTS) {
    run('INSERT INTO chat_locks (user_id, thread, created_at, lifted_at) VALUES (?,?,?,NULL) ON CONFLICT(user_id, thread) DO UPDATE SET created_at = excluded.created_at, lifted_at = NULL', uid, thread, now());
    autoReport(uid, AUTO_REASONS.contact, `Automatisch erkannt: Umgehung im ${thread.startsWith('order:') ? 'Auftrags' : 'Marktplatz'}-Chat`, `Chat: ${thread}\n\nNicht zugestellte Nachrichten:\n${list.map(a => `${a.found}: ${a.excerpt}`).join('\n')}`);
    fail(403, 'chat_locked', LOCKED);
  }
  const what = `Nicht gesendet: ${found.join(', ')} erkannt.`;
  return fail(400, 'contact_blocked', `${what} ${config.directPay ? 'Bitte bleibt für Absprachen hier im Chat.' : 'Nur über BringMove sind Zahlung und Übergabe-Code abgesichert.'}${list.length === MAX_ATTEMPTS - 1 ? ' Beim nächsten Versuch wird dieser Chat für dich gesperrt.' : ''}`);
}
/** Meldungen zu einer Person mit „Kein Verstoß“ geschlossen → ihre Chats wieder öffnen */
export const liftLocks = (uid: string) => run('UPDATE chat_locks SET lifted_at = ? WHERE user_id = ? AND lifted_at IS NULL', now(), uid);

/* ---------- Stornos nach der Buchung ---------- */
export function noteCancellation(o: Row, uid: string, role: 'customer' | 'driver') {
  run('INSERT INTO booking_cancellations (id, order_id, user_id, by_role, other_id, created_at) VALUES (?,?,?,?,?,?)', id('bc'), o.id, uid, role, role === 'customer' ? o.driver_id : o.customer_id, now());
  const list = all('SELECT c.*, o.title FROM booking_cancellations c JOIN orders o ON o.id = c.order_id WHERE c.user_id = ? AND c.by_role = ? AND c.created_at > ? ORDER BY c.created_at', uid, role, now() - CANCEL_DAYS * DAY);
  if (list.length < CANCEL_COUNT) return;
  const same = Math.max(...list.map(c => list.filter(x => x.other_id === c.other_id).length));
  autoReport(uid, AUTO_REASONS.cancels, `Automatisch erkannt: ${role === 'customer' ? 'Kunde' : 'Kurier'} storniert häufig nach der Buchung`,
    `${list.length} Stornos in ${CANCEL_DAYS} Tagen${same > 1 ? `, davon ${same} mit derselben Person` : ''}:\n${list.map(c => `${c.order_id} · ${c.title}`).join('\n')}`);
}

/* ---------- Unklare Gegenstände ---------- */
/** Die Bezeichnung einer Anfrage ist unklar („Messer“) und der Kunde hat nichts bestätigt (z. B. ältere App): Das Team sieht es sich an */
export const unclearItem = (uid: string, orderId: string, names: string[]) =>
  autoReport(uid, AUTO_REASONS.cancels, `Automatisch erkannt: Gegenstand bitte ansehen (${orderId})`, `Bezeichnung: ${names.join(', ')}\nDie Anfrage ist veröffentlicht. Ist der Gegenstand nicht erlaubt, bitte die Anfrage stornieren.`);

/* ---------- Doppelte Kurierkonten ---------- */
const personKey = (u: Row) => hashCode(`person:${`${u.first_name} ${u.last_name}`.trim().toLowerCase().replace(/\s+/g, ' ')}:${u.birth_date}`);
const phoneKey = (phone: string) => hashCode('suspended:' + phone);
/** Hinweise für die Prüfung in der Konsole */
export function duplicateHints(uid: string): { text: string; userId: string | null }[] {
  const u = one('SELECT * FROM users WHERE id = ?', uid); if (!u) return [];
  const out: { text: string; userId: string | null }[] = [];
  if (u.birth_date) {
    for (const x of all(`SELECT u.id, u.blocked_at, u.first_name, u.last_name, d.verification FROM users u JOIN drivers d ON d.user_id = u.id
      WHERE u.id != ? AND u.deleted_at IS NULL AND u.birth_date = ? AND LOWER(TRIM(u.first_name)) = LOWER(TRIM(?)) AND LOWER(TRIM(u.last_name)) = LOWER(TRIM(?))`, uid, u.birth_date, u.first_name, u.last_name))
      out.push({ text: `Gleicher Name und Geburtsdatum wie ein anderes Kurierkonto${x.blocked_at || x.verification === 'suspended' ? ' (gesperrt)' : ''}`, userId: x.id });
  }
  const keys = [u.birth_date ? personKey(u) : '', u.phone && u.phone_verified ? phoneKey(u.phone) : ''].filter(Boolean);
  if (keys.some(k => one('SELECT 1 FROM suspended_keys WHERE key = ? AND created_at > ?', k, now() - SUSPENDED_DAYS * DAY))) out.push({ text: 'Ein gelöschtes Kurierkonto dieser Person war gesperrt', userId: null });
  return out;
}
/** Gesperrter Kurier löscht sein Konto: nur Schlüssel merken (kein Name, keine Nummer), damit die Prüfung es später erkennt */
export function rememberSuspended(uid: string) {
  const u = one(`SELECT u.* FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = ? AND d.verification = 'suspended'`, uid); if (!u) return;
  for (const k of [u.birth_date ? personKey(u) : '', u.phone && u.phone_verified ? phoneKey(u.phone) : ''].filter(Boolean)) run('INSERT OR REPLACE INTO suspended_keys (key, created_at) VALUES (?,?)', k, now());
}

/* ---------- Ausweis nur bei Auffälligkeit ---------- */
const openIdRequest = (uid: string) => one('SELECT * FROM identity_requests WHERE user_id = ? AND done_at IS NULL', uid);
export function requestIdentity(uid: string, b: Record<string, any>) {
  if (openIdRequest(uid)) fail(409, 'state', 'Der Ausweis ist schon angefordert.');
  const reason = str(b, 'reason', { min: 5, max: 300 });
  tx(() => {
    run('INSERT OR REPLACE INTO identity_requests (user_id, reason, created_at, done_at) VALUES (?,?,?,NULL)', uid, reason, now());
    run(`UPDATE users SET identity_status = 'none' WHERE id = ?`, uid);
  });
  notify(uid, { type: 'identity_request', title: 'Bitte bestätige deine Identität', body: `${reason} Neue Buchungen gehen danach weiter. Laufende Aufträge sind nicht betroffen.`, link: { screen: 'identity' }, important: true });
  return reason;
}
export const finishIdentity = (uid: string) => run('UPDATE identity_requests SET done_at = ? WHERE user_id = ? AND done_at IS NULL', now(), uid);
export function identityRequestOut(uid: string) { const r = openIdRequest(uid); return r ? { reason: r.reason as string, at: r.created_at as number } : null; }
export function assertIdentity(uid: string) { if (openIdRequest(uid)) fail(403, 'identity_required', 'Bitte bestätige zuerst deine Identität. Du findest das im Profil.'); }

export function cleanupWatch(t = now()) {
  const n = (sql: string, ...p: any[]) => Number(run(sql, ...p).changes);
  return { deleted: n('DELETE FROM contact_attempts WHERE created_at < ?', t - KEEP_DAYS * DAY) + n('DELETE FROM booking_cancellations WHERE created_at < ?', t - KEEP_DAYS * DAY) + n('DELETE FROM suspended_keys WHERE created_at < ?', t - SUSPENDED_DAYS * DAY) };
}
/** Datenauskunft: eigene Einträge */
export function watchBy(uid: string) {
  const iso = (t: number) => new Date(t).toISOString();
  return {
    nichtGesendeteNachrichten: all('SELECT thread, found, excerpt, created_at FROM contact_attempts WHERE user_id = ? ORDER BY created_at', uid).map(r => ({ unterhaltung: r.thread, erkannt: r.found, text: r.excerpt, am: iso(r.created_at) })),
    gesperrteChats: all('SELECT thread, created_at, lifted_at FROM chat_locks WHERE user_id = ?', uid).map(r => ({ unterhaltung: r.thread, seit: iso(r.created_at), wiederOffen: r.lifted_at ? iso(r.lifted_at) : null })),
    stornosNachBuchung: all('SELECT order_id, created_at FROM booking_cancellations WHERE user_id = ? ORDER BY created_at', uid).map(r => ({ auftrag: r.order_id, am: iso(r.created_at) })),
    ausweisAngefordert: (r => r ? { grund: r.reason as string, am: iso(r.created_at) } : null)(one('SELECT * FROM identity_requests WHERE user_id = ?', uid)),
  };
}
/** Kontolöschung */
export function forgetWatch(uid: string) { for (const x of ['contact_attempts', 'booking_cancellations', 'chat_locks', 'identity_requests']) run(`DELETE FROM ${x} WHERE user_id = ?`, uid); }
