/* Gruppen (Wunsch Eigentümer 25.12.2026, docs/GRUPPEN.md): Leute aus einem Ort oder von einer Hochschule helfen sich gegenseitig.
 *  - Gruppen legt nur das Team an (Konsole → Marktplatz → Gruppen). Mitglieder, Antworten und Beiträge sieht nur, wer in der Gruppe ist.
 *    Ausnahme: Beiträge mit „In meiner Nähe anzeigen“ (community_post_place.near) sehen alle angemeldeten Leute im Bereich Community.
 *  - Wer sich blockiert hat (people.ts), sieht die Beiträge und Antworten des anderen nicht. Admins sehen in ihrer Gruppe immer alles.
 *  - Beitritt offen oder auf Anfrage. Anfragen beantworten die Admins der Gruppe, ohne Admin das Team. Mindestens 18 Jahre (Bestätigung).
 *  - Keine Adressen, Nummern, Links in Beiträgen (contact.ts). Gemeldetes prüft das Team; Admins können Beiträge löschen und Leute entfernen.
 *  - Beiträge ohne neue Antwort verschwinden nach KEEP_DAYS Tagen. Gelöscht heißt gelöscht; eine Meldung enthält den Text als Beleg.
 *  - Live aus, bis GROUPS=on gesetzt ist (config.groups). Keine Geschäftskonten. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { DISTRICTS, berlinDate, fail, shortName, str } from './domain.ts';
import { requireAuth } from './auth.ts';
import { throttle } from './ratelimit.ts';
import { notify } from './messaging.ts';
import { messageFindings } from './contact.ts';
import { chatPerson } from './profile.ts';
import { birthDateProblem } from './regeln.ts';
import { unlinkSync } from 'node:fs';
import { filePath } from './files.ts';
import { uploadUrl } from './orders.ts';
import { assertPrivateAccount } from './shopaccount.ts';
import { slugify } from './local.ts';
import { byTriage, isReportReason, reportLabel, triageOf, worstTriage } from './moderation.ts';
import { audit, requireStaff } from './staff.ts';
import { blockedWith } from './people.ts';

const DAY = 86400_000;
export const KEEP_DAYS = 90, REJOIN_DAYS = 7;
/** Art des Beitrags; die vier hinteren gab es zuerst, sie bleiben als Thema erhalten und gelten für ältere App-Versionen weiter als Art */
const OLD_KINDS: Record<string, string> = { transport: 'Gemeinsam transportieren', moving: 'Umzugshilfe', ride: 'Fahrt teilen', general: 'Allgemein' };
export const POST_KINDS: Record<string, string> = { offer: 'Angebot', wanted: 'Gesuch', gift: 'Verschenken', help: 'Hilfe', ...OLD_KINDS };
export const TOPICS: Record<string, string> = { transport: OLD_KINDS.transport!, moving: OLD_KINDS.moving!, ride: OLD_KINDS.ride!, furniture: 'Möbel', household: 'Haushalt', electronics: 'Elektronik', bike: 'Fahrrad', clothes: 'Kleidung', kids: 'Kinder', study: 'Studium', other: 'Sonstiges' };
/** Mitgelieferte Titelbilder (app/src/lib/groups.ts, COVERS) */
const PRESETS = ['schloss', 'verschenken', 'buecher', 'schreibtisch', 'cafe', 'strasse', 'laeden', 'fahrrad', 'unterwegs', 'transport'];
/** Orte für Beiträge: ganz Darmstadt oder ein Ort aus dem Servicegebiet, nie eine Adresse */
const PLACES = ['Darmstadt', ...Object.values(DISTRICTS).map(d => d.name)];
/** Kacheln im Bereich Community → Arten der Beiträge (auch die aus der ersten Fassung) */
const FEEDS: Record<string, string[]> = { gift: ['gift'], trade: ['offer', 'wanted'], help: ['help', 'moving', 'transport', 'ride'] };
export const MAX_POST_PHOTOS = 5;
type Body = Record<string, any>;
const B = (req: FastifyRequest) => (req.body ?? {}) as Body, P = (req: FastifyRequest) => req.params as Record<string, string>;

/* ---------- Lesen ---------- */
/** Gesperrte und gelöschte Konten zählen nicht mit und ihre Beiträge sieht niemand */
const LIVE = 'u.deleted_at IS NULL AND u.blocked_at IS NULL';
const member = (gid: string, uid: string) => one('SELECT * FROM community_members WHERE group_id = ? AND user_id = ?', gid, uid);
const isIn = (gid: string, uid: string) => member(gid, uid)?.status === 'active';
const isAdmin = (gid: string, uid: string) => { const m = member(gid, uid); return m?.status === 'active' && m.role === 'admin'; };
const adminsOf = (gid: string) => all(`SELECT m.user_id FROM community_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.status = 'active' AND m.role = 'admin' AND ${LIVE}`, gid).map(r => r.user_id as string);
const countOf = (gid: string, status: string) => one(`SELECT COUNT(*) n FROM community_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.status = ? AND ${LIVE}`, gid, status)!.n as number;
const group = (gid: string) => one('SELECT * FROM communities WHERE id = ? AND hidden_at IS NULL', gid) ?? fail(404, 'not_found', 'Diese Gruppe gibt es nicht mehr.')!;

