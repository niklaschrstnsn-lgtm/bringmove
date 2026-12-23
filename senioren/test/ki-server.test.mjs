/* Prüft die KI-Anbindung ohne Netz und ohne Kosten: Statt Anthropic antwortet eine Attrappe.
 * Getestet wird, was der Server mit den Antworten macht (Schema, Prüfung, Fehler, Grenzen). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';
import { buildMessages, cleanAnswer, SCHEMA, SYSTEM, MODEL, kiAvailable } from '../ki.mjs';

const ANSWER = { reply: 'Gern. Brauchen Sie Hilfe beim Tragen?', suggestions: ['Ja', 'Nein'], action: 'fill_transport', art: 'moebel', size: 'mittel', help: '', montage_art: '', day: '', time: '', from_street: '', from_zip: '', from_city: '', to_street: '', to_zip: '', to_city: '', market_query: '', order_nr: '' };

function fakeClient(reply) {
  const calls = [];
  return { calls, beta: { messages: { async create(params) { calls.push(params); return typeof reply === 'function' ? reply(params) : reply; } } } };
}
const ok = data => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(data) }] });
const silent = { warn() {} };

async function withServer(opts, fn) {
  const srv = createServer({ log: silent, ...opts });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { await fn(base); } finally { srv.close(); }
}
const post = (base, body) => fetch(base + '/api/assistent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('ohne Zugangsdaten: Status „keine KI“, Anfragen werden abgelehnt', async () => {
  await withServer({ env: {} }, async base => {
    assert.deepEqual(await (await fetch(base + '/api/assistent/status')).json(), { ki: false, model: '' });
    assert.equal((await post(base, { text: 'Hallo' })).status, 503);
  });
});

test('Zugang wird nur aus Umgebung erkannt, SENIOREN_KI=aus schaltet ab', () => {
  assert.equal(kiAvailable({}), false);
  assert.equal(kiAvailable({ ANTHROPIC_API_KEY: 'x' }), true);
  assert.equal(kiAvailable({ SENIOREN_KI: 'an' }), true);
  assert.equal(kiAvailable({ ANTHROPIC_API_KEY: 'x', SENIOREN_KI: 'aus' }), false);
});

test('Anfrage an Claude: Modell, Rückfall, feste JSON-Form, Regeln im System-Prompt', async () => {
  const client = fakeClient(ok(ANSWER));
  await withServer({ env: { SENIOREN_KI: 'an' }, client }, async base => {
    const res = await post(base, { text: 'Ich möchte einen Schrank transportieren lassen.', history: [], kontext: { gebuehren: { service: '2,99 €' } } });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), ANSWER);
  });
  const p = client.calls[0];
  assert.equal(p.model, MODEL);
  assert.equal(MODEL, 'claude-opus-5-6');
  assert.deepEqual(p.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(p.fallbacks, 'default');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.equal(p.output_config.format.schema, SCHEMA);
  assert.equal(p.thinking, undefined);
  assert.match(p.system, /buchst, bestellst, bezahlst und stornierst nie/);
  assert.match(p.system, /Erfinde keine Zahlen/);
  assert.match(p.messages.at(-1).content, /KONTEXT[\s\S]*2,99 €[\s\S]*Schrank/);
});

test('Schema ist streng: alle Felder Pflicht, keine Zusatzfelder', () => {
  assert.equal(SCHEMA.additionalProperties, false);
  assert.deepEqual([...SCHEMA.required].sort(), Object.keys(SCHEMA.properties).sort());
  assert.ok(!SCHEMA.properties.action.enum.some(a => /book|pay|buch|zahl/i.test(a)), 'keine Aktion zum Buchen oder Bezahlen');
});

test('Ablehnung, abgebrochene oder kaputte Antworten → 502, App nutzt dann die einfache Hilfe', async () => {
  for (const reply of [
    { stop_reason: 'refusal', content: [] },
    { stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: '{"reply":' }] },
    { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"reply":"Gern' }] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'kein JSON' }] },
    ok({ ...ANSWER, reply: '' }),
  ]) {
    await withServer({ env: { SENIOREN_KI: 'an' }, client: fakeClient(reply) }, async base => {
      const res = await post(base, { text: 'Hallo' });
      assert.equal(res.status, 502, JSON.stringify(reply).slice(0, 60));
      assert.deepEqual(await res.json(), { error: 'ki_failed' });
    });
  }
});

test('Fehler von Anthropic werden abgefangen, ohne Inhalte zu protokollieren', async () => {
  const logs = [];
  const client = fakeClient(() => { throw new Error('Netzwerk weg'); });
  await withServer({ env: { SENIOREN_KI: 'an' }, client, log: { warn: m => logs.push(m) } }, async base => {
    assert.equal((await post(base, { text: 'Meine geheime Frage' })).status, 502);
  });
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes('geheime'));
});

test('cleanAnswer verwirft Unbekanntes: falsche Aktionen, Postleitzahlen, Zusatzfelder', () => {
  const c = cleanAnswer({ ...ANSWER, action: 'book_now', size: 'riesig', from_zip: '123', to_zip: '64283', extra: 'x', suggestions: ['a', 'b', 'c', 'd'] });
  assert.equal(c.action, 'none');
  assert.equal(c.size, '');
  assert.equal(c.from_zip, '');
  assert.equal(c.to_zip, '64283');
  assert.equal(c.extra, undefined);
  assert.equal(c.suggestions.length, 3);
});

test('Gesprächsverlauf: beginnt mit Nutzer, wechselt ab, Kontext nur in der letzten Nachricht', () => {
  const m = buildMessages([{ role: 'assistant', text: 'Guten Tag' }, { role: 'user', text: 'A' }, { role: 'user', text: 'B' }, { role: 'assistant', text: 'C' }], 'D', { x: 1 });
  assert.equal(m[0].role, 'user');
  assert.equal(m[0].content, 'A\nB');
  assert.equal(m[1].role, 'assistant');
  assert.equal(m.at(-1).role, 'user');
  assert.match(m.at(-1).content, /KONTEXT[\s\S]*"x":1[\s\S]*D$/);
  assert.ok(!m[0].content.includes('KONTEXT'));
});

test('Grenzen: zu große Anfrage, kaputtes JSON, leerer Text, Drosselung', async () => {
  await withServer({ env: { SENIOREN_KI: 'an' }, client: fakeClient(ok(ANSWER)) }, async base => {
    assert.equal((await post(base, { text: 'x'.repeat(40_000) })).status, 413);
    assert.equal((await post(base, '{kaputt')).status, 400);
    assert.equal((await post(base, { text: '  ' })).status, 400);
    const codes = [];
    for (let i = 0; i < 22; i++) codes.push((await post(base, { text: 'Hallo' })).status);
    assert.ok(codes.includes(429), 'nach 20 Fragen pro Minute wird gebremst');
  });
});

test('Server liefert nur die Dateien der Demo aus', async () => {
  await withServer({ env: {} }, async base => {
    assert.equal((await fetch(base + '/')).status, 200);
    assert.equal((await fetch(base + '/app.js')).status, 200);
    for (const p of ['/server.mjs', '/ki.mjs', '/package.json', '/node_modules/@anthropic-ai/sdk/package.json', '/..%2Fpackage.json', '/test/pruefung.mjs'])
      assert.equal((await fetch(base + p)).status, 404, p);
    const h = (await fetch(base + '/')).headers;
    assert.match(h.get('content-security-policy'), /connect-src 'self'/);
    assert.match(h.get('permissions-policy'), /microphone=\(self\)/);
  });
});

test('System-Prompt verlangt Sie-Form und kurze Antworten', () => {
  assert.match(SYSTEM, /Immer mit „Sie“/);
  assert.match(SYSTEM, /höchstens 3 kurze Sätze/);
});
