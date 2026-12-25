// Support-Assistent ohne KI (supportbot.ts): Antworten mit echten Auftragsdaten, Übergabe an einen Mitarbeiter, Konsole
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { run, one, all, id, now } = await import('../src/db.ts');
const { berlinDate } = await import('../src/domain.ts');
const { createTestAccounts, testAccountId, TEST_PASSWORD } = await import('./fixtures.ts');
const { topicFromText } = await import('../src/supportbot.ts');
const { clearHits } = await import('../src/ratelimit.ts');

const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
const login = async (email: string, staff = false) => { const r = await call('POST', staff ? '/staff/login' : '/auth/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token as string; };
function order(customerId: string, driverId: string | null, status: string, title: string) {
  const oid = id('o');
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, pickup_code, delivery_code, created_at)
       VALUES (?,?,?, 'Möbel', 'M', 5000, 'Teststraße 1', '64285', 'Darmstadt-Bessungen', 'Verkäufer', '', 'Teststraße 2', '64283', 'Darmstadt-Mitte',
       ?, '10:00–12:00', ?, ?, 3000, '111111', '2222', ?)`, oid, customerId, title, berlinDate(), status, driverId, now());
  return oid;
}

test('Freitext wird ohne KI einem Thema zugeordnet', () => {
  assert.equal(topicFromText('Wo ist mein Kurier?', 'customer'), 'where');
  assert.equal(topicFromText('Ich will stornieren', 'customer'), 'cancel');
  assert.equal(topicFromText('Mein Sofa ist beschädigt', 'customer'), 'damage');
  assert.equal(topicFromText('Mir wurde doppelt abgebucht', 'customer'), 'payment_problem');
  assert.equal(topicFromText('Was kostet das?', 'customer'), 'payment');
  assert.equal(topicFromText('Ich wurde bedroht', 'driver'), 'safety');
  assert.equal(topicFromText('Kann ich mit einem Mitarbeiter sprechen?', 'customer'), 'human');
  assert.equal(topicFromText('Wann kommt meine Auszahlung?', 'driver'), 'payout');
  assert.equal(topicFromText('Wo ist mein Kurier?', 'driver'), 'ride'); // Kuriere haben „Meine Lieferfahrt“
  assert.equal(topicFromText('Blablabla', 'customer'), null);
});

test('Assistent antwortet mit echten Daten, übergibt an einen Mitarbeiter, Konsole sieht Thema und Dringlichkeit', async () => {
  createTestAccounts();
  const kundeId = testAccountId(0), fahrerId = testAccountId(1);
  const kunde = await login('kunde@test.de'), fahrer = await login('fahrer@test.de');
  assert.equal((await call('POST', '/support/assistant', undefined, {})).status, 401);

  // Begrüßung mit Themen je Rolle
  let r = await call('POST', '/support/assistant', kunde, {});
  assert.equal(r.status, 200); assert.match(r.body.text[0], /Hallo Kunde/);
  const labels = r.body.actions.map((a: any) => a.label);
  assert.ok(labels.includes('Wo ist mein Kurier?') && !labels.includes('Verdienst & Auszahlung'));
  r = await call('POST', '/support/assistant', fahrer, {});
  assert.ok(r.body.actions.some((a: any) => a.label === 'Verdienst & Auszahlung'));
  assert.equal((await call('POST', '/support/assistant', kunde, { topic: 'payout' })).status, 400); // Kurier-Thema für Kunden gesperrt

  // Ohne laufenden Auftrag
  r = await call('POST', '/support/assistant', kunde, { topic: 'where' });
  assert.match(r.body.text[0], /keinen laufenden Auftrag/);

  // Ein gebuchter Auftrag → Stand mit Kurier-Vorname und Zeitfenster, Stornieren kostenlos bis zur Abholung
  const o1 = order(kundeId, fahrerId, 'confirmed', 'Kommode');
  r = await call('POST', '/support/assistant', kunde, { text: 'Wann kommt mein Kurier?' });
  assert.equal(r.body.topic, 'where'); assert.match(r.body.text[0], /Fahrer holt „Kommode“ Heute zwischen 10:00–12:00 Uhr ab/);
  assert.deepEqual(r.body.actions[0], { label: 'Auftrag öffnen', kind: 'open', to: `/customer/order/${o1}` });
  r = await call('POST', '/support/assistant', kunde, { topic: 'cancel' });
  assert.match(r.body.text[0], /bis zur Abholung kostenlos stornieren/);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o1)!.status, 'confirmed'); // Assistent ändert nichts

  // Zwei Aufträge → erst wählen; unterwegs → Verfolgen; nach der Abholung kein Storno
  const o2 = order(kundeId, fahrerId, 'in_transit', 'Regal');
  r = await call('POST', '/support/assistant', kunde, { topic: 'where' });
  assert.equal(r.body.orders.length, 2); assert.equal(r.body.actions.length, 0);
  r = await call('POST', '/support/assistant', kunde, { topic: 'where', orderId: o2 });
  assert.match(r.body.text[0], /unterwegs zu dir/); assert.equal(r.body.actions[0].to, `/customer/track/${o2}`);
  r = await call('POST', '/support/assistant', kunde, { topic: 'cancel', orderId: o2 });
  assert.match(r.body.text[0], /keine Stornierung mehr möglich/); assert.equal(r.body.actions[0].kind, 'human');
  // Fremde Aufträge bleiben verborgen
  const fremd = order(fahrerId, null, 'open', 'Fremd');
  assert.equal((await call('POST', '/support/assistant', kunde, { topic: 'where', orderId: fremd })).status, 404);

  // Zahlung: 2,99 € (Testlauf mit 2 €), Hinweis auf Testzahlung; Kurier: Verdienst
  r = await call('POST', '/support/assistant', kunde, { topic: 'payment' });
  assert.match(r.body.text.join(' '), /Servicegebühr/); assert.match(r.body.text.join(' '), /Testzahlung/);
  r = await call('POST', '/support/assistant', fahrer, { topic: 'payout' });
  assert.match(r.body.text[0], /ausgezahlt werden kann: 0,00 €/);
  r = await call('POST', '/support/assistant', fahrer, { topic: 'verification' });
  assert.match(r.body.text[0], /geprüft und freigeschaltet/);

  // Unbekanntes → Themen + Mitarbeiter; Schaden/Gefahr → sofort Übergabe
  r = await call('POST', '/support/assistant', kunde, { text: 'Blablabla' });
  assert.equal(r.body.topic, 'unknown'); assert.equal(r.body.actions.at(-1).kind, 'human');
  r = await call('POST', '/support/assistant', kunde, { text: 'Das Regal ist kaputt angekommen' });
  assert.equal(r.body.topic, 'damage'); assert.equal(r.body.handover, true);
  r = await call('POST', '/support/assistant', kunde, { topic: 'safety' });
  assert.equal(r.body.urgent, true); assert.match(r.body.text[0], /110/);

  // Übergabe: Nachricht im Support-Chat, Hinweis vom System, Thema + Dringlichkeit in der Konsole
  r = await call('POST', '/support/handover', kunde, { topic: 'damage', orderId: o2, note: 'Eine Ecke ist abgebrochen.', steps: ['Wo ist mein Kurier?'] });
  assert.equal(r.status, 200); assert.equal(r.body.thread, `support:${kundeId}`); assert.equal(r.body.priority, 'high');
  const msgs = (await call('GET', '/threads/' + encodeURIComponent(r.body.thread) + '/messages', kunde)).body;
  const mine = msgs.find((m: any) => m.mine && /Mitarbeiter sprechen/.test(m.body));
  assert.match(mine.body, /Thema: Schaden oder Problem bei der Übergabe/); assert.match(mine.body, /Auftrag: Regal/); assert.match(mine.body, /Eine Ecke ist abgebrochen/);
  assert.ok(msgs.some((m: any) => m.system && /an unser Team weitergegeben/.test(m.body)));
  assert.equal((await call('POST', '/support/handover', kunde, { orderId: fremd })).status, 404);

  // Kurier meldet Gefahr → dringend, steht in der Konsole ganz oben
  r = await call('POST', '/support/handover', fahrer, { topic: 'safety', note: 'Ich wurde an der Tür bedroht.' });
  assert.equal(r.body.priority, 'urgent');
  createStaff({ email: 'team@test.de', password: TEST_PASSWORD, firstName: 'Tea', lastName: 'Team', role: 'support' });
  const team = await login('team@test.de', true);
  let list = (await call('GET', '/staff/chats', team)).body;
  assert.equal(list[0].userId, fahrerId); assert.equal(list[0].handover.priority, 'urgent');
  assert.equal(list[1].handover.topicLabel, 'Schaden oder Problem bei der Übergabe'); assert.equal(list[1].handover.orderId, o2);
  assert.equal((await call('GET', `/staff/chats/${kundeId}`, team)).body.handover.priority, 'high');

  // Antwort eines Mitarbeiters = übernommen
  await call('POST', `/staff/chats/${kundeId}`, team, { body: 'Hallo, das klären wir. Schick uns bitte ein Foto.' });
  list = (await call('GET', '/staff/chats', team)).body;
  assert.equal(list.find((c: any) => c.userId === kundeId).handover, null);
  assert.ok(one('SELECT answered_at FROM support_handovers WHERE user_id = ?', kundeId)!.answered_at);

  // Datenauskunft enthält die Übergaben
  const exp = (await call('GET', '/me/export', kunde)).body;
  assert.equal(exp.supportUebergaben[0].thema, 'Schaden oder Problem bei der Übergabe');

  // Drosselung: höchstens 5 Übergaben pro Stunde
  for (let i = 0; i < 4; i++) assert.equal((await call('POST', '/support/handover', kunde, { topic: 'other' })).status, 200);
  assert.equal((await call('POST', '/support/handover', kunde, { topic: 'other' })).status, 429);
  assert.equal(all(`SELECT 1 FROM support_handovers WHERE user_id = ? AND answered_at IS NULL`, kundeId).length, 1); // nur die neueste ist offen
});

test('Freitext: typische Sätze je Rolle; angetippter Vorschlag wird genau erkannt', () => {
  const cases: [string, string, string | null][] = [
    ['customer', 'Hallo', 'start'], ['customer', 'Hi, ich brauche Hilfe', 'start'], ['customer', 'danke', 'thanks'],
    ['customer', 'Wo bleibt mein Kurier?', 'where'], ['customer', 'Der Kurier ist nicht erschienen', 'where'],
    ['customer', 'Ich bekomme keine Angebote', 'offers'], ['customer', 'Kann ich den Termin verschieben?', 'change'], ['customer', 'Ich habe die falsche Straße eingegeben', 'change'],
    ['customer', 'Ich möchte den Auftrag löschen', 'cancel'], ['customer', 'Ich will mein Konto löschen', 'delete'], ['customer', 'Muss ich bar zahlen?', 'payment'],
    ['customer', 'Der Fahrer will mehr Geld', 'payment_problem'], ['customer', 'Bin ich versichert?', 'insured'], ['customer', 'Darf ich Tiere transportieren?', 'items'],
    ['customer', 'Ich finde meinen Code nicht', 'code'], ['customer', 'Die App hängt', 'tech'], ['customer', 'Kurier war unfreundlich', 'rude'],
    ['customer', 'Kann ich meine Telefonnummer ändern?', 'account'], ['customer', 'Bitte rufen Sie mich an', 'human'], ['customer', 'Das hilft mir nicht', 'human'],
    ['driver', 'Kunde hat nicht bezahlt', 'unpaid'], ['driver', 'Mein Auto ist kaputt', 'cantdo'], ['customer', 'Meine Lampe ist kaputt', 'damage'],
    ['driver', 'Ich stehe im Stau', 'late'], ['driver', 'Kunde macht nicht auf', 'absent'], ['driver', 'Ich sehe keine Aufträge', 'nojobs'], ['driver', 'Wie viel darf ich privat verdienen?', 'private'],
    ['shop', 'Wie ändere ich meine Öffnungszeiten?', 'shop_hours'], ['shop', 'Was kostet das Abo?', 'shop_plan'],
    ['customer', 'Bezahlung & Gebühren', 'payment'], ['driver', 'Prüfung meines Kontos', 'verification'], ['customer', 'Quatschwort', null],
  ];
  for (const [role, text, want] of cases) assert.equal(topicFromText(text, role), want, `${role}: ${text}`);
});

test('Support-Chat: Assistent antwortet sofort, übergibt bei Bedarf und schweigt, solange ein Mensch dran ist', async () => {
  const email = 'chatkunde@test.de';
  const reg = await call('POST', '/auth/register', undefined, { role: 'customer', email, password: TEST_PASSWORD, firstName: 'Cleo', lastName: 'Chat', phone: '+49151' + String(now()).slice(-8), acceptTerms: true });
  assert.equal(reg.status, 200, JSON.stringify(reg.body));
  const tok = reg.body.token, uid = reg.body.user.id, th = `/threads/${encodeURIComponent('support:' + uid)}`;
  const say = async (body: string) => { assert.equal((await call('POST', th + '/messages', tok, { body })).status, 200); return (await call('GET', th + '/messages', tok)).body; };
  const help = async () => (await call('GET', th + '/replies', tok)).body.assistant;
  const team = await login('team@test.de', true);
  const inConsole = async () => (await call('GET', '/staff/chats', team)).body.find((c: any) => c.userId === uid);
  const mails = () => all(`SELECT to_email, body_text FROM email_outbox WHERE template = 'staffHandover'`);

  // Vor der ersten Nachricht: Themen zum Antippen; die Begrüßung zählt nicht als Antwort eines Mitarbeiters
  let h = await help();
  assert.equal(h.state, 'bot'); assert.equal(h.quick[0], 'Mit einem Mitarbeiter sprechen'); assert.ok(h.quick.includes('Wo ist mein Kurier?')); assert.deepEqual(h.links, []);

  let m = await say('Ich bekomme keine Angebote');
  assert.equal(m.at(-1).bot, true); assert.equal(m.at(-1).system, true); assert.equal(m.at(-1).mine, false); assert.match(m.at(-1).body, /sehen deine Anfrage/); assert.match(m.at(-1).body, /Mit einem Mitarbeiter sprechen/);
  h = await help(); assert.deepEqual(h.links, [{ label: 'Meine Aufträge', to: '/customer/orders' }]);
  let c = await inConsole(); assert.equal(c.waiting, false); assert.equal(c.byBot, true); assert.equal(c.handover, null); // Team muss nichts tun

  // Mehrere Aufträge: Stand von jedem, ohne Rückfrage
  const drv = testAccountId(1); order(uid, drv, 'confirmed', 'Sessel'); order(uid, drv, 'in_transit', 'Lampe');
  m = await say('Wo bleibt mein Kurier?'); assert.match(m.at(-1).body, /Sessel/); assert.match(m.at(-1).body, /Lampe/);

  // Zweimal nicht verstanden → Übergabe von selbst
  m = await say('Quatschwort'); assert.match(m.at(-1).body, /noch nicht verstanden/); assert.equal((await help()).state, 'bot');
  run(`DELETE FROM rate_hits`); const before = mails().length;
  m = await say('Quatschwort zwei'); assert.equal(m.at(-1).bot, false); assert.match(m.at(-1).body, /Ein Mitarbeiter antwortet dir hier im Chat/);
  assert.equal((await help()).state, 'waiting'); c = await inConsole(); assert.equal(c.waiting, true); assert.equal(c.handover.priority, 'normal');
  // Mail ans Team: nur Thema, kein Name und keine Nachricht
  await new Promise(r => setTimeout(r, 30));
  const sent = mails().slice(before); assert.ok(sent.some(x => x.to_email === 'team@test.de')); for (const x of sent) assert.doesNotMatch(String(x.body_text), /Cleo|Quatschwort/);

  // Solange das Team dran ist, schweigt der Assistent
  let n = m.length; m = await say('Was kostet das?'); assert.equal(m.length, n + 1);
  // … außer bei Gefahr: aus der wartenden Anfrage wird sofort eine dringende
  m = await say('Der Kurier bedroht mich'); assert.match(m.at(-1).body, /110/); assert.equal((await inConsole()).handover.priority, 'urgent');
  n = m.length; m = await say('Er bedroht mich immer noch'); assert.equal(m.length, n + 1);
  assert.equal((await call('POST', '/staff/chats/' + uid, team, { body: 'Hallo Cleo, ich helfe dir.' })).status, 200);
  assert.equal((await help()).state, 'human'); n = (await call('GET', th + '/messages', tok)).body.length;
  m = await say('Danke, was kostet das?'); assert.equal(m.length, n + 1); assert.equal((await inConsole()).waiting, true);
  // Einen Tag später antwortet wieder der Assistent
  run('UPDATE messages SET created_at = created_at - ? WHERE thread = ?', 25 * 3600_000, 'support:' + uid);
  m = await say('Was kostet das?'); assert.equal(m.at(-1).bot, true);

  // Wunsch nach einem Menschen und Gefahr: sofort Übergabe, Gefahr dringend. Höchstens eine Mail je Viertelstunde und Dringlichkeit
  clearHits('handovermail:urgent'); const count = mails().length;
  await say('Mit einem Mitarbeiter sprechen'); assert.equal((await help()).state, 'waiting'); await new Promise(r => setTimeout(r, 30)); assert.equal(mails().length, count);
  run('UPDATE support_handovers SET answered_at = ? WHERE user_id = ?', now(), uid);
  m = await say('Der Kurier hat mich bedroht'); assert.match(m.map((x: any) => x.body).join(' '), /110/); assert.equal((await inConsole()).handover.priority, 'urgent');
  await new Promise(r => setTimeout(r, 30)); assert.ok(mails().length > count);
});