/** Eigenes Foto der Admins, sonst ein mitgeliefertes Bild */
function coverOf(g: Row) {
  const c = one('SELECT c.preset, u.file FROM community_covers c LEFT JOIN uploads u ON u.id = c.upload_id WHERE c.group_id = ?', g.id);
  return { cover: (c?.preset ?? (g.kind === 'campus' ? 'buecher' : 'strasse')) as string, coverUrl: uploadUrl(c?.file as string | null) };
}
function groupOut(g: Row, uid: string) {
  const m = member(g.id, uid), admin = m?.status === 'active' && m.role === 'admin';
  return { id: g.id as string, name: g.name as string, kind: g.kind as string, ...coverOf(g), about: g.about as string, join: g.join_mode as string, members: countOf(g.id, 'active'),
    state: m?.status === 'active' || m?.status === 'pending' ? m.status as string : null, admin, waiting: admin ? countOf(g.id, 'pending') : 0 };
}
function person(uid: string, gid: string) {
  const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid)!;
  return { id: uid, name: shortName(u.first_name, u.last_name), admin: isAdmin(gid, uid), ...chatPerson(uid) };
}
const REPLIES = `(SELECT COUNT(*) FROM community_replies r JOIN users u ON u.id = r.author_id WHERE r.post_id = p.id AND ${LIVE})`;
const photosOf = (pid: string) => all('SELECT u.id, u.file FROM community_images i JOIN uploads u ON u.id = i.upload_id WHERE i.post_id = ? ORDER BY i.position', pid);
const likesOf = (pid: string) => one(`SELECT COUNT(*) n FROM community_likes l JOIN users u ON u.id = l.user_id WHERE l.post_id = ? AND ${LIVE}`, pid)!.n as number;
const infoOf = (pid: string) => { const i = one('SELECT title, topic FROM community_post_info WHERE post_id = ?', pid); return { title: (i?.title ?? '') as string, topic: (i?.topic ?? '') as string }; };
const placeOf = (pid: string) => { const i = one('SELECT place, near FROM community_post_place WHERE post_id = ?', pid); return { place: (i?.place ?? '') as string, near: !!i?.near }; };
const postOut = (p: Row, uid: string, admin: boolean) => ({ id: p.id as string, kind: p.kind as string, ...infoOf(p.id), ...placeOf(p.id), photos: photosOf(p.id).map(x => uploadUrl(x.file)).filter(Boolean) as string[], likes: likesOf(p.id), liked: !!one('SELECT 1 FROM community_likes WHERE post_id = ? AND user_id = ?', p.id, uid), text: p.body as string, at: p.created_at as number, replies: p.replies as number, mine: p.author_id === uid, canDelete: admin || p.author_id === uid, author: person(p.author_id, p.group_id) });
/** Beitrag, wenn man ihn sehen darf: als Mitglied oder weil er „in meiner Nähe“ gezeigt wird. Sonst null */
export function visiblePost(pid: string, uid: string): Row | null {
  const p = one(`SELECT p.*, ${REPLIES} replies FROM community_posts p JOIN users u ON u.id = p.author_id JOIN communities c ON c.id = p.group_id WHERE p.id = ? AND c.hidden_at IS NULL AND ${LIVE}`, pid);
  if (!p || !(isIn(p.group_id, uid) || placeOf(pid).near)) return null;
  return blockedWith(uid).has(p.author_id) && !isAdmin(p.group_id, uid) ? null : p;
}
/** Beitrag samt Gruppe. Wer ihn nicht sehen darf, erfährt auch nicht, dass es ihn gibt. look = nur ansehen oder melden, sonst muss man dabei sein */
function openPost(pid: string, uid: string, look = false) {
  const p = visiblePost(pid, uid);
  if (!p || !(look || isIn(p.group_id, uid))) fail(404, 'not_found', 'Diesen Beitrag gibt es nicht mehr.');
  return { p: p!, g: group(p!.group_id) };
}
/** Fremde Beiträge für „In deiner Nähe“ (nearby.ts), mit denselben Regeln wie im Bereich Community: eigene Gruppen und „in meiner Nähe“ */
export function feedPosts(uid: string, since: number) {
  const gone = blockedWith(uid);
  return all(`SELECT p.*, c.name group_name, EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = p.group_id AND m.user_id = ? AND m.status = 'active') member FROM community_posts p JOIN users u ON u.id = p.author_id JOIN communities c ON c.id = p.group_id LEFT JOIN community_post_place l ON l.post_id = p.id
    WHERE c.hidden_at IS NULL AND ${LIVE} AND p.created_at > ? AND p.author_id != ? AND (l.near = 1 OR member) ORDER BY p.created_at DESC LIMIT 300`, uid, since, uid).filter(p => !gone.has(p.author_id))
    .map(p => ({ id: p.id as string, author: p.author_id as string, at: p.created_at as number, text: p.body as string, title: infoOf(p.id).title, place: placeOf(p.id).place, group: p.group_name as string, member: !!p.member, photo: photosOf(p.id).map(x => uploadUrl(x.file)).find(Boolean) ?? null, label: POST_KINDS[p.kind] ?? 'Beitrag' }));
}
/** Sind beide in derselben (sichtbaren) Gruppe? */
export const shareGroup = (a: string, b: string) => !!one(`SELECT 1 FROM community_members x JOIN community_members y ON y.group_id = x.group_id JOIN communities c ON c.id = x.group_id WHERE x.user_id = ? AND y.user_id = ? AND x.status = 'active' AND y.status = 'active' AND c.hidden_at IS NULL`, a, b);
function openReply(rid: string, uid: string) {
  const r = one('SELECT * FROM community_replies WHERE id = ?', rid) ?? fail(404, 'not_found', 'Diese Antwort gibt es nicht mehr.')!;
  return { r, ...openPost(r.post_id, uid) };
}

