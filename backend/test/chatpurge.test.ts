/* Gelöschte Chats: endgültig weg, sobald alle Beteiligten gelöscht haben; Nachweise und offene Meldungen bleiben (chatpurge.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.CONTACT_GATE = 'off';
const { buildApp } = await import('../src/app.ts');
const { one, run } = await import('../src/db.ts');
const { filePath } = await import('../src/files.ts');
const { KEEP_PROOF_DAYS, purgeChats } = await import('../src/chatpurge.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const app = await buildApp(), DAY = 86400_000;

async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
async function user(first: string, role = 'customer') {
  clearAllHits();
  const r = await call('POST', '/auth/register', undefined, { role, firstName: first, lastName: 'Muster', email: `c${++n}@test.de`, password: 'Sicher!Passwort1', phone: `0152 ${30000000 + n}`, acceptTerms: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return { t: r.body.token as string, id: r.body.user.id as string };
}
const write = (thread: string, from: string | null, body: string, at = Date.now() - 1000) => { const id = `m${++n}`; run('INSERT INTO messages (id, thread, sender_id, body, system, created_at) VALUES (?,?,?,?,0,?)', id, thread, from, body, at); return id; };
const left = (thread: string) => one('SELECT COUNT(*) n FROM messages WHERE thread = ?', thread)!.n as number;
const drop = async (u: { t: string }, thread: string) => assert.equal((await call('DELETE', `/threads/${encodeURIComponent(thread)}`, u.t)).status, 200);
const sees = async (u: { t: string }, thread: string) => (await call('GET', `/threads/${encodeURIComponent(thread)}/messages`, u.t)).body.length as number;
function person(a: { id: string }, b: { id: string }) {
  const [x, y] = [a.id, b.id].sort(), thread = `person:${x}:${y}`;
  run('INSERT INTO person_threads (thread, a_id, b_id, created_at, last_at) VALUES (?,?,?,?,?)', thread, x, y, Date.now(), Date.now()); return thread;
}

test('Privater Chat: bleibt für die andere Person, endgültig weg nach beiden, mit Foto', async () => {
  const a = await user('Ada'), b = await user('Bo'), thread = person(a, b), first = write(thread, a.id, 'Hallo'); write(thread, b.id, 'Na?');
  writeFileSync(filePath('foto-weg.jpg'), 'x'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', 'up-weg', a.id, 'foto-weg.jpg', 'image/jpeg', Date.now()); run('INSERT INTO message_images (message_id, upload_id) VALUES (?,?)', first, 'up-weg');
  await drop(a, thread); assert.equal(left(thread), 2); assert.equal(await sees(a, thread), 0); assert.equal(await sees(b, thread), 2);
  purgeChats(); assert.equal(left(thread), 2, 'die andere Person behält ihn');
  write(thread, b.id, 'Noch da?', Date.now() + 50); // erst nach dem Löschen von Ada
  await new Promise(r => setTimeout(r, 5));
  run('INSERT OR REPLACE INTO thread_hides (user_id, thread, hidden_at) VALUES (?,?,?)', b.id, thread, Date.now() + 60); purgeChats(Date.now() + 100);
  assert.equal(left(thread), 1, 'nur was beide gelöscht haben'); assert.ok(!existsSync(filePath('foto-weg.jpg'))); assert.ok(!one("SELECT 1 FROM uploads WHERE id = 'up-weg'"));
  await new Promise(r => setTimeout(r, 80));
  await drop(a, thread); assert.equal(left(thread), 0);
});

test('Offene Meldung hält den Chat fest, danach wird er gelöscht', async () => {
  const a = await user('Cem'), b = await user('Dia'), thread = person(a, b); write(thread, b.id, 'Überweis mir erst Geld');
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/report`, a.t, { reason: 'fraud' })).status, 200);
  await drop(a, thread); await drop(b, thread); assert.equal(left(thread), 1);
  run("UPDATE reports SET status = 'dismissed'"); purgeChats(); assert.equal(left(thread), 0);
});

test('Auftrag: laufend und bis zur Frist als Nachweis, offener Fall länger; Support sofort, außer das Team ist dran', async () => {
  const a = await user('Eva'), d = await user('Finn', 'driver'), oid = 'o-purge', thread = `order:${oid}`;
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district, win_date, win_slot, status, driver_id, pickup_code, delivery_code, created_at)
    VALUES (?,?,'Regal','Möbel','M',0,'A 1','64283','Mitte','V','1','B 2','64283','Mitte','2026-12-20','10-12','in_transit',?,'1','2',?)`, oid, a.id, d.id, Date.now());
  write(thread, a.id, 'Bin da'); await drop(a, thread); await drop(d, thread); assert.equal(left(thread), 1);
  run("UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?", Date.now(), oid);
  purgeChats(Date.now() + (KEEP_PROOF_DAYS - 1) * DAY); assert.equal(left(thread), 1);
  run("INSERT INTO cases (id, user_id, order_id, type, description, step, created_at, updated_at) VALUES ('k1', ?, ?, 'Schaden', 'x', 1, 1, 1)", a.id, oid);
  purgeChats(Date.now() + (KEEP_PROOF_DAYS + 1) * DAY); assert.equal(left(thread), 1, 'offener Fall');
  const sup = `support:${a.id}`; await drop(a, sup); assert.ok(left(sup) > 0, 'offener Fall hält auch den Support-Chat');
  run("UPDATE cases SET step = 4 WHERE id = 'k1'");
  purgeChats(Date.now() + (KEEP_PROOF_DAYS + 1) * DAY); assert.equal(left(thread), 0); assert.equal(left(sup), 0);
  write(sup, null, 'Hier ist das Team', Date.now() - 10); await drop(a, sup); assert.equal(left(sup), 1, 'Mitarbeiter schreibt gerade');
  // Nichts gelöscht → nichts verschwindet, egal wie alt
  const s2 = `support:${d.id}`, before = left(s2); purgeChats(Date.now() + 5000 * DAY); assert.equal(left(s2), before);
});

test('Kaufchat: nach der Frist, Anfrage ohne Kauf sofort; gelöschtes Konto zählt mit', async () => {
  const s = await user('Gül'), b = await user('Hans'), c = await user('Ina');
  run("INSERT INTO items (id, seller_id, title, description, category, condition, price_cents, price_type, size, zip, status, created_at, updated_at) SELECT 'i1', ?, 'Lampe', '', 'Sonstiges', 'gut', 500, 'fixed', 'S', '64283', 'active', 1, 1", s.id);
  const mk = (u: string) => { const t = `item:i1:${u}`; run('INSERT INTO item_threads (thread, item_id, buyer_id, seller_id, created_at, last_at) VALUES (?,?,?,?,1,1)', t, 'i1', u, s.id); write(t, u, 'Noch da?'); return t; };
  const t1 = mk(b.id), t2 = mk(c.id);
  run("INSERT INTO purchases (id, item_id, buyer_id, seller_id, price_cents, handover, status, created_at, accepted_at, completed_at) VALUES ('p1','i1',?,?,500,'pickup','completed',1,?,?)", b.id, s.id, Date.now(), Date.now());
  await drop(s, t1); await drop(b, t1); assert.equal(left(t1), 1); purgeChats(Date.now() + (KEEP_PROOF_DAYS + 1) * DAY); assert.equal(left(t1), 0);
  await drop(s, t2); assert.equal(left(t2), 1); assert.equal((await call('DELETE', '/me', c.t)).status, 200); purgeChats(); assert.equal(left(t2), 0);
});
