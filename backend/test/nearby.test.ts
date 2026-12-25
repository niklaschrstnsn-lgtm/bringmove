/* „In deiner Nähe“ (nearby.ts): Punkte, Abwechslung, wer was sieht, Gründe, Ausblenden, keine Vorteile durch Werbung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { one, run, now, id } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { freshPoints, nearPoints, points, mix, RULES, cleanupNearby, nearbyExport } = await import('../src/nearby.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp(), DAY = 86400_000;
async function call(method: string, url: string, t?: string, payload?: any) { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: t ? { authorization: `Bearer ${t}` } : {} }); return { status: r.statusCode, body: r.json() }; }
let n = 0;
async function user(first: string, role = 'customer') {
  const r = await call('POST', '/auth/register', undefined, { role, email: `n${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${7000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); confirmContact(r.body.user.id); run('UPDATE users SET created_at = ? WHERE id = ?', now() - 5 * DAY, r.body.user.id); return { t: r.body.token as string, id: r.body.user.id as string };
}
/** Inserat direkt anlegen, damit Zeitpunkt und Ort feststehen */
function item(seller: string, title: string, zip: string, ago = 0) {
  const i = id('it'), t = now() - ago; run(`INSERT INTO items (id, seller_id, category, title, description, condition, price_cents, price_type, zip, size, status, created_at, updated_at, published_at, expires_at, search_text) VALUES (?,?,'moebel',?,'',?,1000,'fixed',?,'M','active',?,?,?,?,?)`, i, seller, title, 'good', zip, t, t, t, t + 60 * DAY, title.toLowerCase()); return i;
}
const list = async (u: { t: string }, q = 'zip=64285') => (await call('GET', `/nearby?${q}`, u.t)).body.items as any[];
const anna = await user('Anna'), ben = await user('Ben'), cem = await user('Cem'), dora = await user('Dora');

test('Punkte: neu, nah, passt, beliebt', () => {
  assert.equal(freshPoints(0), RULES.fresh); assert.equal(freshPoints(7 * DAY), 20); assert.equal(freshPoints(20 * DAY), 0);
  assert.deepEqual([0, 2, 5, 20, 21, null].map(nearPoints), [30, 30, 20, 10, 0, 0]);
  const e = { at: 0, km: 1, match: 'x', fans: 50 }; assert.equal(points(e, 0), 100); // beliebt ist gedeckelt
});

test('Abwechslung: höchstens zwei vom selben Absender hintereinander, solange es andere gibt', () => {
  const x = (author: string, kind = 'item') => ({ author, kind }), who = (l: { author: string }[]) => l.map(e => e.author).join('');
  assert.equal(who(mix([x('a'), x('a'), x('a'), x('b'), x('a')])), 'aabaa'); assert.equal(who(mix([x('a'), x('a'), x('a')])), 'aaa');
  assert.deepEqual(mix([x('a'), x('b'), x('c'), x('d'), x('e', 'post')]).map(e => e.kind), ['item', 'item', 'item', 'post', 'item']);
});

test('Reihenfolge, Gründe, Suchauftrag, Werbung ohne Vorteil', async () => {
  const far = item(anna.id, 'Regal Berlin', '10115'), near = item(ben.id, 'Stuhl nah', '64285'), old = item(cem.id, 'Tisch alt', '64285', 13 * DAY);
  assert.deepEqual((await list(dora)).map(e => e.id), [near, far, old].sort((a, b) => [near, far, old].indexOf(a) - [near, far, old].indexOf(b)));
  assert.equal((await list(dora))[0].reason, 'Ganz in deiner Nähe'); assert.equal((await list(dora)).find(e => e.id === far).reason, 'Gerade neu');
  run('UPDATE items SET top_until = ?, highlight_until = ?, bumped_at = ? WHERE id = ?', now() + DAY, now() + DAY, now(), old); assert.equal((await list(dora)).at(-1).id, old); // bezahlt bringt nichts
  run(`INSERT INTO saved_searches (id, user_id, name, query, notify, created_at, seen_at) VALUES ('ss1', ?, 'Regal', '{}', 0, ?, 0)`, dora.id, now()); run(`INSERT INTO saved_search_hits (search_id, item_id, created_at) VALUES ('ss1', ?, ?)`, far, now());
  assert.equal((await list(dora)).find(e => e.id === far).reason, 'Passt zu deinem Suchauftrag „Regal“');
  assert.deepEqual((await list(dora, 'zip=64285&sort=new')).map(e => e.at), (await list(dora, 'sort=new')).map(e => e.at).sort((a, b) => b - a));
  assert.ok(!(await list(ben)).some(e => e.id === near)); // eigenes steht nicht drin
  assert.ok(!('author' in (await list(dora))[0]) && !('fans' in (await list(dora))[0])); // nichts Internes nach außen
  assert.equal((await list(dora, 'zip=64285&market=0')).length, 0);
});

test('Beiträge nur aus eigenen Gruppen oder „in meiner Nähe“, nichts von Blockierten', async () => {
  for (const u of [anna, ben]) await call('POST', '/groups/bessungen/join', u.t, { adult: true });
  const write = async (over: any) => (await call('POST', '/groups/bessungen/posts', anna.t, { kind: 'gift', title: 'Schrank', text: 'Zu verschenken, gut erhalten.', ...over })).status;
  assert.equal(await write({ title: 'Nur Gruppe' }), 200); assert.equal(await write({ title: 'Für alle', near: true, place: 'Darmstadt-Bessungen' }), 200);
  const posts = async (u: { t: string }) => (await list(u)).filter(e => e.kind === 'post').map(e => e.title).sort();
  assert.deepEqual(await posts(ben), ['Für alle', 'Nur Gruppe']); assert.deepEqual(await posts(dora), ['Für alle']); assert.equal((await list(ben)).find(e => e.title === 'Nur Gruppe').reason, 'Aus deiner Gruppe „Bessungen“');
  assert.equal(typeof (await list(dora)).find(e => e.title === 'Für alle').km, 'number');
  run('INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)', dora.id, anna.id, now()); assert.ok(!(await list(dora)).some(e => e.title === 'Für alle' || e.title === 'Regal Berlin'));
});

test('Ausblenden nur für mich, rückgängig, Aufräumen, Schalter und Rechte', async () => {
  const e = (await list(dora))[0]; assert.equal((await call('POST', '/nearby/hide', dora.t, { key: e.key })).status, 200); assert.ok(!(await list(dora)).some(x => x.key === e.key)); assert.ok((await list(anna)).some(x => x.key === e.key)); assert.equal(nearbyExport(dora.id).length, 1);
  await call('POST', '/nearby/hide', dora.t, { key: e.key, undo: true }); assert.ok((await list(dora)).some(x => x.key === e.key)); assert.equal((await call('POST', '/nearby/hide', dora.t, { key: 'x' })).status, 400);
  await call('POST', '/nearby/hide', dora.t, { key: e.key }); cleanupNearby(now() + 61 * DAY); assert.equal(one('SELECT COUNT(*) n FROM nearby_hidden')!.n, 0);
  config.nearby = false; assert.equal((await call('GET', '/nearby', dora.t)).status, 404); config.nearby = true;
  config.market = false; assert.ok(!(await list(anna)).some(x => x.kind === 'item')); config.market = true;
  assert.equal((await call('GET', '/nearby')).status, 401); const shop = await user('Laden', 'shop'); assert.equal((await call('GET', '/nearby', shop.t)).status, 404);
});
