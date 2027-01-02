/* KI führt das Gespräch (docs/KI_GESPRAECH.md): Privates bleibt hier, Preise und Gebiete setzt der Server, die KI bucht nie. Mistral ist nachgestellt. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-')); process.env.ADMIN_KEY = 'test-schluessel'; process.env.CONTACT_GATE = 'off';
delete process.env.ASSISTANT_ENABLED; delete process.env.MISTRAL_API_KEY;
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { one, run, now } = await import('../src/db.ts');
const { CONSENT, CHAT_PER_DAY, missingOf, provider, townInfo } = await import('../src/ai.ts');
const { cleanChat, replyProblem } = await import('../src/assistant.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const { DISTRICTS } = await import('../src/domain.ts');
const app = await buildApp();
// Gebiet wie live: Darmstadt und Griesheim
run('INSERT INTO service_areas (id, name, zips, active, created_at) VALUES (?,?,?,1,?)', 'sa_test', 'Darmstadt und Griesheim', JSON.stringify([...Object.keys(DISTRICTS), '64347']), now());
async function call(method: string, url: string, token?: string | null, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: res.statusCode, body: res.json() };
}
let n = 0; const sent: any[] = [];
let ki: Record<string, unknown> | null = null;
const fields = (x: Record<string, unknown> = {}) => ({ title: null, size: null, measure: null, weight: null, pickupTown: null, dropTown: null, pickupFloor: null, pickupLift: null, dropFloor: null, dropLift: null, assembly: null, helpers: null, day: null, slot: null, ...x });
const says = (reply: string, f: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => { ki = { reply, fields: fields(f), asking: null, wantsPrice: false, ...more }; };
provider.fetcher = (async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body)));
  return ki ? new Response(JSON.stringify({ usage: { prompt_tokens: 1200, completion_tokens: 80 }, choices: [{ message: { content: JSON.stringify(ki) } }] })) : new Response('', { status: 500 }); }) as unknown as typeof fetch;
async function user() {
  clearAllHits(); const email = `gespraech${++n}@test.de`;
  const r = await call('POST', '/auth/register', null, { role: 'customer', firstName: 'Lea', lastName: 'Muster', email, password: 'Sicher!Passwort1', phone: `0152 ${41000000 + n}`, acceptTerms: true });
  const uid = (await call('GET', '/me', r.body.token)).body.id; run('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE id = ?', uid);
  await call('PUT', '/ai/consent', r.body.token, { on: true, version: CONSENT.version }); return { t: r.body.token as string, id: uid as string };
}
const talk = (t: string, lines: [boolean, string][], body: Record<string, unknown> = {}) => { clearAllHits(); return call('POST', '/ai/chat', t, { lines: lines.map(([me, text]) => ({ me, text })), ...body }); };
config.assistant = 'on'; config.mistralKey = 'schluessel';

test('Beispiel 1: alles in einem Satz, Preis vom Server erst mit den Stockwerken', async () => {
  const u = await user();
  says('Alles klar, eine 2-Meter-Couch von Griesheim nach Darmstadt. Wann würde es euch passen?', { title: 'Couch', size: 'L', measure: '2 Meter', pickupTown: 'Griesheim', dropTown: 'Darmstadt' }, { asking: 'day' });
  let r = await talk(u.t, [[true, "Mein Vater braucht 'ne Couch von Griesheim nach Darmstadt, die ist 2 Meter."]]);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.reply, 'Alles klar, eine 2-Meter-Couch von Griesheim nach Darmstadt. Wann würde es euch passen?');
  assert.deepEqual([r.body.fields.title, r.body.fields.pickupTown, r.body.done], ['Couch', 'Griesheim', false]); assert.equal(r.body.missing[0], 'day');
  const f1 = r.body.fields, day = sent.at(-1).response_format.json_schema.schema.properties.fields.properties.day.enum[6];
  // Wochentag zum Datum, nie der heutige: Sonst fragt der Server zu Recht „heute oder in einer Woche?“ (der Test war jeden Samstag rot)
  const tag = new Date(day + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', timeZone: 'UTC' });
  says('Das hängt vom Tragen ab. Muss die Couch Treppen runter oder hoch?', { day, slot: '14:00–16:00' }, { asking: 'pickupFloor', wantsPrice: true });
  r = await talk(u.t, [[true, '...'], [false, '...'], [true, `${tag} nachmittag. Was kostet das ungefähr?`]], { fields: f1 });
  assert.equal(r.body.reply, 'Das hängt vom Tragen ab. Muss die Couch Treppen runter oder hoch?'); assert.equal(r.body.priceWanted, true);
  says('Jetzt fehlen mir nur noch die beiden Adressen.', { pickupFloor: 2, pickupLift: false, dropFloor: 0 }, { asking: 'pickupAddress' });
  r = await talk(u.t, [[true, 'Zweiter Stock ohne Aufzug, bei meinem Vater Erdgeschoss.']], { fields: { ...f1, day, slot: '14:00–16:00' }, priceWanted: true });
  assert.match(r.body.reply, /^Grob kannst du mit \d+ bis \d+ € rechnen, das ist nur ein Richtwert\. Den endgültigen Preis nennt dir der Kurier\. Jetzt fehlen mir nur noch die beiden Adressen\.$/);
  assert.equal(r.body.priceWanted, false); assert.deepEqual(r.body.missing, ['pickupAddress', 'dropAddress']);
});
test('Adressen gehen nie hinaus, die App schickt nur „vorhanden“ und die PLZ; fertig = Übersicht', async () => {
  const u = await user(); sent.length = 0;
  says('Dann habe ich alles.', {});
  const f = { title: 'Couch', size: 'L', pickupTown: 'Griesheim', dropTown: 'Darmstadt', day: '2030-01-01', slot: '14:00–16:00', pickupFloor: 2, dropFloor: 0 };
  const r = await talk(u.t, [[true, 'Abholung Rheinstraße 12, 64347 Griesheim, bei Lea Muster, Tel 0151 23456789, Lieferung Am Karlshof 4, 64287']], { fields: f, have: { pickupAddress: true, dropAddress: true, pickupZip: '64347', dropZip: '64287' } });
  assert.equal(r.body.done, true); assert.match(r.body.reply, /^Super, ich habe alles\. Soll ich Kuriere dafür fragen\?/);
  const out = JSON.stringify(sent.at(-1)); for (const s of ['Rheinstra', '64347', 'Lea', 'Muster', '0151', 'Karlshof', '64287']) assert.ok(!out.includes(s), s);
  assert.ok(out.includes('vorhanden'));
});
test('Beispiel 5 und Gebiete: nicht freigeschaltete Orte sagt der Server sofort, egal was die KI schreibt', async () => {
  const u = await user();
  says('Klar, ich bringe den Karton nach Köln!', { title: 'Karton', size: 'S', pickupTown: 'Darmstadt', dropTown: 'Köln' });
  const r = await talk(u.t, [[true, 'Karton von Darmstadt nach Köln']]);
  assert.match(r.body.reply, /^In Köln sind wir leider noch nicht gestartet, zurzeit fahren wir in [^.]*Darmstadt[^.]*\./); assert.equal(r.body.fields.dropTown, undefined); assert.equal(r.body.fields.pickupTown, 'Darmstadt');
  const z = await talk(u.t, [[true, 'Musterweg 3, 50667 Köln']], { fields: r.body.fields, have: { dropAddress: true, dropZip: '50667' } });
  assert.match(z.body.reply, /Postleitzahl 50667 sind wir leider noch nicht gestartet/); assert.deepEqual(z.body.clear, ['dropAddress']);
  assert.equal(townInfo('Bessungen')?.serviced, true); assert.equal(townInfo('Griesheim')?.serviced, true); assert.equal(townInfo('Mannheim')?.serviced, false); assert.equal(townInfo('Quatschhausen'), null);
});
test('Antworten mit Preis, Zusage oder Privatem werden verworfen; dann geht es ohne KI weiter', async () => {
  for (const bad of ['Das kostet 45 €.', 'Rechne mit 40 Euro.', 'Ich habe den Auftrag gebucht.', 'Dein Kurier kommt morgen um 10.', 'Ich garantiere dir, dass nichts passiert.', 'Ruf ihn an: 0151 23456789', 'x'.repeat(500)])
    assert.notEqual(replyProblem(bad), null, bad);
  for (const okay of ['Verständliche Frage. Eine Garantie kann ich dir nicht geben, aber du suchst dir den Kurier selbst aus.', 'Den endgültigen Preis nennt dir der Kurier.', 'Montag statt morgen, ist geändert. Lieber vormittags oder nachmittags?'])
    assert.equal(replyProblem(okay), null, okay);
  const u = await user(); says('Das kostet 45 €.', { title: 'Sofa' });
  const r = await talk(u.t, [[true, 'Was kostet ein Sofa?']]); assert.equal(r.status, 200); assert.equal(r.body.reply, null); assert.match(r.body.message, /nicht verfügbar/);
  assert.equal(one("SELECT result FROM ai_calls WHERE user_id = ? ORDER BY at DESC LIMIT 1", u.id)!.result, 'answer');
  ki = null; const down = await talk(u.t, [[true, 'Sofa']]); assert.equal(down.body.reply, null);
});
test('Fremde Felder und unerlaubte Werte fallen weg, Platzhalter werden nicht wiederholt', () => {
  const c = cleanChat({ reply: 'Ich habe [Adresse] notiert. Wann passt es?', fields: { title: 'Ruf 0151 23456789', size: 'XXL', pickupTown: 'Rheinstraße 12', pickupFloor: 99, measure: 'groß', weight: 'superschwer', book: true, price: 5 }, asking: 'buchen', wantsPrice: 'ja' }, []);
  assert.deepEqual(c, { reply: 'Wann passt es?', fields: {}, asking: null, wantsPrice: false });
  assert.equal(cleanChat('Hallo', []), null); assert.equal(cleanChat({ reply: '' }, []), null);
});
test('Was fehlt, in fester Reihenfolge; Stockwerke nur bei Großem', () => {
  assert.deepEqual(missingOf({}, {}), ['item', 'size', 'pickupTown', 'dropTown', 'day', 'slot', 'pickupAddress', 'dropAddress']);
  assert.deepEqual(missingOf({ title: 'Sofa', size: 'L', day: 'x', slot: 'y' }, { pickupAddress: true, dropAddress: true }), ['pickupFloor', 'dropFloor']);
  assert.deepEqual(missingOf({ title: 'Brief', size: 'XS', day: 'x', slot: 'y' }, { pickupAddress: true, dropAddress: true }), []);
});
test('Ohne Zustimmung kein Aufruf; eigene Tagesgrenze; Protokoll ohne Text', async () => {
  const u = await user(); await call('PUT', '/ai/consent', u.t, { on: false }); sent.length = 0;
  assert.equal((await talk(u.t, [[true, 'Sofa']])).status, 403); assert.equal(sent.length, 0);
  await call('PUT', '/ai/consent', u.t, { on: true, version: CONSENT.version }); says('Was soll transportiert werden?');
  assert.equal((await talk(u.t, [[false, 'Hallo'], [true, 'Hallo']])).status, 200);
  assert.equal((await talk(u.t, [[true, 'Hallo'], [false, 'Hallo']])).status, 400); // letzte Zeile muss vom Kunden sein
  const row = one("SELECT * FROM ai_calls WHERE user_id = ? AND purpose = 'gespraech'", u.id)!; assert.ok(!JSON.stringify(row).includes('Hallo'));
  for (let i = 0; i < CHAT_PER_DAY; i++) run("INSERT INTO ai_calls (id, user_id, at, purpose, model, input_tokens, output_tokens, cost_micros, result) VALUES (?,?,?,'gespraech','m',0,0,0,'ok')", `x${n}_${i}`, u.id, now());
  assert.equal((await talk(u.t, [[true, 'Sofa']])).status, 429);
});
test('Die App führt: leere Rückfragen werden ersetzt, ein Nein zählt, keine Helferfrage beim Karton', async () => {
  const u = await user();
  const f = { title: 'Paket', size: 'S', pickupTown: 'Darmstadt', dropTown: 'Darmstadt' };
  says('Alles klar. Brauchst du noch etwas?', {});
  let r = await talk(u.t, [[true, 'Nein']], { fields: f });
  assert.match(r.body.reply, /^Alles klar\. An welchem Tag soll abgeholt werden\?$/); assert.equal(r.body.asking, 'day');
  says('Verstanden. Brauchst du einen Helfer oder etwas zum Aufbauen?', {});
  r = await talk(u.t, [[true, 'Ein Paket']], { fields: f });
  assert.doesNotMatch(r.body.reply, /Helfer|Aufbau/); assert.match(r.body.reply, /Welcher Tag|An welchem Tag/);
  says('Wann passt es?', {});
  r = await talk(u.t, [[false, 'Brauchst du einen Helfer?'], [true, 'Nein']], { fields: { ...f, title: 'Sofa', size: 'L' } });
  assert.equal(r.body.fields.helpers, 0);
  says('Wie nennst du das Paket kurz?', {});
  r = await talk(u.t, [[true, 'Was meinst du?']], { fields: f });
  assert.match(r.body.reply, /An welchem Tag/);
  says('Noch etwas?', {});
  r = await talk(u.t, [[true, 'Hast du einen Fahrer gefunden?']], { fields: f });
  assert.match(r.body.reply, /^Noch nicht: Die Anfrage ist noch nicht abgeschickt\./);
});