/* ---------- Schreiben ---------- */
function text(b: Body, max: number, field = 'text') {
  const t = str(b, field, { max }).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n');
  if (t.length < 2) fail(400, 'validation', 'Bitte schreib ein paar Worte.');
  const found = messageFindings(t, false);
  if (found.length) fail(400, 'contact_blocked', `Nicht gesendet: ${found.join(', ')} erkannt. Zu deinem Schutz bleiben Adressen, Telefonnummern und Links aus der Gruppe draußen.`);
  return t;
}
const link = (g: string) => ({ screen: 'groups/group', params: { id: g } }), postLink = (p: string) => ({ screen: 'groups/post', params: { id: p } });
/** Volljährig? Bekanntes Geburtsdatum zählt, sonst die Bestätigung beim ersten Beitritt */
export function assertAdult(uid: string, adult: unknown) {
  const born = one('SELECT birth_date FROM users WHERE id = ?', uid)?.birth_date as string | null;
  if (born && birthDateProblem(born, berlinDate())?.code === 'too_young') fail(403, 'too_young', 'Die Community ist erst ab 18 Jahren.');
  if (one('SELECT 1 FROM community_consents WHERE user_id = ?', uid)) return;
  if (adult !== true) fail(400, 'adult', 'Bitte bestätige, dass du mindestens 18 Jahre alt bist und die Regeln einhältst.');
  run('INSERT INTO community_consents (user_id, created_at) VALUES (?,?)', uid, now());
}
function join(g: Row, uid: string, adult: unknown) {
  const m = member(g.id, uid);
  if (m?.status === 'active' || m?.status === 'pending') return m.status as string;
  if (m?.status === 'removed' && m.decided_at > now() - REJOIN_DAYS * DAY) fail(409, 'too_soon', `Dein Beitritt wurde abgelehnt oder beendet. Nach ${REJOIN_DAYS} Tagen kannst du wieder anfragen.`);
  throttle('groupjoin:' + uid, 20, DAY, 'Du bist heute schon vielen Gruppen beigetreten. Morgen geht es weiter.');
  assertAdult(uid, adult);
  // Wer entfernt wurde, kommt auch in eine offene Gruppe nur noch auf Anfrage
  const status = g.join_mode === 'open' && !m ? 'active' : 'pending';
  run(`INSERT INTO community_members (group_id, user_id, role, status, created_at, decided_at) VALUES (?,?,'member',?,?,NULL)
    ON CONFLICT(group_id, user_id) DO UPDATE SET role = 'member', status = excluded.status, created_at = excluded.created_at, decided_at = NULL`, g.id, uid, status, now());
  if (config.groupsFirstAdmin && countOf(g.id, 'active') === 1 && status === 'active') run(`UPDATE community_members SET role = 'admin' WHERE group_id = ? AND user_id = ?`, g.id, uid);
  if (status === 'pending') for (const a of adminsOf(g.id)) notify(a, { type: 'message', title: 'Neue Anfrage für deine Gruppe', body: `${person(uid, g.id).name} möchte in die Gruppe „${g.name}“.`, link: link(g.id) });
  return status;
}
/** accept/decline = Anfrage, remove = entfernen, admin/member = Rolle. Admins dürfen keine anderen Admins entfernen oder zurückstufen, das macht das Team */
function change(g: Row, uid: string, action: string, by: string | null) {
  const m = member(g.id, uid) ?? fail(404, 'not_found', 'Diese Person ist nicht in der Gruppe.')!, set = (status: string, role: string) => run('UPDATE community_members SET status = ?, role = ?, decided_at = ? WHERE group_id = ? AND user_id = ?', status, role, now(), g.id, uid);
  const tell = (title: string, body: string, to = true) => notify(uid, { type: 'message', title, body, ...(to ? { link: link(g.id) } : {}) });
  const need = (ok: boolean) => { if (!ok) fail(409, 'state', 'Das hat sich inzwischen geändert. Bitte lade die Seite neu.'); };
  if (action === 'accept') { need(m.status === 'pending'); set('active', 'member'); tell('Du bist dabei', `Deine Anfrage für die Gruppe „${g.name}“ wurde angenommen.`); return; }
  if (action === 'decline') { need(m.status === 'pending'); set('removed', 'member'); tell('Anfrage abgelehnt', `Deine Anfrage für die Gruppe „${g.name}“ wurde abgelehnt.`, false); return; }
  need(m.status === 'active');
  if (by && m.role === 'admin' && uid !== by && action !== 'admin') fail(403, 'forbidden', 'Andere Admins kann nur das BringMove-Team ändern. Schreib uns im Support-Chat.');
  if (action === 'remove') { set('removed', 'member'); tell('Du bist nicht mehr in der Gruppe', `Du wurdest aus der Gruppe „${g.name}“ entfernt. Ist das ein Fehler, schreib uns im Support-Chat.`, false); return; }
  if (action === 'admin') { if (m.role === 'admin') return; set('active', 'admin'); tell('Du bist jetzt Admin', `Du kannst in der Gruppe „${g.name}“ Anfragen beantworten und Beiträge löschen.`); return; }
  if (action === 'member') { if (m.role === 'member') return; set('active', 'member'); if (uid !== by) tell('Du bist kein Admin mehr', `Du bist weiter Mitglied der Gruppe „${g.name}“.`); return; }
  fail(400, 'validation', 'Unbekannte Aktion.');
}
/** Eigenes, öffentlich abgelegtes Foto? Prüfunterlagen (private/) kommen nie in eine Gruppe */
export const ownPhoto = (uid: string, pid: unknown) => { const u = one('SELECT id, file FROM uploads WHERE id = ? AND user_id = ?', String(pid ?? ''), uid); if (!u || !uploadUrl(u.file)) fail(400, 'photos', 'Foto nicht gefunden. Bitte lade es erneut hoch.'); return u!.id as string; };
function photoIds(b: Body, uid: string) {
  const ids = b.photoIds ?? []; if (!Array.isArray(ids)) fail(400, 'photos', 'Fotos ungültig.');
  if (ids.length > MAX_POST_PHOTOS) fail(400, 'photos', `Höchstens ${MAX_POST_PHOTOS} Fotos.`);
  return [...new Set((ids as unknown[]).map(x => ownPhoto(uid, x)))];
}
/** Foto samt Datei löschen, außer es wird noch anderswo gebraucht (Tabellen mit Fremdschlüssel lehnen das Löschen selbst ab) */
export function dropPhoto(uploadId: string) {
  const elsewhere = [['users', 'avatar_upload'], ['shops', 'logo_id'], ['shops', 'cover_id'], ['shop_products', 'image_id'], ['shop_posts', 'image_id'], ['business_ads', 'image_id'], ['community_covers', 'upload_id'], ['community_images', 'upload_id'], ['service_photos', 'upload_id']] as const;
  if (elsewhere.some(([t, c]) => one(`SELECT 1 FROM ${t} WHERE ${c} = ?`, uploadId))) return;
  const file = one('SELECT file FROM uploads WHERE id = ?', uploadId)?.file as string | undefined;
  try { run('DELETE FROM uploads WHERE id = ?', uploadId); } catch { return; }
  if (file) { try { unlinkSync(filePath(file)); } catch { /* Datei schon weg */ } }
}
const dropPost = (pid: string) => {
  const photos = photosOf(pid).map(x => x.id as string);
  for (const t of ['community_replies', 'community_images', 'community_likes', 'community_post_info', 'community_post_place']) run(`DELETE FROM ${t} WHERE post_id = ?`, pid);
  run('DELETE FROM community_posts WHERE id = ?', pid); photos.forEach(dropPhoto);
};
/** Titelbild: eigenes Foto oder eines der mitgelieferten Bilder */
function setCover(gid: string, preset: string | null, uploadId: string | null) {
  const old = one('SELECT upload_id FROM community_covers WHERE group_id = ?', gid)?.upload_id as string | null | undefined;
  run('INSERT INTO community_covers (group_id, preset, upload_id) VALUES (?,?,?) ON CONFLICT(group_id) DO UPDATE SET preset = COALESCE(excluded.preset, preset), upload_id = excluded.upload_id', gid, preset, uploadId);
  if (old && old !== uploadId) dropPhoto(old);
}
/** Löschen durch Admin oder Team: die Person erfährt den Grund */
const tellRemoved = (uid: string, what: string, g: Row, reason: string) => notify(uid, { type: 'message', title: `${what} gelöscht`, body: `${what} in der Gruppe „${g.name}“ wurde gelöscht. Grund: ${reason} Ist das ein Fehler, schreib uns im Support-Chat.` });
const reasonOf = (b: Body) => { const r = str(b, 'reason', { min: 5, max: 300 }); return /[.!?]$/.test(r) ? r : r + '.'; };

