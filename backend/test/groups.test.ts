/* Gruppen (groups.ts): Beitritt, Fotos, „Gefällt mir“, Titelbild, nur für Mitglieder, Kontaktfilter, Admin-Rechte, Melden, Konsole, Löschen, Auskunft, Aufräumen, Schalter */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'test-schluessel';
process.env.CONTACT_GATE = 'off';
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { all, one, run } = await import('../src/db.ts');
const { filePath } = await import('../src/files.ts');
const { cleanupGroups } = await import('../src/groups.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');

const app = await buildApp();
async function call(method: string, url: string, token?: string | null, payload?: any) {
  const headers: Record<string, string> = token === 'team' ? { 'x-admin-key': 'test-schluessel' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
async function user(first: string, role = 'customer') {
  clearAllHits();
  const r = await call('POST', '/auth/register', null, { role, firstName: first, lastName: 'Muster', email: `g${++n}@test.de`, password: 'Sicher!Passwort1', phone: `0152 ${20000000 + n}`, acceptTerms: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); const me = (await call('GET', '/me', r.body.token)).body;
  return { t: r.body.token as string, id: me.id as string };
}
const notes = (uid: string) => all('SELECT title, body, data FROM notifications WHERE user_id = ? ORDER BY created_at, rowid', uid);
const joined = async (u: { t: string }, g = 'bessungen') => { const r = await call('POST', `/groups/${g}/join`, u.t, { adult: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.state; };
const write = (u: { t: string }, text: string, g = 'bessungen', kind = 'moving') => call('POST', `/groups/${g}/posts`, u.t, { kind, text });

async function photo(u: { t: string }) {
  const body = Buffer.concat([Buffer.from('--xx\r\nContent-Disposition: form-data; name="file"; filename="t.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, ++n]), Buffer.from('\r\n--xx--\r\n')]);
  const r = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${u.t}`, 'content-type': 'multipart/form-data; boundary=xx' } }); assert.equal(r.statusCode, 200, r.body);
  return r.json().id as string;
}
const fileOf = (uid: string) => one('SELECT file FROM uploads WHERE id = ?', uid)?.file as string | undefined;

test('Liste: sechs Gruppen für Orte und drei Hochschulen, Beitritt nur ab 18', async () => {
  assert.equal((await call('GET', '/groups')).status, 401);
  const a = await user('Anna'), list = (await call('GET', '/groups', a.t)).body;
  assert.equal(list.confirmed, false); assert.deepEqual([list.groups.filter((g: any) => g.kind === 'place').length, list.groups.filter((g: any) => g.kind === 'campus').length], [6, 3]);
  assert.equal(list.groups[0].name, 'Darmstadt'); assert.equal(list.groups.find((g: any) => g.id === 'verschenken-darmstadt').cover, 'verschenken'); assert.ok(list.groups.every((g: any) => g.cover && g.coverUrl === null));
  assert.equal((await call('POST', '/groups/bessungen/join', a.t, {})).body.error, 'adult');
  const kid = await user('Kim'); run('UPDATE users SET birth_date = ? WHERE id = ?', `01.01.${new Date().getFullYear() - 16}`, kid.id);
  assert.equal((await call('POST', '/groups/bessungen/join', kid.t, { adult: true })).body.error, 'too_young');
  assert.equal(await joined(a), 'active');
  assert.equal((await call('POST', '/groups/eberstadt/join', a.t, {})).body.state, 'active'); // einmal bestätigt reicht
  assert.equal((await call('POST', '/groups/gibtsnicht/join', a.t, {})).status, 404);
});

test('Beiträge sehen nur Mitglieder, keine Kontaktdaten, Antworten geben Bescheid', async () => {
  const a = await user('Berta'), b = await user('Carl'), out = await user('Dora'); await joined(a); await joined(b);
  for (const t of ['Ruf an 0151 23456789', 'Schreib an a@b.de', 'Komm in die Rheinstraße 12', 'Siehe www.beispiel.de', 'Schreib mir bei WhatsApp']) assert.equal((await write(a, t)).body.error, 'contact_blocked', t);
  assert.equal((await write(a, 'x')).status, 400); assert.equal((await write(a, 'Hallo zusammen', 'bessungen', 'quatsch')).status, 400);
  assert.equal((await write(out, 'Hallo zusammen')).body.error, 'not_member');
  const pid = (await write(a, 'Wer hilft am Samstag beim Tragen?')).body.id;
  const seen = (await call('GET', '/groups/bessungen', b.t)).body; assert.equal(seen.posts[0].text, 'Wer hilft am Samstag beim Tragen?'); assert.equal(seen.posts[0].author.name, 'Berta M.');
  assert.equal(seen.posts[0].canDelete, false); assert.ok(!JSON.stringify(seen).includes('Muster')); // kein voller Nachname
  assert.deepEqual((await call('GET', '/groups/bessungen', out.t)).body.posts, []); assert.equal((await call('GET', '/groups/bessungen/members', out.t)).status, 403);
  for (const [m, u] of [['GET', `/group-posts/${pid}`], ['POST', `/group-posts/${pid}/replies`], ['POST', `/group-posts/${pid}/report`], ['POST', `/group-posts/${pid}/delete`]]) assert.equal((await call(m, u, out.t, m === 'POST' ? { text: 'Hallo', reason: 'rules' } : undefined)).status, 404, u);
  assert.equal((await call('GET', '/groups/bessungen?kind=ride', b.t)).body.posts.some((p: any) => p.id === pid), false);
  assert.equal((await call('POST', `/group-posts/${pid}/replies`, b.t, { text: 'Ich habe Zeit' })).status, 200);
  const note = notes(a.id).at(-1)!; assert.equal(note.title, 'Carl M. hat geantwortet'); assert.match(note.data, /groups\/post/);
  assert.equal(notes(b.id).some(x => x.title.includes('geantwortet')), false);
  assert.equal((await call('GET', `/group-posts/${pid}`, a.t)).body.answers.length, 1);
  // Fremdes löschen geht nicht, eigenes schon (samt Antworten)
  assert.equal((await call('POST', `/group-posts/${pid}/delete`, b.t, { reason: 'gefällt mir nicht' })).status, 403);
  assert.equal((await call('POST', `/group-posts/${pid}/delete`, a.t, {})).status, 200); assert.equal(one('SELECT COUNT(*) n FROM community_replies WHERE post_id = ?', pid)!.n, 0);
});

test('Beitrag mit Art, Titel, Thema und Fotos; Löschen nimmt die Dateien mit', async () => {
  const a = await user('Paula'), b = await user('Quirin'), g = 'verschenken-darmstadt'; await joined(a, g); await joined(b, g);
  const post = (u: { t: string }, x: any) => call('POST', `/groups/${g}/posts`, u.t, { kind: 'gift', title: 'Schreibtisch', topic: 'furniture', text: 'Zerlegt, passt in ein Auto.', ...x });
  const p1 = await photo(a), p2 = await photo(a), theirs = await photo(b);
  assert.equal((await post(a, { title: 'Ruf an 0151 23456789' })).body.error, 'contact_blocked'); assert.equal((await post(a, { topic: 'quatsch' })).status, 400);
  assert.equal((await post(a, { photoIds: [theirs] })).body.error, 'photos'); assert.equal((await post(a, { photoIds: Array(6).fill(p1) })).body.error, 'photos'); assert.equal((await post(a, { photoIds: 'x' })).body.error, 'photos');
  const file = fileOf(p1)!; run('UPDATE uploads SET file = ? WHERE id = ?', 'private/' + file, p1); assert.equal((await post(a, { photoIds: [p1] })).body.error, 'photos', 'Prüfunterlagen nie in eine Gruppe'); run('UPDATE uploads SET file = ? WHERE id = ?', file, p1);
  const pid = (await post(a, { photoIds: [p1, p2, p1] })).body.id, seen = (await call('GET', `/group-posts/${pid}`, b.t)).body;
  assert.deepEqual([seen.kind, seen.title, seen.topic, seen.photos.length], ['gift', 'Schreibtisch', 'furniture', 2]);
  for (const [k, hit] of [['gift', true], ['offer', false]] as const) assert.equal((await call('GET', `/groups/${g}?kind=${k}`, b.t)).body.posts.some((p: any) => p.id === pid), hit, k);
  // Fahrten der neuen App findet auch, wer noch die alte Auswahl hat
  const ride = (await post(a, { kind: 'offer', topic: 'ride', title: '' })).body.id; assert.ok((await call('GET', `/groups/${g}?kind=ride`, b.t)).body.posts.some((p: any) => p.id === ride));
  assert.match(JSON.stringify((await call('GET', '/me/export', a.t)).body), /Schreibtisch/);
  await call('POST', `/group-posts/${pid}/report`, b.t, { reason: 'rules' }); const rep = (await call('GET', '/staff/groups', 'team')).body.reports.find((r: any) => r.id === pid); assert.equal(rep.title, 'Schreibtisch'); assert.equal(rep.photos.length, 2); assert.match(rep.reports[0].details, /Schreibtisch/);
  await call('POST', `/staff/group-reports/grouppost/${pid}/close`, 'team', { status: 'dismissed' });
  // Ein Foto, das auch als Profilbild dient, bleibt liegen
  run('UPDATE users SET avatar_upload = ? WHERE id = ?', p2, a.id); const other = fileOf(p2)!; assert.ok(existsSync(filePath(file)));
  assert.equal((await call('POST', `/group-posts/${pid}/delete`, a.t, {})).status, 200);
  assert.equal(fileOf(p1), undefined); assert.ok(!existsSync(filePath(file))); assert.equal(fileOf(p2), other); assert.ok(existsSync(filePath(other)));
  for (const t of ['community_images', 'community_likes', 'community_post_info']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE post_id = ?`, pid)!.n, 0, t);
});

test('„Gefällt mir“: einmal je Person, nur Mitglieder, ohne Mitteilung', async () => {
  const a = await user('Rosa'), b = await user('Sven'), out = await user('Tina'); await joined(a); await joined(b);
  const pid = (await write(a, 'Habe noch Umzugskartons', 'bessungen', 'gift')).body.id, before = notes(a.id).length, like = (u: { t: string }, on?: boolean) => call('POST', `/group-posts/${pid}/like`, u.t, { on });
  assert.equal((await like(out)).status, 404); assert.deepEqual((await like(b, true)).body, { likes: 1, liked: true }); assert.equal((await like(b, true)).body.likes, 1); assert.equal((await like(a, true)).body.likes, 2);
  const seen = (await call('GET', `/group-posts/${pid}`, b.t)).body; assert.deepEqual([seen.likes, seen.liked], [2, true]); assert.equal(notes(a.id).length, before);
  run('UPDATE users SET blocked_at = 1 WHERE id = ?', b.id); assert.equal((await call('GET', `/group-posts/${pid}`, a.t)).body.likes, 1); run('UPDATE users SET blocked_at = NULL WHERE id = ?', b.id);
  assert.deepEqual((await like(b, false)).body, { likes: 1, liked: false });
  await like(b, true); assert.equal((await call('DELETE', '/me', b.t, { password: 'Sicher!Passwort1' })).status, 200); assert.equal((await call('GET', `/group-posts/${pid}`, a.t)).body.likes, 1);
});

test('Titelbild: Admins wählen, das Team kann es entfernen', async () => {
  const boss = await user('Uwe'), m = await user('Vera'), g = 'eberstadt'; await joined(boss, g); await joined(m, g); await call('POST', `/staff/groups/${g}/members/${boss.id}`, 'team', { action: 'admin' });
  const cover = (u: { t: string }, b: any) => call('POST', `/groups/${g}/cover`, u.t, b), of = async () => (await call('GET', `/groups/${g}`, m.t)).body;
  assert.equal((await cover(m, { preset: 'cafe' })).status, 403); assert.equal((await cover(boss, { preset: 'quatsch' })).status, 400); assert.equal((await cover(boss, { photoId: await photo(m) })).status, 400);
  assert.equal((await cover(boss, { preset: 'cafe' })).status, 200); assert.equal((await of()).cover, 'cafe');
  const p1 = await photo(boss), p2 = await photo(boss); await cover(boss, { photoId: p1 }); assert.match((await of()).coverUrl, /uploads/); await cover(boss, { photoId: p2 }); assert.equal(fileOf(p1), undefined, 'altes Titelbild wird gelöscht');
  assert.ok((await call('GET', '/staff/groups', 'team')).body.groups.find((x: any) => x.id === g).ownCover); assert.equal((await call('POST', `/staff/groups/${g}`, 'team', { dropCover: true })).status, 200);
  const now = await of(); assert.deepEqual([now.cover, now.coverUrl], ['cafe', null]); assert.equal(fileOf(p2), undefined);
  // Konto gelöscht: das eigene Titelbild geht mit
  const p3 = await photo(boss); await cover(boss, { photoId: p3 }); assert.equal((await call('DELETE', '/me', boss.t, { password: 'Sicher!Passwort1' })).status, 200); assert.equal((await of()).coverUrl, null); assert.equal(fileOf(p3), undefined);
});

test('Auf Anfrage: Admin entscheidet, entfernt und ernennt, aber keine anderen Admins', async () => {
  const boss = await user('Emil'), m = await user('Fritz'), x = await user('Greta'), g = 'arheilgen';
  await joined(boss, g); assert.equal((await call('POST', `/staff/groups/${g}/members/${boss.id}`, 'team', { action: 'admin' })).status, 200);
  assert.equal((await call('POST', `/staff/groups/${g}`, 'team', { join: 'request' })).status, 200);
  assert.equal(await joined(m, g), 'pending'); assert.equal((await write(m, 'Bin ich schon drin?', g)).status, 403);
  assert.equal(notes(boss.id).at(-1)!.title, 'Neue Anfrage für deine Gruppe');
  assert.equal((await call('POST', `/groups/${g}/join-mode`, boss.t, { join: 'open' })).status, 200); assert.equal((await call('POST', `/groups/${g}/join-mode`, m.t, { join: 'open' })).status, 403); await call('POST', `/groups/${g}/join-mode`, boss.t, { join: 'request' });
  const people = (await call('GET', `/groups/${g}/members`, boss.t)).body; assert.equal(people.waiting[0].name, 'Fritz M.');
  const act = (u: { t: string }, who: string, action: string) => call('POST', `/groups/${g}/members/${who}`, u.t, { action });
  assert.equal((await act(boss, m.id, 'accept')).status, 200); assert.equal((await act(boss, m.id, 'accept')).status, 409); assert.equal(notes(m.id).at(-1)!.title, 'Du bist dabei');
  assert.deepEqual((await call('GET', `/groups/${g}/members`, m.t)).body.waiting, []); assert.equal((await act(m, boss.id, 'remove')).status, 403);
  // Ablehnen: erst nach sieben Tagen wieder anfragen
  await joined(x, g); assert.equal((await act(boss, x.id, 'decline')).status, 200); assert.equal((await call('POST', `/groups/${g}/join`, x.t, {})).body.error, 'too_soon');
  run('UPDATE community_members SET decided_at = decided_at - ? WHERE user_id = ?', 8 * 86400_000, x.id); assert.equal(await joined(x, g), 'pending');
  // Zweiter Admin: gegenseitig unantastbar, selbst zurücktreten geht
  assert.equal((await act(boss, m.id, 'admin')).status, 200); assert.equal((await act(m, boss.id, 'remove')).status, 403); assert.equal((await act(m, boss.id, 'member')).status, 403); assert.equal((await act(m, m.id, 'member')).status, 200);
  // Fremden Beitrag löschen nur mit Grund, den sieht die Person
  const pid = (await write(m, 'Verkaufe alles sofort', g, 'general')).body.id; assert.equal((await call('POST', `/group-posts/${pid}/delete`, boss.t, {})).status, 400);
  assert.equal((await call('POST', `/group-posts/${pid}/delete`, boss.t, { reason: 'Das ist Werbung' })).status, 200); assert.match(notes(m.id).at(-1)!.body, /Das ist Werbung\./);
  // Entfernt: auch in einer offenen Gruppe nur noch auf Anfrage
  await call('POST', `/staff/groups/${g}`, 'team', { join: 'open' }); assert.equal((await act(boss, m.id, 'remove')).status, 200); assert.equal((await call('GET', `/groups/${g}`, m.t)).body.state, null);
  assert.equal((await call('POST', `/groups/${g}/leave`, m.t, {})).status, 200); assert.equal((await call('POST', `/groups/${g}/join`, m.t, {})).body.error, 'too_soon'); // Austreten umgeht die Sperre nicht
  run('UPDATE community_members SET decided_at = decided_at - ? WHERE user_id = ?', 8 * 86400_000, m.id); assert.equal(await joined(m, g), 'pending');
});

test('Melden: Konsole sieht den Text, löscht mit Grund, Melder bekommt Bescheid', async () => {
  const a = await user('Hans'), b = await user('Ida'), g = 'kranichstein'; await joined(a, g); await joined(b, g);
  const pid = (await write(a, 'Fahre für Geld überall hin', g, 'ride')).body.id; await call('POST', `/group-posts/${pid}/replies`, a.t, { text: 'Meldet euch' });
  assert.equal((await call('POST', `/group-posts/${pid}/report`, a.t, { reason: 'rules' })).status, 400); assert.equal((await call('POST', `/group-posts/${pid}/report`, b.t, { reason: 'gibtsnicht' })).status, 400);
  assert.equal((await call('POST', `/group-posts/${pid}/report`, b.t, { reason: 'no_trade' })).status, 200); assert.equal((await call('POST', `/group-posts/${pid}/report`, b.t, { reason: 'no_trade' })).body.duplicate, true);
  const rid = (await call('GET', `/group-posts/${pid}`, b.t)).body.answers[0].id; assert.equal((await call('POST', `/group-replies/${rid}/report`, b.t, { reason: 'other', details: 'komisch' })).status, 200);
  assert.equal((await call('GET', '/staff/groups', b.t)).status, 403);
  const d = (await call('GET', '/staff/groups', 'team')).body, rep = d.reports.find((r: any) => r.id === pid); assert.equal(rep.text, 'Fahre für Geld überall hin'); assert.match(rep.reports[0].details, /Hans Muster/); assert.equal(rep.group, 'Kranichstein');
  assert.ok((await call('GET', '/staff/overview', 'team')).body.market.groups >= 2);
  assert.equal((await call('POST', `/staff/group-reports/groupreply/${rid}/close`, 'team', { status: 'dismissed' })).status, 200); assert.match(notes(b.id).at(-1)!.body, /keinen Verstoß/);
  assert.equal((await call('POST', `/staff/group-reports/grouppost/${pid}/close`, 'team', { remove: true })).status, 400);
  assert.equal((await call('POST', `/staff/group-reports/grouppost/${pid}/close`, 'team', { remove: true, reason: 'Bezahlte Fahrten sind hier nicht erlaubt' })).status, 200);
  assert.equal((await call('GET', `/group-posts/${pid}`, a.t)).status, 404); assert.match(notes(a.id).at(-1)!.body, /Bezahlte Fahrten/); assert.match(notes(b.id).at(-1)!.body, /Maßnahmen/);
  assert.equal((await call('GET', '/staff/groups', 'team')).body.reports.length, 0);
});

test('Team legt Gruppen an und blendet sie aus', async () => {
  const a = await user('Jana'), make = (b: any) => call('POST', '/staff/groups', 'team', b);
  // Anfrage in einer Gruppe ohne Admin zählt für das Team, mit Admin nicht mehr
  const todo = async () => (await call('GET', '/staff/overview', 'team')).body.market.groups as number, g = 'hochschule-darmstadt', boss = await user('Olga'), before = await todo();
  await joined(boss, g); await call('POST', `/staff/groups/${g}`, 'team', { join: 'request' }); assert.equal(await joined(a, g), 'pending'); assert.equal(await todo(), before + 1);
  await call('POST', `/staff/groups/${g}/members/${boss.id}`, 'team', { action: 'admin' }); assert.equal(await todo(), before);
  assert.equal((await make({ name: 'Griesheim', about: 'kurz' })).status, 400); assert.equal((await make({ name: 'Griesheim', about: 'Für alle aus Griesheim.' })).body.id, 'griesheim'); assert.equal((await make({ name: 'Griesheim', about: 'Für alle aus Griesheim.' })).body.id, 'griesheim-2');
  await call('POST', '/staff/groups/griesheim-2', 'team', { hidden: true }); const ids = (await call('GET', '/groups', a.t)).body.groups.map((g: any) => g.id); assert.ok(ids.includes('griesheim')); assert.ok(!ids.includes('griesheim-2')); assert.equal((await call('GET', '/groups/griesheim-2', a.t)).status, 404);
});

test('Gesperrt, gelöscht, Auskunft, Aufräumen', async () => {
  const a = await user('Klara'), b = await user('Leo'), g = 'tu-darmstadt'; await joined(a, g); await joined(b, g);
  const pid = (await write(a, 'Suche Mitfahrt nach Frankfurt', g, 'ride')).body.id; await call('POST', `/group-posts/${pid}/replies`, b.t, { text: 'Ich fahre am Freitag' });
  const my = (await call('GET', '/me/export', b.t)).body; assert.match(JSON.stringify(my), /Ich fahre am Freitag/); assert.match(JSON.stringify(my), /TU Darmstadt/);
  run('UPDATE users SET blocked_at = 1 WHERE id = ?', a.id); let v = (await call('GET', `/groups/${g}`, b.t)).body; assert.deepEqual([v.posts.length, v.members], [0, 1]); assert.equal((await call('GET', `/group-posts/${pid}`, b.t)).status, 404);
  run('UPDATE users SET blocked_at = NULL WHERE id = ?', a.id);
  assert.equal((await call('DELETE', '/me', b.t, { password: 'Sicher!Passwort1' })).status, 200); for (const t of ['community_members', 'community_consents']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE user_id = ?`, b.id)!.n, 0); assert.equal(one('SELECT COUNT(*) n FROM community_replies WHERE author_id = ?', b.id)!.n, 0);
  assert.equal(cleanupGroups(Date.now() + 89 * 86400_000), 0); assert.ok(cleanupGroups(Date.now() + 91 * 86400_000) >= 1); assert.equal(one('SELECT 1 FROM community_posts WHERE id = ?', pid), undefined);
  v = (await call('GET', `/groups/${g}`, a.t)).body; assert.equal(v.members, 1);
});

test('Nicht für Geschäftskonten; ausgeschaltet gibt es nichts zu sehen, das Team kann vorbereiten', async () => {
  const shop = await user('Mona', 'shop'), a = await user('Nils'); assert.equal((await call('GET', '/groups', shop.t)).body.error, 'shop_account');
  assert.equal((await call('GET', '/meta')).body.groups, true); (config as any).groups = false;
  assert.equal((await call('GET', '/meta')).body.groups, false); assert.equal((await call('GET', '/groups', a.t)).status, 404); assert.equal((await call('POST', '/groups/darmstadt/join', a.t, { adult: true })).status, 404); assert.equal((await call('GET', '/staff/groups', 'team')).body.live, false);
  (config as any).groups = true;
});
