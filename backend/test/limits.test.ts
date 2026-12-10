/* Spam-Schutz: Nachrichten pro Minute, Support-Chat ausgenommen, Inserate/Kaufanfragen pro Tag */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD } = await import('./fixtures.ts');
const { run, one, id, now } = await import('../src/db.ts');
const { recordHit } = await import('../src/ratelimit.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
let n = 0;
async function user(first: string, last: string) {
  const k = ++n;
  const r = await call('POST', '/auth/register', undefined, { role: 'customer', email: `sp${k}@test.de`, password: TEST_PASSWORD, acceptTerms: true, firstName: first, lastName: last });
  const token = r.body.token as string;
  const c = await call('POST', '/me/phone/send-code', token, { phone: `0151 77${String(k).padStart(5, '0')}` }); await call('POST', '/me/phone/verify', token, { code: c.body.devCode });
  return { token, id: r.body.user.id as string };
}
const up = (uid: string) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, uid, `${u}.jpg`, 'image/jpeg', now()); return u; };
const sell = async (s: { token: string; id: string }, title: string, price: number) => (await call('POST', '/market/items', s.token, {
  title, description: 'Guter Zustand.', category: 'moebel', condition: 'good', priceType: 'fixed', price, zip: '64285', size: 'M', pickup: true, bringmove: true, imageIds: [up(s.id)] })).body;
const s = await user('Lena', 'Verk'), b = await user('Tom', 'Kauf');

test('Nachrichten: höchstens 20 pro Minute, Support-Chat ist ausgenommen', async () => {
  const it = await sell(s, 'Tischlampe', 15);
  const { thread } = (await call('POST', `/market/items/${it.id}/contact`, b.token)).body;
  for (let k = 0; k < 20; k++) assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, b.token, { body: `Nachricht ${k}` })).status, 200);
  const r = await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, b.token, { body: 'Eine zu viel' });
  assert.equal(r.status, 429); assert.match(r.body.message, /sehr schnell/);
  // Support bleibt erreichbar
  assert.equal((await call('POST', `/threads/${encodeURIComponent('support:' + b.id)}/messages`, b.token, { body: 'Hilfe bitte' })).status, 200);
  // nach einer Minute geht es weiter
  run('UPDATE rate_hits SET at = at - 61000');
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, b.token, { body: 'Weiter' })).status, 200);
});

test('Inserate: höchstens 30 neue pro Tag', async () => {
  run('DELETE FROM rate_hits');
  // Zähler direkt vorbelegen statt 30 Inserate anzulegen
  for (let k = 0; k < 30; k++) recordHit('itemday:' + s.id);
  const r = await call('POST', '/market/items', s.token, { title: 'Noch ein Stuhl', description: 'Guter Zustand.', category: 'moebel', condition: 'good', priceType: 'fixed', price: 5, zip: '64285', size: 'S', pickup: true, bringmove: false, imageIds: [up(s.id)] });
  assert.equal(r.status, 429); assert.match(r.body.message, /sehr viele Inserate/);
});

test('Chat melden: Gesprächspartner wird mit seinen letzten Nachrichten gemeldet; Support-Chat nicht', async () => {
  run('DELETE FROM rate_hits');
  const it = await sell(s, 'Bilderrahmen', 8);
  const { thread } = (await call('POST', `/market/items/${it.id}/contact`, b.token)).body;
  await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, b.token, { body: 'Hallo, noch da?' });
  await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, s.token, { body: 'Ja! Zahl bitte vorab per Link: bezahl-schnell.example' });
  const url = `/threads/${encodeURIComponent(thread)}/report`;
  assert.equal((await call('POST', url, b.token, { reason: 'quatsch' })).status, 400);
  assert.equal((await call('POST', url, b.token, { reason: 'fraud', details: 'Will Vorkasse.' })).status, 200);
  const r = one(`SELECT * FROM reports WHERE target_type = 'user' AND target_id = ? ORDER BY created_at DESC`, s.id)!;
  assert.equal(r.reporter_id, b.id); assert.equal(r.reason, 'fraud');
  assert.match(r.details, /Will Vorkasse\./); assert.match(r.details, /bezahl-schnell\.example/); assert.doesNotMatch(r.details, /Hallo, noch da/, 'nur Nachrichten des Gemeldeten');
  assert.equal((await call('POST', url, b.token, { reason: 'fraud' })).body.duplicate, true);
  assert.equal((await call('POST', `/threads/${encodeURIComponent('support:' + b.id)}/report`, b.token, { reason: 'other' })).status, 400);
  const x = await user('Xena', 'Fremd');
  assert.equal((await call('POST', url, x.token, { reason: 'fraud' })).status, 404, 'Fremde können nicht melden');
});
