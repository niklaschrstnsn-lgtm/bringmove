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