/* ---------- Melden ---------- */
type Target = 'grouppost' | 'groupreply';
function report(uid: string, type: Target, target: Row, g: Row, b: Body) {
  if (target.author_id === uid) fail(400, 'validation', 'Du kannst dich nicht selbst melden.');
  const reason = String(b.reason ?? ''); if (!isReportReason(reason)) fail(400, 'validation', 'Bitte wähle einen Grund.');
  throttle('groupreport:' + uid, 10, 60 * 60_000, 'Zu viele Meldungen. Bitte versuche es später erneut.');
  if (one(`SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'`, uid, type, target.id)) return { ok: true, duplicate: true };
  const u = one('SELECT first_name, last_name FROM users WHERE id = ?', target.author_id)!;
  const details = [str(b, 'details', { optional: true, max: 1000 }), `Gruppe „${g.name}“, ${type === 'grouppost' ? 'Beitrag' : 'Antwort'} von ${u.first_name} ${u.last_name}:\n${type === 'grouppost' ? [infoOf(target.id).title, target.body].filter(Boolean).join('\n') : target.body}`].filter(Boolean).join('\n\n');
  run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,?,?,?,?,?,'open',?)`, id('rp'), type, target.id, uid, reason, details, now());
  notify(uid, { type: 'message', title: 'Meldung eingegangen', body: `Danke! Unser Team prüft die Meldung (${reportLabel(reason)}).` });
  return { ok: true };
}
const nameOf = (uid: string | null) => { const u = uid ? one('SELECT first_name, last_name FROM users WHERE id = ?', uid) : null; return u ? `${u.first_name} ${u.last_name}` : '–'; };
const TYPES = `target_type IN ('grouppost','groupreply')`;
const targetRow = (type: string, tid: string) => type === 'grouppost' ? one('SELECT * FROM community_posts WHERE id = ?', tid) : one('SELECT r.*, p.group_id FROM community_replies r JOIN community_posts p ON p.id = r.post_id WHERE r.id = ?', tid);
function openReports() {
  return all(`SELECT target_type, target_id, COUNT(*) n, MAX(created_at) last FROM reports WHERE ${TYPES} AND status = 'open' GROUP BY target_type, target_id ORDER BY last DESC LIMIT 200`).map(r => {
    const t = targetRow(r.target_type, r.target_id), rows = all(`SELECT id, reason, details, created_at, reporter_id, triage FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open' ORDER BY created_at`, r.target_type, r.target_id);
    return { type: r.target_type as string, id: r.target_id as string, count: r.n as number, triage: worstTriage(rows), group: t ? one('SELECT name FROM communities WHERE id = ?', t.group_id)!.name as string : null,
      author: t ? { id: t.author_id as string, name: nameOf(t.author_id) } : null, title: t && r.target_type === 'grouppost' ? infoOf(t.id).title : '', photos: t && r.target_type === 'grouppost' ? photosOf(t.id).map(x => uploadUrl(x.file)) : [], text: t ? t.body as string : null,
      reports: rows.map(x => ({ id: x.id, triage: triageOf(x), reason: reportLabel(x.reason), details: x.details, at: x.created_at, by: nameOf(x.reporter_id) })) };
  }).sort(byTriage);
}

