/* KI-Hilfe, Kern: nichts Privates geht hinaus, nur erlaubte Werte kommen zurück, Fehler werfen nie */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AI_URL, MAX_TEXT, clean, costMicros, maskPrivate, suggest } from '../src/assistant.ts';

const days = ['2027-01-04', '2027-01-05'], base = { today: '2027-01-04', days, key: 'test' };
const reply = (content: unknown, status = 200) => { const sent: { url: string; body: any }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => { sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ usage: { prompt_tokens: 400, completion_tokens: 50 }, choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }), { status }); }) as unknown as typeof fetch;
  return { sent, fetcher }; };

test('Adressen, Nummern, E-Mails und Namen werden entfernt', () => {
  for (const [text, secret] of [['Sofa aus der Rheinstraße 12 holen', 'Rheinstra'], ['Sofa aus der Rheinstrasse fünf', 'fünf'], ['Abholen Heidelberger Straße 103a in 64285 Darmstadt', '103'], ['Heidelberger Str. 7', 'Heidelberger'],
    ['Am Karlshof 4 abholen', 'Karlshof'], ['Kiesweg 9', 'Kiesweg'], ['PLZ 6 4 2 8 5', '6 4 2'], ['Ruf an 0151 23456789', '2345'], ['Nummer +49 (0)151 / 234 567 89', '234'], ['Mail lea.muster@example.org', 'lea'], ['lea (at) example.org', 'example'],
    ['IBAN DE89 3704 0044 0532 0130 00', '3704'], ['Karton für Lea Muster', 'Lea'], ['Musters Schrank', 'Muster'], ['https://example.org/anzeige/1', 'anzeige/1']] as const)
    assert.ok(!maskPrivate(text, ['Lea Muster']).includes(secret), `${text} → ${maskPrivate(text, ['Lea Muster'])}`);
});
test('Normale Angaben bleiben stehen', () => {
  for (const t of ['Sofa, 3 Sitzer, morgen um 14 Uhr', '2 Umzugskartons und ein Fahrrad', 'Schrank 180 cm hoch, am Dienstag 10 Uhr', 'Waschmaschine in den 3. Stock, 2 Helfer', 'Umweg 2 km ist okay', 'am Montag gegen 10 Uhr'])
    assert.equal(maskPrivate(t, ['Lea Muster']), t);
});
test('Nur der EU-Server, gesendet wird nur der bereinigte Text', async () => {
  const r = reply({ title: 'Sofa', size: 'L', assembly: null, helpers: 1, day: '2027-01-05', slot: '14:00–16:00' });
  const out = await suggest({ ...base, text: 'Sofa von Lea aus der Rheinstraße 12, 64283, Tel 0151 23456789, morgen 14 Uhr', names: ['Lea Muster'], fetcher: r.fetcher });
  assert.deepEqual(out, { ok: true, suggestion: { title: 'Sofa', size: 'L', helpers: 1, day: '2027-01-05', slot: '14:00–16:00' }, input: 400, output: 50, costMicros: costMicros(400, 50) });
  assert.equal(r.sent[0].url, AI_URL); assert.ok(AI_URL.startsWith('https://api.eu.mistral.ai/'));
  const all = JSON.stringify(r.sent[0].body); for (const s of ['Lea', 'Rheinstra', '64283', '0151', '2345']) assert.ok(!all.includes(s), s);
});
test('Bleibt etwas Privates übrig, wird nicht gesendet; lange Texte werden gekürzt', async () => {
  const r = reply({});
  const hidden = await suggest({ ...base, text: 'meine Nummer null eins fünf eins zwei drei vier fünf sechs', fetcher: r.fetcher });
  assert.equal(hidden.ok, false); assert.equal(!hidden.ok && hidden.reason, 'private');
  assert.equal((await suggest({ ...base, text: '   ', fetcher: r.fetcher })).ok, false); assert.equal(r.sent.length, 0);
  await suggest({ ...base, text: 'Sofa '.repeat(500), fetcher: r.fetcher }); assert.ok(r.sent[0].body.messages[1].content.length <= MAX_TEXT);
});
test('Unerlaubte Werte und fremde Felder fallen weg', () => {
  assert.deepEqual(clean({ title: 'Ruf 0151 23456789 an', size: 'XXL', assembly: 'ja', helpers: 9, day: '2030-01-01', slot: '3 Uhr', price: 5, book: true }, days), {});
  assert.deepEqual(clean({ title: '[Adresse]', helpers: '1' }, days), {});
  for (const x of [null, 'Sofa', [], 5]) assert.deepEqual(clean(x, days), {});
});
test('Fehler, Zeitüberschreitung und Unsinn werfen nie', async () => {
  const reason = async (fetcher: typeof fetch) => { const r = await suggest({ ...base, text: 'Sofa', fetcher }); return r.ok ? 'ok' : r.reason; };
  assert.equal(await reason(reply({}, 500).fetcher), 'provider'); assert.equal(await reason(reply({}, 429).fetcher), 'provider');
  assert.equal(await reason(reply('kein JSON').fetcher), 'answer');
  assert.equal(await reason((async () => { throw new TypeError('offline'); }) as unknown as typeof fetch), 'provider');
  assert.equal(await reason((async () => { throw new DOMException('zu langsam', 'TimeoutError'); }) as unknown as typeof fetch), 'timeout');
});
test('Nur ai.ts benutzt den Kern, Buchung und Zahlung haben keinen KI-Pfad', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'ai.ts')) { const s = readFileSync(new URL(f, dir), 'utf8'); assert.ok(!/from '\.\/assistant\.ts'/.test(s), f); if (!['app.ts', 'privacy.ts'].includes(f)) assert.ok(!/from '\.\/ai\.ts'/.test(s), f); }
});
