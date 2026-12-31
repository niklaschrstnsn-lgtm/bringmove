/* KI-Hilfe: Schalter, Zustimmung, Widerruf, Grenzen, Protokoll ohne Text, Löschen (Pflichttests aus docs/VERSCHMELZEN.md Schritt 5) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-')); process.env.ADMIN_KEY = 'test-schluessel'; process.env.CONTACT_GATE = 'off';
delete process.env.ASSISTANT_ENABLED; delete process.env.MISTRAL_API_KEY;
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { all, one, run, now } = await import('../src/db.ts');
const { CONSENT, PER_DAY, cleanupAi, provider } = await import('../src/ai.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const app = await buildApp();
async function call(method: string, url: string, token?: string | null, payload?: any) {
  const headers: Record<string, string> = token === 'team' ? { 'x-admin-key': 'test-schluessel' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers }); return { status: res.statusCode, body: res.json() };
}
let n = 0; const sent: string[] = [];
let answer: () => Promise<Response> = async () => { throw new Error('nicht gesetzt'); };
const good = async () => new Response(JSON.stringify({ usage: { prompt_tokens: 500, completion_tokens: 60 }, choices: [{ message: { content: JSON.stringify({ title: 'Sofa', size: 'L', helpers: null, preis: 5 }) } }] }));
provider.fetcher = (async (_url: string, init: RequestInit) => { sent.push(String(init.body)); return answer(); }) as unknown as typeof fetch;
async function user() {
  clearAllHits(); const email = `ki${++n}@test.de`;
  const r = await call('POST', '/auth/register', null, { role: 'customer', firstName: 'Lea', lastName: 'Muster', email, password: 'Sicher!Passwort1', phone: `0152 ${40000000 + n}`, acceptTerms: true });
  const uid = (await call('GET', '/me', r.body.token)).body.id; run('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE id = ?', uid); return { t: r.body.token as string, id: uid as string, email };
}
const on = (t: string) => call('PUT', '/ai/consent', t, { on: true, version: CONSENT.version }), ask = (t: string, text = 'Mein Sofa soll abgeholt werden') => { clearAllHits(); return call('POST', '/ai/request', t, { text }); };
const live = () => { config.assistant = 'on'; config.mistralKey = 'schluessel'; answer = good; sent.length = 0; };

test('Standard ist aus: 503, nichts in der App, kein Aufruf', async () => {
  const u = await user(); assert.equal(config.assistant, 'off');
  for (const set of [() => {}, () => { config.assistant = 'on'; }, () => { config.assistant = 'off'; config.mistralKey = 'schluessel'; }]) {
    set(); assert.equal((await call('GET', '/me', u.t)).body.ai, null); assert.equal((await ask(u.t)).status, 503); assert.equal((await on(u.t)).status, 503); }
  assert.equal(sent.length, 0); assert.equal(one('SELECT COUNT(*) n FROM ai_calls')!.n, 0);
});
test('Testbetrieb: nur freigegebene Konten mit bestätigter E-Mail', async () => {
  live(); config.assistant = 'test'; const a = await user(), b = await user(); config.aiPreviewEmails = [a.email];
  assert.equal((await call('GET', '/me', a.t)).body.ai.available, true); assert.equal((await ask(b.t)).status, 503);
  run('UPDATE users SET email_verified = 0 WHERE id = ?', a.id); assert.equal((await on(a.t)).status, 503); config.aiPreviewEmails = [];
});
test('Ohne Zustimmung kein Aufruf, Widerruf wirkt sofort und geht immer', async () => {
  live(); const u = await user();
  const no = await ask(u.t); assert.equal(no.status, 403); assert.ok(JSON.stringify(no.body).includes('ai_consent'), JSON.stringify(no.body)); assert.equal(sent.length, 0);
  assert.equal((await call('PUT', '/ai/consent', u.t, { on: true, version: 'alt' })).status, 409);
  assert.equal((await on(u.t)).body.state.on, true); await on(u.t); assert.equal(one('SELECT COUNT(*) n FROM ai_consents WHERE user_id = ?', u.id)!.n, 1);
  const r = await ask(u.t); assert.deepEqual(r.body, { suggestion: { title: 'Sofa', size: 'L' }, message: null }); assert.equal(sent.length, 1);
  config.assistant = 'off'; assert.equal((await call('GET', '/me', u.t)).body.ai.given, true); // ausschalten bleibt sichtbar
  assert.equal((await call('PUT', '/ai/consent', u.t, { on: false })).status, 200); live();
  assert.equal((await ask(u.t)).status, 403); assert.equal(sent.length, 0);
});
test('Neue Fassung des Textes: alte Zustimmung reicht nicht', async () => {
  live(); const u = await user(); await on(u.t); run("UPDATE ai_consents SET version = 'alt' WHERE user_id = ?", u.id);
  assert.equal((await ask(u.t)).status, 403); assert.deepEqual((await call('GET', '/me', u.t)).body.ai, { available: true, on: false, given: true, photo: false, photoOn: false });
});
test('Widerruf während des Aufrufs: Antwort wird verworfen', async () => {
  live(); const u = await user(); await on(u.t); answer = async () => { await call('PUT', '/ai/consent', u.t, { on: false }); return good(); };
  assert.equal((await ask(u.t)).status, 403);
});
test('Name und Adresse gehen nicht hinaus, im Protokoll steht kein Text', async () => {
  live(); const u = await user(); await on(u.t); await ask(u.t, 'Kleiderschrank von Lea Muster, Rheinstraße 12, 64283, 0151 23456789');
  for (const s of ['Lea', 'Muster', 'Rheinstra', '64283', '0151']) assert.ok(!sent[0].includes(s), s);
  const row = one('SELECT * FROM ai_calls WHERE user_id = ?', u.id)!; assert.equal(row.result, 'ok'); assert.equal(row.input_tokens, 500); assert.ok(row.cost_micros > 0);
  assert.ok(!JSON.stringify(row).includes('schrank'));
  sent.length = 0; const p = await ask(u.t, 'ruf an null eins fünf eins zwei drei vier fünf sechs'); assert.equal(p.body.suggestion, null); assert.match(p.body.message, /nicht gesendet/); assert.equal(sent.length, 0);
});
test('Ausfall: freundlicher Hinweis statt Fehler, Buchen geht ohne KI', async () => {
  live(); const u = await user(); await on(u.t);
  for (const bad of [async () => new Response('x', { status: 500 }), async () => { throw new TypeError('offline'); }, async () => { throw new DOMException('langsam', 'TimeoutError'); }]) { answer = bad; const r = await ask(u.t); assert.equal(r.status, 200); assert.equal(r.body.suggestion, null); assert.match(r.body.message, /selbst aus/); }
  assert.ok(one("SELECT cost_micros c FROM ai_calls WHERE user_id = ? AND result = 'timeout'", u.id)!.c > 0);
});
test('Grenzen: Konto je Tag, Budget im Monat, auch bei gleichzeitigen Anfragen', async () => {
  live(); const u = await user(); await on(u.t);
  for (let i = 0; i < PER_DAY; i++) run("INSERT INTO ai_calls VALUES (?,?,?,'anfrage','m',1,1,1,'ok')", `t${i}`, u.id, now() - 1000);
  assert.equal((await ask(u.t)).status, 429); run('DELETE FROM ai_calls');
  const before = config.aiMonthlyEuro; config.aiMonthlyEuro = 0.001; // reicht für genau einen vorgemerkten Aufruf
  answer = async () => { await new Promise(r => setTimeout(r, 40)); return good(); };
  const both = await Promise.all([ask(u.t), ask(u.t), ask(u.t)]); assert.deepEqual(both.map(r => r.status).sort(), [200, 503, 503]); assert.equal(sent.length, 1);
  config.aiMonthlyEuro = before;
  const s = (await call('GET', '/staff/ai', 'team')).body; assert.equal(s.limit, 10); assert.ok(s.spent > 0); assert.equal((await call('GET', '/staff/ai', u.t)).status >= 401, true);
});
test('Datenauskunft, Löschen nach 90 Tagen und mit dem Konto', async () => {
  live(); const u = await user(); await on(u.t); await ask(u.t); clearAllHits();
  const x = (await call('GET', '/me/export', u.t)).body.kiHilfe; assert.equal(x.zustimmungen.length, 1); assert.equal(x.nutzung.length, 1);
  run("INSERT INTO ai_calls VALUES ('alt',?,?,'anfrage','m',1,1,1,'ok')", u.id, now() - 91 * 86400_000); cleanupAi(); assert.equal(one("SELECT 1 FROM ai_calls WHERE id = 'alt'"), undefined);
  assert.equal((await call('DELETE', '/me', u.t)).status, 200);
  assert.equal(all('SELECT 1 FROM ai_consents WHERE user_id = ?', u.id).length + all('SELECT 1 FROM ai_calls WHERE user_id = ?', u.id).length, 0);
});

async function upload(token: string, purpose = '') {
  const b = 'x123', body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${b}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: `/api/uploads${purpose}`, payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${b}` } })).json().id as string;
}
test('Anzeige aus Foto: nur Testkonten, eigene Zustimmung, nur eigene öffentliche Fotos, keine Preise oder Kontaktdaten', async () => {
  const { PHOTO_CONSENT } = await import('../src/ai.ts');
  live(); const u = await user(), other = await user(), mine = await upload(u.t), doc = await upload(u.t, '?purpose=document'), foreign = await upload(other.t);
  const look = (imageId: string) => { clearAllHits(); return call('POST', '/ai/photo', u.t, { imageId }); }, allow = () => call('PUT', '/ai/photo-consent', u.t, { on: true, version: PHOTO_CONSENT.version });
  // Ohne AI_PHOTO nur Testkonten
  assert.equal((await look(mine)).status, 503); assert.equal((await allow()).status, 503); config.aiPreviewEmails = [u.email];
  assert.equal((await call('GET', '/me', u.t)).body.ai.photo, true);
  // Die Zustimmung zum Gespräch gilt nicht für Fotos und umgekehrt
  await on(u.t); assert.equal((await look(mine)).status, 403); assert.equal(sent.length, 0);
  assert.equal((await allow()).status, 200); let me = (await call('GET', '/me', u.t)).body.ai; assert.equal(me.on, true); assert.equal(me.photoOn, true);
  answer = async () => new Response(JSON.stringify({ usage: { prompt_tokens: 3000, completion_tokens: 80 }, choices: [{ message: { content: JSON.stringify({ title: 'Graues Sofa', description: 'Ein graues Sofa. Ruf an: 0151 23456789', category: 'gibtsnicht', price: 80 }) } }] }));
  const r = await look(mine); assert.deepEqual(r.body.idea, { title: 'Graues Sofa', description: null, category: null });
  const req = JSON.parse(sent[0]); assert.ok(req.messages[1].content[1].image_url.startsWith('data:image/jpeg;base64,'), 'Foto liegt bei');
  assert.ok(!sent[0].includes(u.email) && !sent[0].includes('Muster'), 'keine Angaben zum Konto');
  assert.equal((await look(doc)).status, 400); assert.equal((await look(foreign)).status, 400); assert.equal(sent.length, 1);
  assert.equal(one("SELECT result FROM ai_calls WHERE user_id = ? AND purpose = 'foto'", u.id)!.result, 'ok');
  // Zurücknehmen wirkt sofort; KI-Hilfe ausschalten nimmt auch die Fotos zurück
  await call('PUT', '/ai/photo-consent', u.t, { on: false }); assert.equal((await look(mine)).status, 403);
  me = (await call('GET', '/me', u.t)).body.ai; assert.equal(me.on, true); assert.equal(me.photoOn, false);
  await allow(); await call('PUT', '/ai/consent', u.t, { on: false }); assert.equal((await look(mine)).status, 403);
  config.aiPreviewEmails = [];
});

test('Foto im Chat: nur mit Zustimmung, nur Gegenstand und Größe, nichts wird gespeichert', async () => {
  const { PHOTO_CONSENT } = await import('../src/ai.ts');
  live(); const u = await user(); config.aiPreviewEmails = [u.email];
  const image = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`, send = (img: string) => { clearAllHits(); return call('POST', '/ai/photo-chat', u.t, { image: img }); };
  const files = () => one('SELECT COUNT(*) n FROM uploads')!.n;
  assert.equal((await send(image)).status, 403); assert.equal(sent.length, 0);
  await call('PUT', '/ai/photo-consent', u.t, { on: true, version: PHOTO_CONSENT.version });
  answer = async () => new Response(JSON.stringify({ usage: { prompt_tokens: 3000, completion_tokens: 30 }, choices: [{ message: { content: JSON.stringify({ title: 'Graues Sofa', size: 'XXL', adresse: 'Weg 1' }) } }] }));
  const before = files(); assert.deepEqual((await send(image)).body, { idea: { title: 'Graues Sofa', size: null }, message: null }); assert.equal(files(), before);
  assert.equal((await send('https://example.org/a.jpg')).status, 400); assert.equal(sent.length, 1);
  config.aiPreviewEmails = []; assert.equal((await send(image)).status, 503);
});