export function registerGroupRoutes(app: FastifyInstance) {
  /** Angemeldet, kein Geschäftskonto, Gruppen eingeschaltet */
  const user = (req: FastifyRequest) => { const a = requireAuth(req); if (!config.groups) fail(404, 'not_found', 'Gruppen gibt es noch nicht.'); assertPrivateAccount(a.userId); return a.userId; };
  const inside = (req: FastifyRequest) => { const uid = user(req), g = group(P(req).gid); if (!isIn(g.id, uid)) fail(403, 'not_member', 'Das sehen nur Mitglieder der Gruppe.'); return { uid, g }; };

  app.get('/api/groups', async req => {
    const uid = user(req);
    return { confirmed: !!one('SELECT 1 FROM community_consents WHERE user_id = ?', uid), groups: all('SELECT * FROM communities WHERE hidden_at IS NULL ORDER BY sort, name').map(g => groupOut(g, uid)) };
  });
  app.get('/api/groups/:gid', async req => {
    const uid = user(req), g = group(P(req).gid), out = groupOut(g, uid), kind = String((req.query as any)?.kind ?? ''), known = Object.hasOwn(POST_KINDS, kind);
    const rows = out.state !== 'active' ? [] : all(`SELECT p.*, ${REPLIES} replies FROM community_posts p JOIN users u ON u.id = p.author_id LEFT JOIN community_post_info i ON i.post_id = p.id WHERE p.group_id = ? AND ${LIVE} ${known ? 'AND (p.kind = ? OR i.topic = ?)' : ''} ORDER BY p.last_at DESC LIMIT 100`, ...[g.id, ...(known ? [kind, kind] : [])]);
    const gone = out.admin ? new Set<string>() : blockedWith(uid);
    return { ...out, confirmed: !!one('SELECT 1 FROM community_consents WHERE user_id = ?', uid), posts: rows.filter(p => !gone.has(p.author_id)).map(p => postOut(p, uid, out.admin)) };
  });
  /** Beiträge über alle Gruppen: ?feed=gift|trade|help (eigene Gruppen und „in meiner Nähe“) oder ?feed=mine (die eigenen), dazu ?place= */
  app.get('/api/community/posts', async req => {
    const uid = user(req), query = req.query as Record<string, string | undefined>, feed = String(query.feed ?? ''), place = String(query.place ?? ''), kinds = Object.hasOwn(FEEDS, feed) ? FEEDS[feed]! : null;
    if (!kinds && feed !== 'mine') fail(400, 'validation', 'Unbekannter Bereich.');
    const rows = all(`SELECT p.*, c.name group_name, ${REPLIES} replies FROM community_posts p JOIN users u ON u.id = p.author_id JOIN communities c ON c.id = p.group_id LEFT JOIN community_post_place l ON l.post_id = p.id
      WHERE c.hidden_at IS NULL AND ${LIVE} AND ${kinds ? `p.kind IN (${kinds.map(() => '?').join(',')}) AND (l.near = 1 OR EXISTS (SELECT 1 FROM community_members m WHERE m.group_id = p.group_id AND m.user_id = ? AND m.status = 'active'))` : 'p.author_id = ?'}
      ${PLACES.includes(place) ? 'AND l.place = ?' : ''} ORDER BY p.last_at DESC LIMIT 100`, ...(kinds ?? []), uid, ...(PLACES.includes(place) ? [place] : []));
    const gone = blockedWith(uid);
    return { posts: rows.filter(p => !gone.has(p.author_id)).map(p => { const admin = isAdmin(p.group_id, uid); return { ...postOut(p, uid, admin), group: { id: p.group_id, name: p.group_name }, member: isIn(p.group_id, uid) }; }) };
  });
  app.post('/api/groups/:gid/join', async req => { const uid = user(req), g = group(P(req).gid); return { state: join(g, uid, B(req).adult) }; });
  /** Austreten oder Anfrage zurückziehen. Eigene Beiträge bleiben, man kann sie vorher löschen */
  app.post('/api/groups/:gid/leave', async req => { const uid = user(req), g = group(P(req).gid); run(`DELETE FROM community_members WHERE group_id = ? AND user_id = ? AND status != 'removed'`, g.id, uid); return { ok: true }; });
  app.get('/api/groups/:gid/members', async req => {
    const { uid, g } = inside(req), admin = isAdmin(g.id, uid), gone = blockedWith(uid);
    const list = (status: string) => all(`SELECT m.user_id FROM community_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.status = ? AND ${LIVE} ORDER BY m.role, m.created_at LIMIT 500`, g.id, status).map(r => ({ ...person(r.user_id, g.id), me: r.user_id === uid, blocked: gone.has(r.user_id) }));
    return { name: g.name, admin, join: g.join_mode, members: list('active'), waiting: admin ? list('pending') : [] };
  });
  app.post('/api/groups/:gid/members/:uid', async req => {
    const { uid, g } = inside(req); if (!isAdmin(g.id, uid)) fail(403, 'forbidden', 'Das dürfen nur Admins der Gruppe.');
    if (P(req).uid === uid && B(req).action === 'remove') fail(400, 'validation', 'Tippe auf „Gruppe verlassen“, wenn du nicht mehr dabei sein möchtest.');
    change(g, P(req).uid, String(B(req).action ?? ''), uid); return { ok: true };
  });

  /** Admins stellen ein, ob man einfach beitritt oder erst anfragt */
  app.post('/api/groups/:gid/join-mode', async req => {
    const { uid, g } = inside(req), mode = String(B(req).join ?? ''); if (!isAdmin(g.id, uid)) fail(403, 'forbidden', 'Das dürfen nur Admins der Gruppe.');
    if (!['open', 'request'].includes(mode)) fail(400, 'validation', 'Bitte wähle, wie man beitritt.');
    run('UPDATE communities SET join_mode = ? WHERE id = ?', mode, g.id); return { ok: true };
  });

  app.post('/api/groups/:gid/posts', async req => {
    const { uid, g } = inside(req), kind = String(B(req).kind ?? ''); if (!Object.hasOwn(POST_KINDS, kind)) fail(400, 'validation', 'Bitte wähle, worum es geht.');
    const body = text(B(req), 1500), title = B(req).title ? text(B(req), 80, 'title') : '', topic = String(B(req).topic ?? ''), photos = photoIds(B(req), uid), place = String(B(req).place ?? '');
    if (topic && !Object.hasOwn(TOPICS, topic)) fail(400, 'validation', 'Bitte wähle eine Kategorie aus der Liste.');
    if (place && !PLACES.includes(place)) fail(400, 'validation', 'Bitte wähle einen Ort aus der Liste.');
    throttle('grouppost:' + uid, 10, DAY, 'Du hast heute schon viele Beiträge geschrieben. Morgen geht es weiter.');
    const pid = id('gp');
    tx(() => {
      run('INSERT INTO community_posts (id, group_id, author_id, kind, body, created_at, last_at) VALUES (?,?,?,?,?,?,?)', pid, g.id, uid, kind, body, now(), now());
      if (title || topic) run('INSERT INTO community_post_info (post_id, title, topic) VALUES (?,?,?)', pid, title, topic);
      if (place || B(req).near === true) run('INSERT INTO community_post_place (post_id, place, near) VALUES (?,?,?)', pid, place, B(req).near === true ? 1 : 0);
      photos.forEach((u, n) => run('INSERT INTO community_images (post_id, upload_id, position) VALUES (?,?,?)', pid, u, n));
    });
    return { id: pid };
  });
  /** Titelbild ändern (Admins): { photoId } eigenes Foto oder { preset } mitgeliefertes Bild */
  app.post('/api/groups/:gid/cover', async req => {
    const { uid, g } = inside(req), b = B(req); if (!isAdmin(g.id, uid)) fail(403, 'forbidden', 'Das dürfen nur Admins der Gruppe.');
    if (b.photoId) setCover(g.id, null, ownPhoto(uid, b.photoId));
    else { if (!PRESETS.includes(String(b.preset))) fail(400, 'validation', 'Bitte wähle ein Bild.'); setCover(g.id, String(b.preset), null); }
    return coverOf(g);
  });
  /** „Gefällt mir“ an oder aus. Niemand bekommt dafür eine Mitteilung, und wer es war, zeigt die App nicht */
  app.post('/api/group-posts/:pid/like', async req => {
    const uid = user(req), { p } = openPost(P(req).pid, uid); throttle('grouplike:' + uid, 60, 60_000, 'Das ging sehr schnell. Bitte warte einen Moment.');
    if (B(req).on === false) run('DELETE FROM community_likes WHERE post_id = ? AND user_id = ?', p.id, uid); else run('INSERT OR IGNORE INTO community_likes (post_id, user_id, created_at) VALUES (?,?,?)', p.id, uid, now());
    return { likes: likesOf(p.id), liked: B(req).on !== false };
  });
  app.get('/api/group-posts/:pid', async req => {
    const uid = user(req), { p, g } = openPost(P(req).pid, uid, true), admin = isAdmin(g.id, uid), member = isIn(g.id, uid), gone = admin ? new Set<string>() : blockedWith(uid);
    // Antworten sehen nur Mitglieder, auch bei Beiträgen „in meiner Nähe“
    return { ...postOut(p, uid, admin), group: { id: g.id, name: g.name }, member, confirmed: !!one('SELECT 1 FROM community_consents WHERE user_id = ?', uid), answers: !member ? [] : all(`SELECT r.* FROM community_replies r JOIN users u ON u.id = r.author_id WHERE r.post_id = ? AND ${LIVE} ORDER BY r.created_at, r.rowid LIMIT 500`, p.id).filter(r => !gone.has(r.author_id))
      .map(r => ({ id: r.id, text: r.body, at: r.created_at, mine: r.author_id === uid, canDelete: admin || r.author_id === uid, author: person(r.author_id, g.id) })) };
  });
  app.post('/api/group-posts/:pid/replies', async req => {
    const uid = user(req), { p, g } = openPost(P(req).pid, uid), body = text(B(req), 1000);
    throttle('groupreplymin:' + uid, 10, 60_000, 'Du schreibst gerade sehr schnell. Bitte warte einen Moment.');
    throttle('groupreply:' + uid, 100, DAY, 'Du hast heute schon sehr viel geschrieben. Morgen geht es weiter.');
    // Wer mitredet, bekommt Bescheid, solange er noch in der Gruppe ist und niemand den anderen blockiert hat
    const gone = blockedWith(uid);
    const others = [...new Set([p.author_id, ...all('SELECT DISTINCT author_id FROM community_replies WHERE post_id = ? LIMIT 30', p.id).map(r => r.author_id)])].filter(u => u !== uid && isIn(g.id, u) && !gone.has(u));
    tx(() => { run('INSERT INTO community_replies (id, post_id, author_id, body, created_at) VALUES (?,?,?,?,?)', id('gr'), p.id, uid, body, now()); run('UPDATE community_posts SET last_at = ? WHERE id = ?', now(), p.id); });
    for (const u of others) notify(u, { type: 'message', title: `${person(uid, g.id).name} hat geantwortet`, body: `${g.name}: ${body.slice(0, 100)}`, link: postLink(p.id) });
    return { ok: true };
  });
  app.post('/api/group-posts/:pid/delete', async req => {
    const uid = user(req), { p, g } = openPost(P(req).pid, uid), mine = p.author_id === uid; if (!mine && !isAdmin(g.id, uid)) fail(403, 'forbidden', 'Das dürfen nur Admins der Gruppe.');
    const reason = mine ? '' : reasonOf(B(req)); tx(() => dropPost(p.id)); if (!mine) tellRemoved(p.author_id, 'Dein Beitrag', g, reason);
    return { ok: true };
  });
  app.post('/api/group-replies/:rid/delete', async req => {
    const uid = user(req), { r, g } = openReply(P(req).rid, uid), mine = r.author_id === uid; if (!mine && !isAdmin(g.id, uid)) fail(403, 'forbidden', 'Das dürfen nur Admins der Gruppe.');
    const reason = mine ? '' : reasonOf(B(req)); run('DELETE FROM community_replies WHERE id = ?', r.id); if (!mine) tellRemoved(r.author_id, 'Deine Antwort', g, reason);
    return { ok: true };
  });
  app.post('/api/group-posts/:pid/report', async req => { const uid = user(req), { p, g } = openPost(P(req).pid, uid, true); return report(uid, 'grouppost', p, g, B(req)); });
  app.post('/api/group-replies/:rid/report', async req => { const uid = user(req), { r, g } = openReply(P(req).rid, uid); return report(uid, 'groupreply', r, g, B(req)); });

  /* ---------- Konsole (auch bei ausgeschalteten Gruppen, zum Vorbereiten) ---------- */
  const staffGroup = (req: FastifyRequest) => one('SELECT * FROM communities WHERE id = ?', P(req).gid) ?? fail(404, 'not_found', 'Gruppe nicht gefunden.')!;
  const fields = (b: Body) => { const kind = String(b.kind ?? 'place'), mode = String(b.join ?? 'open'); if (!['place', 'campus'].includes(kind) || !['open', 'request'].includes(mode)) fail(400, 'validation', 'Bitte wähle Art und Beitritt.'); return { name: str(b, 'name', { min: 3, max: 60 }), about: str(b, 'about', { min: 10, max: 400 }), kind, mode }; };
  app.get('/api/staff/groups', async req => {
    requireStaff(req, 'market.read');
    return { live: config.groups, reports: openReports(), groups: all('SELECT * FROM communities ORDER BY hidden_at IS NOT NULL, sort, name').map(g => ({ id: g.id, name: g.name, kind: g.kind, about: g.about, ownCover: coverOf(g).coverUrl, join: g.join_mode, hidden: !!g.hidden_at, members: countOf(g.id, 'active'), waiting: countOf(g.id, 'pending'), admins: adminsOf(g.id).map(u => ({ id: u, name: nameOf(u) })), posts: one('SELECT COUNT(*) n FROM community_posts WHERE group_id = ?', g.id)!.n })) };
  });
  app.post('/api/staff/groups', async req => {
    const s = requireStaff(req, 'market.business'), f = fields(B(req)), base = slugify(f.name) || 'gruppe'; let gid = base;
    for (let i = 2; one('SELECT 1 FROM communities WHERE id = ?', gid); i++) gid = `${base}-${i}`;
    run('INSERT INTO communities (id, kind, name, about, join_mode, sort, created_at) VALUES (?,?,?,?,?,?,?)', gid, f.kind, f.name, f.about, f.mode, 100, now());
    audit(s, 'Gruppe angelegt', gid, f.name); return { id: gid };
  });
  app.post('/api/staff/groups/:gid', async req => {
    const s = requireStaff(req, 'market.business'), g = staffGroup(req), b = B(req);
    if (typeof b.hidden === 'boolean') { run('UPDATE communities SET hidden_at = ? WHERE id = ?', b.hidden ? now() : null, g.id); audit(s, b.hidden ? 'Gruppe ausgeblendet' : 'Gruppe wieder sichtbar', g.id, g.name); return { ok: true }; }
    if (b.dropCover === true) { setCover(g.id, null, null); audit(s, 'Gruppen-Titelbild entfernt', g.id, g.name); return { ok: true }; }
    const f = fields({ name: g.name, about: g.about, kind: g.kind, join: g.join_mode, ...b });
    run('UPDATE communities SET name = ?, about = ?, kind = ?, join_mode = ? WHERE id = ?', f.name, f.about, f.kind, f.mode, g.id); audit(s, 'Gruppe geändert', g.id, `${f.name}, Beitritt ${f.mode === 'open' ? 'offen' : 'auf Anfrage'}`);
    return { ok: true };
  });
  app.get('/api/staff/groups/:gid/members', async req => {
    requireStaff(req, 'market.read'); const g = staffGroup(req);
    return all(`SELECT m.user_id, m.role, m.status, m.created_at FROM community_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.status != 'removed' AND ${LIVE} ORDER BY m.status = 'active', m.role, m.created_at LIMIT 500`, g.id).map(m => ({ id: m.user_id, name: nameOf(m.user_id), admin: m.role === 'admin', waiting: m.status === 'pending', since: m.created_at }));
  });
  app.post('/api/staff/groups/:gid/members/:uid', async req => {
    const action = String(B(req).action ?? ''), s = requireStaff(req, ['admin', 'member'].includes(action) ? 'market.business' : 'market.moderate'), g = staffGroup(req);
    change(g, P(req).uid, action, null); audit(s, `Gruppe: ${({ accept: 'Anfrage angenommen', decline: 'Anfrage abgelehnt', remove: 'Mitglied entfernt', admin: 'zum Admin gemacht', member: 'Admin zurückgestuft' } as Record<string, string>)[action]}`, P(req).uid, g.name);
    return { ok: true };
  });
  app.post('/api/staff/group-reports/:type/:tid/close', async req => {
    const s = requireStaff(req, 'market.moderate'), { type, tid } = P(req), b = B(req), remove = b.remove === true, status = remove || b.status === 'actioned' ? 'actioned' : 'dismissed';
    if (type !== 'grouppost' && type !== 'groupreply') fail(400, 'validation', 'Unbekanntes Ziel.');
    const reason = remove ? reasonOf(b) : str(b, 'reason', { optional: true, max: 300 }) || (status === 'actioned' ? 'Maßnahme ergriffen' : 'Kein Verstoß');
    if (remove) { const t = targetRow(type, tid) ?? fail(404, 'not_found', 'Der Inhalt ist schon gelöscht.')!, g = one('SELECT * FROM communities WHERE id = ?', t.group_id)!; tx(() => { if (type === 'grouppost') dropPost(tid); else run('DELETE FROM community_replies WHERE id = ?', tid); }); tellRemoved(t.author_id, type === 'grouppost' ? 'Dein Beitrag' : 'Deine Antwort', g, reason); }
    for (const r of all(`SELECT id, reporter_id FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open'`, type, tid)) {
      run('UPDATE reports SET status = ?, resolved_at = ?, note = ? WHERE id = ?', status, now(), reason, r.id);
      if (r.reporter_id) notify(r.reporter_id, { type: 'message', title: 'Deine Meldung wurde geprüft', body: status === 'actioned' ? 'Danke! Wir haben Maßnahmen ergriffen.' : 'Danke! Wir haben das geprüft und keinen Verstoß festgestellt.' });
    }
    audit(s, remove ? 'Gruppen-Beitrag gelöscht' : status === 'actioned' ? 'Gruppen-Meldungen: Maßnahme' : 'Gruppen-Meldungen: kein Verstoß', tid, reason);
    return { ok: true };
  });
}

