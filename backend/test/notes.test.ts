/* Chat-Meldungen: nicht doppelt zählen, beim Lesen erledigt, Team-Kurier bekommt Kundennachrichten; Ziele für Meldungen ohne Link; dringende Push-Meldungen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { one, run } = await import('../src/db.ts');
const M = await import('../src/messaging.ts');
const { appUrl } = await import('../src/email.ts');
const WP = await import('../src/webpush.ts');

const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const PW = 'Sicher!Passwort1';
async function register(role: string, email: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${1000000 + Math.floor(Math.random() * 8999999)}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function verifiedDriver(email: string, first: string) {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  return d;
}
async function verifiedCustomer(email: string) {
  const c = await register('customer', email, 'Kira');
  let r = await call('POST', '/me/phone/send-code', c.token, {});
  r = await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  r = await call('POST', '/me/identity', c.token, { photoIds: [await upload(c.token), await upload(c.token)] });
  assert.equal(r.body.identityStatus, 'verified');
  return c;
}
const order = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Verkäufer', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00' };

test('Chat-Nachricht zählt nur unter „Nachrichten“ und ist nach dem Öffnen überall gelesen; der fahrende Team-Kurier bekommt sie auch', async () => {
  const firm = await verifiedDriver('chef@firma.de', 'Chef');
  run(`UPDATE drivers SET account_type = 'company' WHERE user_id = ?`, firm.id);
  run(`INSERT INTO companies (user_id, name, legal_form, street, zip, city, tax_no, fleet_size, heavy_vehicles, insurance_confirmed, submitted_at, created_at) VALUES (?, 'Team Transporte GmbH', 'GmbH', 'Teststraße 1', '64283', 'Darmstadt', '000', 2, 0, 1, 1, 1)`, firm.id);
  const c = await verifiedCustomer('chat@kunde.de');
  const inv = (await call('POST', '/company/team/invites', firm.token, { name: 'Mia' })).body;
  const emp = await verifiedDriver('mia@chat.de', 'Mia');
  assert.equal((await call('POST', '/company/join', emp.token, { code: inv.code })).status, 200);
  await call('POST', '/driver/online', firm.token, { online: true });
  const o = (await call('POST', '/orders', c.token, order)).body;
  assert.equal((await call('POST', `/orders/${o.id}/offer`, firm.token, { price: 30 })).status, 200);
  const offer = (await call('GET', `/orders/${o.id}/offers`, c.token)).body[0];
  assert.equal((await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  assert.equal((await call('POST', `/orders/${o.id}/assign`, firm.token, { driverId: emp.id })).status, 200);

  const thread = `order:${o.id}`, path = `/threads/${encodeURIComponent(thread)}/messages`;
  const counts = async (t: string) => { const m = (await call('GET', '/me', t)).body; return [m.unreadNotifications, m.unreadMessages]; };
  for (const u of [firm, emp, c]) { await call('POST', '/notifications/read-all', u.token); await call('GET', `/threads/support:${u.id}/messages`, u.token); } // auch die Begrüßung im Support-Chat
  assert.deepEqual(await counts(emp.token), [0, 0]);
  assert.equal((await call('POST', path, c.token, { body: 'Bitte klingeln.' })).status, 200);
  const notes = async (uid: string) => (await call('GET', '/notifications', uid)).body.filter((n: any) => n.type === 'message' && n.body === 'Bitte klingeln.');
  assert.equal((await notes(firm.token)).length, 1, 'Firma'); assert.equal((await notes(emp.token)).length, 1, 'fahrender Kurier'); assert.equal((await notes(c.token)).length, 0);
  assert.deepEqual(await counts(emp.token), [0, 1], 'nur bei den Nachrichten gezählt');
  await call('GET', path, emp.token);
  assert.deepEqual(await counts(emp.token), [0, 0]);
  assert.equal((await notes(emp.token))[0].read, true, 'nach dem Öffnen gelesen (keine E-Mail mehr dazu)');
  assert.equal((await notes(firm.token))[0].read, false, 'bei der Firma noch offen');

  // Antwort des Kuriers geht nur an den Kunden
  assert.equal((await call('POST', path, emp.token, { body: 'Bin in 10 Min. da.' })).status, 200);
  assert.equal(one(`SELECT COUNT(*) n FROM notifications WHERE type = 'message' AND body = 'Bin in 10 Min. da.'`)!.n, 1);
  assert.deepEqual(await counts(c.token), [0, 1]);
  // Andere Meldungen mit Typ „message“ (z. B. „Meldung eingegangen“) zählen weiter
  M.notify(c.id, { type: 'message', title: 'Meldung eingegangen', body: 'Danke!' });
  assert.deepEqual(await counts(c.token), [1, 1]);

  // Storno: Firma und Kurier kommen über die Meldung zum Auftrag
  assert.equal((await call('POST', `/orders/${o.id}/cancel`, c.token)).status, 200);
  for (const t of [firm.token, emp.token]) {
    const n = (await call('GET', '/notifications', t)).body.find((x: any) => x.type === 'cancelled');
    assert.deepEqual(n.link, { screen: 'driver/job', params: { id: o.id } });
    assert.equal((await call('GET', `/orders/${o.id}`, t)).status, 200, 'Ziel lässt sich öffnen');
  }
});

test('Meldungen ohne eigenes Ziel öffnen den passenden Bereich, ein mitgegebenes Ziel bleibt', async () => {
  const d = await register('driver', 'ziel@kurier.de', 'Ziel');
  const link = (type: string, extra = {}) => { const nid = M.notify(d.id, { type, title: 'T', body: 'B', ...extra }); return JSON.parse(one('SELECT data FROM notifications WHERE id = ?', nid)!.data).link; };
  assert.deepEqual(link('payout_paid'), { screen: 'driver/earnings' });
  assert.deepEqual(link('payout_failed'), { screen: 'driver/payout-account' });
  assert.deepEqual(link('selfie_due'), { screen: 'driver/selfie' });
  assert.deepEqual(link('payout_paid', { link: { screen: 'case', params: { id: '1' } } }), { screen: 'case', params: { id: '1' } });
  assert.equal(link('cancelled', { orderId: 'gibt-es-nicht' }), undefined);
  assert.equal(link('message'), undefined);
  assert.match(appUrl({ screen: 'driver/payout-account' }), /\/app\/driver\/payout-account$/);
  assert.match(appUrl({ screen: 'driver/profile' }), /\/app\/driver\/profile$/);
});

test('Push: Chat, Angebote und Aufträge kommen sofort, Unwichtiges darf warten', async () => {
  assert.equal((M.pushMessage('t', 'message', 'A', 'B', {}) as any).priority, 'high');
  assert.equal((M.pushMessage('t', 'market', 'A', 'B', {}) as any).priority, undefined);
  assert.equal((M.pushMessage('t', 'payout_paid', 'A', 'B', { important: true }) as any).priority, 'high');
  const { createECDH, randomBytes } = await import('node:crypto');
  const e = createECDH('prime256v1'); e.generateKeys();
  const row = { token: JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: e.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') }) };
  const seen: string[] = [], orig = globalThis.fetch;
  globalThis.fetch = (async (_u: string, init: any) => { seen.push(init.headers.Urgency); return new Response(null, { status: 201 }); }) as any;
  try { for (const urgent of [true, false]) await WP.sendWebPush([row], { title: 'A', body: 'B', url: 'https://bringmove.de/app', urgent }); } finally { globalThis.fetch = orig; }
  assert.deepEqual(seen, ['high', 'normal']);
});

test('Postfach löschen: Meldungen einzeln und alle, Chat nur bei mir, Neues erscheint wieder', async () => {
  const a = await register('customer', 'loesch@test.de', 'Lea'), b = await register('customer', 'fremd@test.de', 'Kim');
  for (const t of ['Eins', 'Zwei', 'Drei']) M.notify(a.id, { type: 'hint', title: t, body: 'Text' });
  M.notify(b.id, { type: 'hint', title: 'Fremd', body: 'Text' });
  const list = async (t: string) => (await call('GET', '/notifications', t)).body as any[];
  const before = await list(a.token), one1 = before.find(n => n.title === 'Eins');
  await call('DELETE', `/notifications/${(await list(b.token)).find(n => n.title === 'Fremd').id}`, a.token); assert.ok((await list(b.token)).some(n => n.title === 'Fremd'), 'fremde Meldung bleibt');
  assert.equal((await call('DELETE', `/notifications/${one1.id}`, a.token)).status, 200); assert.equal((await list(a.token)).length, before.length - 1);
  await call('DELETE', '/notifications', a.token); assert.equal((await list(a.token)).length, 0); assert.ok((await list(b.token)).length);
  // Support-Chat: weg bei mir, Nachrichten bleiben gespeichert, eine neue bringt ihn zurück
  const thread = `support:${a.id}`, url = `/threads/${encodeURIComponent(thread)}`;
  const row = async () => (await call('GET', '/threads', a.token)).body.find((t: any) => t.thread === thread);
  M.postMessage(thread, null, 'Alte Antwort'); assert.ok((await row()).unread > 0);
  assert.equal((await call('DELETE', url, b.token)).status, 404, 'fremder Chat');
  assert.equal((await call('DELETE', url, a.token)).status, 200);
  assert.equal((await row()).last, null); assert.equal((await row()).unread, 0); assert.equal((await call('GET', '/me', a.token)).body.unreadMessages, 0); assert.deepEqual((await call('GET', url + '/messages', a.token)).body, []);
  assert.ok(one('SELECT COUNT(*) n FROM messages WHERE thread = ?', thread)!.n > 0, 'für das Team weiter da');
  await new Promise(r => setTimeout(r, 5)); M.postMessage(thread, null, 'Neue Antwort');
  assert.equal((await row()).last.body, 'Neue Antwort'); assert.equal((await row()).unread, 0 + 1); assert.equal((await call('GET', url + '/messages', a.token)).body.length, 1);
});

test('Postfach: mehrere auf einmal löschen, nur Eigenes', async () => {
  const a = await register('customer', 'wahl-a@example.de', 'Ada'), b = await register('customer', 'wahl-b@example.de', 'Bo');
  for (const [nid, uid] of [['w1', a.id], ['w2', a.id], ['w3', a.id], ['w4', b.id]]) run("INSERT INTO notifications (id, user_id, type, title, body, data, important, created_at) VALUES (?, ?, 'hint', 'T', 'B', '{}', 0, ?)", nid, uid, Date.now());
  assert.equal((await call('POST', '/notifications/delete', a.token, { ids: ['w1', 'w2', 'w4'] })).status, 200);
  const left = (await call('GET', '/notifications', a.token)).body.map((n: any) => n.id);
  assert.ok(left.includes('w3') && !left.includes('w1') && !left.includes('w2'));
  assert.ok(one('SELECT 1 FROM notifications WHERE id = ?', 'w4'), 'fremde Meldung bleibt');
  for (const body of [{}, { ids: [] }, { ids: [1] }, { ids: 'w3' }]) assert.equal((await call('POST', '/notifications/delete', a.token, body)).status, 400);
  assert.equal((await call('POST', '/notifications/delete', undefined, { ids: ['w3'] })).status, 401);
  // Chats: ist ein fremder dabei, wird keiner ausgeblendet
  const mine = `support:${a.id}`, hidden = () => one('SELECT 1 FROM thread_hides WHERE user_id = ? AND thread = ?', a.id, mine);
  assert.equal((await call('POST', '/threads/delete', a.token, { threads: [mine, `support:${b.id}`] })).status, 404); assert.ok(!hidden());
  assert.equal((await call('POST', '/threads/delete', a.token, { threads: [mine] })).status, 200); assert.ok(hidden());
});
