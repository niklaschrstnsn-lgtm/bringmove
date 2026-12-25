/* Private Nachrichten zwischen Leuten aus den Gruppen, Blockieren, eigene Zahlen im Profil (Vorlage des Eigentümers, docs/GRUPPEN.md).
 *  - Schreiben kann man nur, wem man über eine gemeinsame Gruppe oder einen sichtbaren Beitrag begegnet. Keine Suche nach Personen.
 *  - Solange das Gegenüber noch nicht geantwortet hat, bleiben Adressen, Nummern, Links und Fotos draußen. Danach sind Adresse, Nummer und
 *    E-Mail erlaubt (sonst ließe sich nichts abholen), Bankdaten und Links nie.
 *  - Blockieren wirkt in beide Richtungen: keine Nachrichten, keine Beiträge und Antworten. Die andere Person erfährt es nicht.
 *  - Unterhaltungen ohne neue Nachricht verschwinden nach KEEP_CHAT_DAYS Tagen, mit dem Konto sofort.
 * Die Nachrichten selbst liegen wie alle Chats in messages (Schlüssel person:<Konto>:<Konto>), die Wege dazu in app.ts. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, tx, now, type Row } from './db.ts';
import { fail, shortName } from './domain.ts';
import { requireAuth } from './auth.ts';
import { throttle } from './ratelimit.ts';
import { contactFindings, messageFindings } from './contact.ts';
import { chatPerson } from './profile.ts';
import { uploadUrl } from './orders.ts';
import { assertPrivateAccount, isShopAccount } from './shopaccount.ts';
import { assertAdult, dropPhoto, shareGroup, visiblePost } from './groups.ts';

const DAY = 86400_000, ONLINE_MS = 3 * 60_000;
export const KEEP_CHAT_DAYS = 180;
const THREAD = /^person:([^:]+):([^:]+)$/;
const threadOf = (a: string, b: string) => `person:${[a, b].sort().join(':')}`;
const nameOf = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : '–'; };
const alive = (uid: string) => !!one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL AND blocked_at IS NULL', uid);

/* ---------- Blockieren ---------- */
const hasBlocked = (by: string, uid: string) => !!one('SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?', by, uid);
/** Alle, mit denen es in einer der beiden Richtungen eine Blockierung gibt */
export const blockedWith = (uid: string) => new Set(all('SELECT blocked_id id FROM user_blocks WHERE blocker_id = ? UNION SELECT blocker_id id FROM user_blocks WHERE blocked_id = ?', uid, uid).map(r => r.id as string));

