/* Community: private Nachrichten, Blockieren, „In meiner Nähe“, Zahlen im Profil (people.ts, groups.ts) */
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
const { KEEP_CHAT_DAYS, cleanupPeople } = await import('../src/people.ts');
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
const joined = async (u: { t: string }, g = 'bessungen') => { const r = await call('POST', `/groups/${g}/join`, u.t, { adult: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
const write = async (u: { t: string }, over: Record<string, unknown> = {}, g = 'bessungen') => { const r = await call('POST', `/groups/${g}/posts`, u.t, { kind: 'gift', title: 'Schreibtisch', text: 'Zu verschenken, gut erhalten.', ...over }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id as string; };
const url = (thread: string, what = 'messages') => `/threads/${encodeURIComponent(thread)}/${what}`;
const say = (u: { t: string }, thread: string, body: string, more = {}) => call('POST', url(thread), u.t, { body, ...more });
const chat = (u: { t: string }, to: { id: string }, more = {}) => call('POST', `/people/${to.id}/chat`, u.t, more);
async function photo(u: { t: string }) {
  const body = Buffer.concat([Buffer.from('--xx\r\nContent-Disposition: form-data; name="file"; filename="t.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, ++n]), Buffer.from('\r\n--xx--\r\n')]);
  const r = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${u.t}`, 'content-type': 'multipart/form-data; boundary=xx' } }); assert.equal(r.statusCode, 200, r.body);
  return r.json().id as string;
}

test('In meiner Nähe: Beitrag auch ohne Mitgliedschaft sichtbar, Antworten nicht', async () => {
  const anna = await user('Anna'), ben = await user('Ben'); await joined(anna);
  const near = await write(anna, { near: true, place: 'Darmstadt-Bessungen' }), secret = await write(anna, { title: 'Nur Gruppe' });
  await call('POST', `/group-posts/${near}/replies`, anna.t, { text: 'Noch da!' });
  const feed = (await call('GET', '/community/posts?feed=gift', ben.t)).body.posts;
  assert.deepEqual(feed.map((p: any) => [p.title, p.place, p.near, p.member, p.group.name]), [['Schreibtisch', 'Darmstadt-Bessungen', true, false, 'Bessungen']]);
  assert.equal((await call('GET', '/community/posts?feed=gift', anna.t)).body.posts.length, 2);
  assert.equal((await call('GET', '/community/posts?feed=gift&place=Griesheim', ben.t)).body.posts.length, 0);
  assert.equal((await call('GET', '/community/posts?feed=trade', ben.t)).body.posts.length, 0); assert.equal((await call('GET', '/community/posts?feed=x', ben.t)).status, 400);
  const open = (await call('GET', `/group-posts/${near}`, ben.t)).body; assert.equal(open.member, false); assert.equal(open.replies, 1); assert.deepEqual(open.answers, []);
  assert.equal((await call('GET', `/group-posts/${secret}`, ben.t)).status, 404);
  assert.equal((await call('POST', `/group-posts/${near}/replies`, ben.t, { text: 'Hallo zusammen' })).status, 404); assert.equal((await call('POST', `/group-posts/${near}/like`, ben.t, {})).status, 404);
  assert.equal((await call('POST', `/group-posts/${near}/report`, ben.t, { reason: 'other' })).status, 200);
  assert.equal((await call('POST', '/groups/bessungen/posts', anna.t, { kind: 'gift', text: 'Text hier', place: 'Rheinstr. 5' })).status, 400);
  assert.equal((await call('GET', '/community/posts?feed=mine', anna.t)).body.posts.length, 2);
  const me = (await call('GET', '/community/me', anna.t)).body; assert.deepEqual([me.posts, me.groups, me.likes], [2, 1, 0]); assert.ok(me.since > 0);
});

test('Privat schreiben: nur bei gemeinsamer Gruppe oder sichtbarem Beitrag, Kontaktdaten und Fotos erst nach der Antwort', async () => {
  const anna = await user('Anna'), ben = await user('Ben'), cora = await user('Cora'), dora = await user('Dora');
  await joined(anna, 'eberstadt'); const pid = await write(anna, { near: true }, 'eberstadt'), hidden = await write(anna, {}, 'eberstadt');
  assert.equal((await chat(ben, anna)).status, 403); assert.equal((await chat(ben, anna, { postId: hidden, adult: true })).status, 403);
  assert.equal((await chat(ben, anna, { postId: pid })).body.error, 'adult');
  const r = await chat(ben, anna, { postId: pid, adult: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); const th = r.body.thread as string;
  assert.equal((await chat(anna, ben)).body.thread, th); assert.equal((await chat(ben, ben)).status, 400);
  // Leere Unterhaltung taucht bei niemandem auf, Fremde kommen nicht hinein
  assert.ok(!(await call('GET', '/threads', anna.t)).body.some((t: any) => t.thread === th)); assert.equal((await call('GET', url(th), cora.t)).status, 404); assert.equal((await say(cora, th, 'Hallo')).status, 404);
  assert.equal((await call('GET', url(`person:${cora.id}:${dora.id}`), cora.t)).status, 404);
  assert.equal((await say(ben, th, 'Ruf an: 0151 23456789')).status, 400); assert.equal((await say(ben, th, 'Schau', { photoId: await photo(ben) })).status, 400);
  assert.equal((await say(ben, th, 'Ist der Schreibtisch noch da?')).status, 200);
  const list = (await call('GET', '/threads', anna.t)).body.find((t: any) => t.thread === th); assert.deepEqual([list.title, list.subtitle, list.unread, list.canWrite], ['Ben M.', 'Schreibtisch', 1, true]);
  assert.equal((await call('GET', url(th), ben.t)).body[0].read, false); await call('GET', url(th), anna.t); assert.equal((await call('GET', url(th), ben.t)).body[0].read, true);
  // Anna darf gleich alles schicken, Ben nach ihrer Antwort; Bankdaten und Links nie
  assert.equal((await say(anna, th, 'Ja. Rheinstraße 12, zweiter Stock')).status, 200); assert.equal((await say(ben, th, 'Danke, meine Nummer ist 0151 23456789')).status, 200);
  assert.match((await say(ben, th, 'DE89 3704 0044 0532 0130 00')).body.message, /IBAN/); assert.equal((await say(anna, th, 'https://zahl-hier.example.com')).status, 400);
  const pic = await photo(ben); assert.equal((await say(ben, th, '', { photoId: pic })).status, 200); assert.equal((await say(anna, th, '', { photoId: pic })).status, 400);
  const last = (await call('GET', url(th), anna.t)).body.at(-1); assert.equal(last.body, 'Foto'); assert.ok(last.photo);
  const head = (await call('GET', url(th, 'replies'), ben.t)).body; assert.equal(head.replies, null); assert.deepEqual([head.person.name, head.person.online, head.person.blocked, head.person.about.postId], ['Anna M.', true, false, pid]);
  await call('PATCH', '/me', anna.t, { settings: { online: false } }); assert.equal((await call('GET', url(th, 'replies'), ben.t)).body.person.online, false);
  // Melden: Team bekommt die Nachrichten als Beleg
  assert.equal((await call('POST', url(th, 'report'), ben.t, { reason: 'offensive' })).status, 200); assert.match(one(`SELECT details FROM reports WHERE target_type = 'user' AND target_id = ?`, anna.id)!.details, /Rheinstra/);
  // Auskunft enthält Fotos und Blockierte
  await call('POST', `/people/${anna.id}/block`, ben.t, {}); const data = (await call('GET', '/me/export', ben.t)).body; assert.equal(data.gruppen.blockiert[0].person, 'Anna M.'); assert.equal(data.gruppen.fotosInNachrichten.length, 1);
});

test('Blockieren wirkt in beide Richtungen, Admins sehen weiter alles', async () => {
  const anna = await user('Anna'), ben = await user('Ben'), adm = await user('Adam'); for (const u of [anna, ben, adm]) await joined(u, 'arheilgen'); run(`UPDATE community_members SET role = 'admin' WHERE user_id = ?`, adm.id);
  const pa = await write(anna, { near: true }, 'arheilgen'), pb = await write(ben, {}, 'arheilgen'), th = (await chat(ben, anna)).body.thread; await call('POST', `/group-posts/${pa}/replies`, ben.t, { text: 'Ich nehme ihn' });
  await say(ben, th, 'Hallo Anna'); assert.equal((await call('POST', `/people/${ben.id}/block`, anna.t, {})).body.blocked, true);
  assert.equal((await say(ben, th, 'Hallo?')).status, 403); assert.equal((await say(anna, th, 'Tschüss')).status, 403); assert.equal((await chat(ben, anna)).status, 403);
  const posts = async (u: { t: string }) => (await call('GET', '/groups/arheilgen', u.t)).body.posts.map((p: any) => p.id).sort();
  assert.deepEqual(await posts(anna), [pa]); assert.deepEqual(await posts(ben), [pb]); assert.deepEqual(await posts(adm), [pa, pb].sort());
  assert.equal((await call('GET', `/group-posts/${pa}`, ben.t)).status, 404); assert.deepEqual((await call('GET', `/group-posts/${pa}`, anna.t)).body.answers, []); assert.equal((await call('GET', '/community/posts?feed=gift', ben.t)).body.posts.some((p: any) => p.id === pa), false);
  const head = async (u: { t: string }) => (await call('GET', url(th, 'replies'), u.t)).body.person; assert.deepEqual([(await head(anna)).blocked, (await head(anna)).canWrite], [true, false]); assert.deepEqual([(await head(ben)).blocked, (await head(ben)).canWrite, (await head(ben)).online], [false, false, false]);
  assert.deepEqual((await call('GET', '/blocks', anna.t)).body.map((b: any) => b.name), ['Ben M.']); assert.deepEqual((await call('GET', '/blocks', ben.t)).body, []);
  await call('POST', `/people/${ben.id}/block`, anna.t, { on: false }); assert.equal((await say(ben, th, 'Wieder da')).status, 200);
});

test('Aufräumen nach 180 Tagen, Kontolöschung nimmt Unterhaltungen und Fotos mit, Ausschalten sperrt', async () => {
  const anna = await user('Anna'), ben = await user('Ben'); await joined(anna, 'kranichstein'); await joined(ben, 'kranichstein');
  const th = (await chat(ben, anna)).body.thread; await say(ben, th, 'Hallo'); await say(anna, th, 'Hallo Ben'); const pic = await photo(ben); await say(ben, th, 'Schau mal', { photoId: pic });
  const file = filePath(one('SELECT file FROM uploads WHERE id = ?', pic)!.file); assert.ok(existsSync(file));
  assert.equal(cleanupPeople(), 0); config.groups = false; try { assert.equal((await say(ben, th, 'Noch da?')).status, 403); assert.equal((await chat(ben, anna)).status, 404); } finally { config.groups = true; }
  const other = await user('Carl'); await joined(other, 'kranichstein'); const t2 = (await chat(other, anna)).body.thread; await say(other, t2, 'Hi');
  assert.equal((await call('DELETE', '/me', ben.t, { password: 'Sicher!Passwort1' })).status, 200);
  assert.equal(all('SELECT id FROM messages WHERE thread = ?', th).length, 0); assert.ok(!existsSync(file)); assert.equal(one('SELECT 1 FROM person_threads WHERE thread = ?', th), undefined);
  assert.ok(cleanupPeople(Date.now() + (KEEP_CHAT_DAYS + 1) * 86400_000) >= 1); assert.equal(all('SELECT id FROM messages WHERE thread = ?', t2).length, 0);
});