/* ---------- Datenschutz ---------- */
/** Beiträge ohne neue Antwort nach KEEP_DAYS Tagen löschen; entfernte und abgelehnte Personen nach derselben Zeit vergessen */
export function cleanupGroups(t = now()) {
  const old = all('SELECT id FROM community_posts WHERE last_at < ?', t - KEEP_DAYS * DAY); tx(() => { for (const p of old) dropPost(p.id); });
  run(`DELETE FROM community_members WHERE status = 'removed' AND decided_at < ?`, t - KEEP_DAYS * DAY);
  return old.length;
}
export function forgetGroups(uid: string) {
  for (const p of all('SELECT id FROM community_posts WHERE author_id = ?', uid)) dropPost(p.id);
  for (const c of all('SELECT c.group_id FROM community_covers c JOIN uploads u ON u.id = c.upload_id WHERE u.user_id = ?', uid)) setCover(c.group_id, null, null);
  run('DELETE FROM community_likes WHERE user_id = ?', uid); run('DELETE FROM community_replies WHERE author_id = ?', uid); run('DELETE FROM community_members WHERE user_id = ?', uid); run('DELETE FROM community_consents WHERE user_id = ?', uid);
}
export function groupsExport(uid: string) {
  const iso = (t: number) => new Date(t).toISOString(), c = one('SELECT created_at FROM community_consents WHERE user_id = ?', uid);
  return { volljaehrigBestaetigtAm: c ? iso(c.created_at) : null,
    mitgliedschaften: all('SELECT c.name, m.role, m.status, m.created_at FROM community_members m JOIN communities c ON c.id = m.group_id WHERE m.user_id = ?', uid).map(m => ({ gruppe: m.name, rolle: m.role === 'admin' ? 'Admin' : 'Mitglied', stand: ({ active: 'dabei', pending: 'angefragt', removed: 'entfernt oder abgelehnt' } as Record<string, string>)[m.status], seit: iso(m.created_at) })),
    beitraege: all('SELECT c.name, p.id, p.kind, p.body, p.created_at FROM community_posts p JOIN communities c ON c.id = p.group_id WHERE p.author_id = ? ORDER BY p.created_at', uid).map(p => { const i = infoOf(p.id); return { gruppe: p.name, art: POST_KINDS[p.kind], titel: i.title || null, thema: TOPICS[i.topic] ?? null, text: p.body, ort: placeOf(p.id).place || null, inDerNaeheSichtbar: placeOf(p.id).near, fotos: photosOf(p.id).map(x => uploadUrl(x.file)), am: iso(p.created_at) }; }),
    gefaelltMir: all('SELECT c.name, l.created_at FROM community_likes l JOIN community_posts p ON p.id = l.post_id JOIN communities c ON c.id = p.group_id WHERE l.user_id = ? ORDER BY l.created_at', uid).map(l => ({ gruppe: l.name, am: iso(l.created_at) })),
    antworten: all('SELECT body, created_at FROM community_replies WHERE author_id = ? ORDER BY created_at', uid).map(r => ({ text: r.body, am: iso(r.created_at) })) };
}