/* ---------- Unterhaltungen (app.ts) ---------- */
export function personThreadAccess(uid: string, thread: string): { other: string; row: Row } | null {
  if (!THREAD.test(thread)) return null;
  const row = one('SELECT * FROM person_threads WHERE thread = ?', thread);
  if (!row || (row.a_id !== uid && row.b_id !== uid)) fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
  return { other: (row!.a_id === uid ? row!.b_id : row!.a_id) as string, row: row! };
}
const canWrite = (uid: string, other: string) => config.groups && alive(other) && !blockedWith(uid).has(other);
/** Worum es geht: der Beitrag, über den man sich zuletzt geschrieben hat, solange es ihn gibt und man ihn sehen darf */
function about(row: Row, uid: string) {
  const p = row.post_id ? visiblePost(row.post_id, uid) : null; if (!p) return null;
  const title = one('SELECT title FROM community_post_info WHERE post_id = ?', p.id)?.title as string | undefined;
  return { postId: p.id as string, title: title || String(p.body).replace(/\s+/g, ' ').slice(0, 60) };
}
export const personThreadsOf = (uid: string) => all('SELECT * FROM person_threads WHERE a_id = ? OR b_id = ? ORDER BY last_at DESC LIMIT 200', uid, uid).map(r => {
  const other = (r.a_id === uid ? r.b_id : r.a_id) as string;
  return { thread: r.thread as string, orderId: null as any, title: nameOf(other), subtitle: about(r, uid)?.title ?? '', image: null, canWrite: canWrite(uid, other), other: { id: other, photo: null as string | null } };
});
/** Kopf des privaten Chats. online nur, wer gerade da ist und es in den Einstellungen nicht ausgeschaltet hat; nie, wann jemand zuletzt da war */
export function personHead(uid: string, thread: string) {
  const t = personThreadAccess(uid, thread); if (!t) return null;
  const u = one('SELECT settings FROM users WHERE id = ?', t.other), write = canWrite(uid, t.other), shows = u && JSON.parse(u.settings).online !== false;
  const seen = one('SELECT MAX(last_seen_at) at FROM sessions WHERE user_id = ? AND revoked = 0', t.other)?.at ?? 0;
  return { id: t.other, name: nameOf(t.other), ...chatPerson(t.other), online: !!(write && shows && seen > now() - ONLINE_MS), blocked: hasBlocked(uid, t.other), canWrite: write, about: about(t.row, uid) };
}
/** Bis wann das Gegenüber gelesen hat (Häkchen an eigenen Nachrichten) */
export const readUntil = (uid: string, thread: string): number => { const t = personThreadAccess(uid, thread); return t ? one('SELECT last_read_at FROM thread_reads WHERE user_id = ? AND thread = ?', t.other, thread)?.last_read_at ?? 0 : 0; };
export function assertPersonMessage(uid: string, thread: string, other: string, body: string, photo: boolean) {
  if (!canWrite(uid, other)) fail(403, 'no_contact', 'In diesem Chat kannst du nicht mehr schreiben.');
  const answered = !!one('SELECT 1 FROM messages WHERE thread = ? AND sender_id = ?', thread, other);
  const found = answered ? contactFindings(body).filter(f => f === 'IBAN' || f === 'Link') : messageFindings(body, false);
  if (photo && !answered) fail(400, 'photo_early', `Fotos kannst du schicken, sobald ${nameOf(other)} dir geantwortet hat.`);
  if (found.length) fail(400, 'contact_blocked', answered ? `Nicht gesendet: ${found.join(', ')} erkannt. Zu eurem Schutz gehen hier keine Bankdaten und Links.`
    : `Nicht gesendet: ${found.join(', ')} erkannt. Adresse und Telefonnummer kannst du schicken, sobald ${nameOf(other)} dir geantwortet hat.`);
}
export const touchPersonThread = (thread: string) => { run('UPDATE person_threads SET last_at = ? WHERE thread = ?', now(), thread); };
export const addPhoto = (mid: string, uploadId: string) => { run('INSERT INTO message_images (message_id, upload_id) VALUES (?,?)', mid, uploadId); };
export const photosIn = (thread: string) => new Map(all('SELECT i.message_id, u.file FROM message_images i JOIN messages m ON m.id = i.message_id JOIN uploads u ON u.id = i.upload_id WHERE m.thread = ?', thread).map(r => [r.message_id as string, uploadUrl(r.file)]));

export function registerPeopleRoutes(app: FastifyInstance) {
  const user = (req: FastifyRequest) => { const a = requireAuth(req); if (!config.groups) fail(404, 'not_found', 'Gruppen gibt es noch nicht.'); assertPrivateAccount(a.userId); return a.userId; };
  const target = (req: FastifyRequest, uid: string) => { const to = String((req.params as any).uid); if (to === uid) fail(400, 'validation', 'Das bist du selbst.'); return to; };
  /** Unterhaltung öffnen: { postId? } Beitrag, um den es geht, { adult? } Bestätigung „mindestens 18“, falls man noch in keiner Gruppe war */
  app.post('/api/people/:uid/chat', async req => {
    const uid = user(req), to = target(req, uid), b = (req.body ?? {}) as { postId?: unknown; adult?: unknown }, thread = threadOf(uid, to);
    const post = b.postId ? visiblePost(String(b.postId), uid) : null, known = one('SELECT 1 FROM person_threads WHERE thread = ?', thread);
    if (!alive(to) || isShopAccount(to) || blockedWith(uid).has(to) || !(known || shareGroup(uid, to) || post?.author_id === to)) fail(403, 'no_contact', 'Dieser Person kannst du nicht schreiben.');
    assertAdult(uid, b.adult);
    if (!known) throttle('personnew:' + uid, 20, DAY, 'Du hast heute schon vielen Leuten geschrieben. Morgen geht es weiter.');
    run(`INSERT INTO person_threads (thread, a_id, b_id, post_id, created_at, last_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(thread) DO UPDATE SET post_id = COALESCE(excluded.post_id, post_id)`, thread, ...[uid, to].sort(), post && [uid, to].includes(post.author_id) ? post.id : null, now(), now());
    return { thread };
  });
  // Blockieren geht auch bei ausgeschalteten Gruppen und bei Leuten, die man nicht mehr sieht
  app.get('/api/blocks', async req => all('SELECT blocked_id, created_at FROM user_blocks WHERE blocker_id = ? ORDER BY created_at DESC', requireAuth(req).userId).map(r => ({ id: r.blocked_id as string, name: nameOf(r.blocked_id), ...chatPerson(r.blocked_id), at: r.created_at as number })));
  app.post('/api/people/:uid/block', async req => {
    const uid = requireAuth(req).userId, to = target(req, uid), on = (req.body as any)?.on !== false;
    if (!one('SELECT 1 FROM users WHERE id = ?', to)) fail(404, 'not_found', 'Diese Person gibt es nicht mehr.');
    if (on) run('INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)', uid, to, now()); else run('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?', uid, to);
    return { blocked: on };
  });
  /** Zahlen im eigenen Profil, alle echt gezählt */
  app.get('/api/community/me', async req => {
    const uid = user(req), n = (sql: string) => one(sql, uid)!.n as number;
    return { posts: n('SELECT COUNT(*) n FROM community_posts WHERE author_id = ?'), groups: n(`SELECT COUNT(*) n FROM community_members m JOIN communities g ON g.id = m.group_id WHERE m.user_id = ? AND m.status = 'active' AND g.hidden_at IS NULL`),
      likes: n('SELECT COUNT(*) n FROM community_likes l JOIN community_posts p ON p.id = l.post_id WHERE p.author_id = ? AND l.user_id != p.author_id'), since: one('SELECT created_at FROM users WHERE id = ?', uid)!.created_at as number };
  });
}

/* ---------- Datenschutz ---------- */
function dropThread(thread: string) {
  const photos = all('SELECT i.upload_id FROM message_images i JOIN messages m ON m.id = i.message_id WHERE m.thread = ?', thread).map(r => r.upload_id as string);
  run('DELETE FROM message_images WHERE message_id IN (SELECT id FROM messages WHERE thread = ?)', thread);
  for (const t of ['messages', 'thread_reads', 'thread_hides', 'person_threads']) run(`DELETE FROM ${t} WHERE thread = ?`, thread);
  photos.forEach(dropPhoto);
}
export function cleanupPeople(t = now()) {
  const old = all('SELECT thread FROM person_threads WHERE last_at < ?', t - KEEP_CHAT_DAYS * DAY); tx(() => { for (const r of old) dropThread(r.thread); });
  return old.length;
}
export function forgetPeople(uid: string) {
  for (const r of all('SELECT thread FROM person_threads WHERE a_id = ? OR b_id = ?', uid, uid)) dropThread(r.thread);
  run('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?', uid, uid);
}
export const peopleExport = (uid: string) => ({ blockiert: all('SELECT blocked_id, created_at FROM user_blocks WHERE blocker_id = ?', uid).map(r => ({ person: nameOf(r.blocked_id), seit: new Date(r.created_at).toISOString() })),
  fotosInNachrichten: all('SELECT u.file, m.created_at FROM message_images i JOIN messages m ON m.id = i.message_id JOIN uploads u ON u.id = i.upload_id WHERE m.sender_id = ?', uid).map(r => ({ foto: uploadUrl(r.file), am: new Date(r.created_at).toISOString() })) });
