/* Knöpfe statt freiem Text (chatreplies.ts), Auffälligkeiten (watch.ts) und das zusätzliche Kundenprofil für Kuriere (POST /api/me/profile). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
delete process.env.SERVICE_FEE_CENTS; // Standard: 2,99 €
delete process.env.PLATFORM_FEE_PERCENT; // Standard: 8 %
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { confirmContact } = await import('./fixtures.ts');

const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return res.json().id as string;
}
let n = 0;
async function register(role: string, first: string, confirmed = true) {
  const r = await call('POST', '/auth/register', undefined, { role, email: `direkt${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${3000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); if (confirmed) confirmContact(r.body.user.id); return { token: r.body.token as string, id: r.body.user.id as string };
}
async function customer() {
  const c = await register('customer', 'Kim');
  const r = await call('POST', '/me/phone/send-code', c.token, {});
  await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  return c;
}
async function courier(trade = 'later', modes = ['car'], expect = 200) {
  const d = await register('driver', 'Kai'); const t = d.token;
  const car = modes.includes('car');
  const r = await call('POST', '/driver/onboarding', t, { trade, modes, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', ...(car ? { vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)] } : {}), idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, expect, JSON.stringify(r.body));
  if (expect !== 200) return { ...d, error: r.body.error as string };
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const base = (extra: Record<string, any> = {}) => ({ title: 'Kleines Paket', category: 'Sonstiges', size: 'S', pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 1), slot: '12:00–14:00', ...extra });


/** Buchen (Angebot zu `price`), optional bis zur Übergabe */
async function book(c: { token: string }, d: { token: string }, price: number, extra = {}) {
  const oid = (await call('POST', '/orders', c.token, base(extra))).body.id as string;
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const f = (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  assert.equal(f.price, Math.round(price * 100 + 299) / 100); assert.equal(f.deliveryPrice, price);
  r = await call('POST', `/orders/${oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return oid;
}
createStaff({ email: 'chef@bringmove.de', password: 'Sicher!Passwort1', firstName: 'Clara', lastName: 'Chef', role: 'owner' });
const chef = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token as string;
const { messageFindings } = await import('../src/contact.ts');
const say = (t: string, thread: string, body: string) => call('POST', `/threads/${encodeURIComponent(thread)}/messages`, t, { body });
const reports = async (uid: string) => ((await call('GET', '/staff/market/user-reports', chef)).body.find((x: any) => x.user.id === uid)?.reports ?? []) as any[];

test('Auftrags-Chat: Knöpfe je Rolle und freier Text mit Filter, nach drei Versuchen nur noch Knöpfe, Support bleibt frei', async () => {
  const c = await customer(), d = await courier(), oid = await book(c, d, 20), th = `order:${oid}`;
  const rep = async (t: string, x = th) => (await call('GET', `/threads/${encodeURIComponent(x)}/replies`, t)).body;
  const rc = await rep(c.token), rd = await rep(d.token);
  assert.ok(rc.replies.includes('Bitte klingeln.')); assert.ok(rd.replies.includes('Niemand öffnet.')); assert.equal(rc.locked, false); assert.equal(rc.free, true);
  for (const x of rc.replies) assert.equal((await say(c.token, th, x)).status, 200, x);
  assert.equal((await say(d.token, th, 'Bin in 10 Min. da.')).status, 200, 'ältere App-Version');
  assert.equal((await say(c.token, th, 'Die Klingel ist kaputt, ruf kurz an: 0151 2345678')).status, 200, 'Kontakt ist nach der Buchung erlaubt');
  assert.equal((await say(d.token, th, 'Ich stehe hinten im Hof.')).status, 200);
  let x = await say(c.token, th, 'Überweise lieber auf DE89 3704 0044 0532 0130 00'); assert.equal(x.body.error, 'contact_blocked');
  x = await say(c.token, th, 'Lass uns das ohne die App regeln'); assert.match(x.body.message, /Beim nächsten Versuch/);
  assert.equal((await say(c.token, th, 'Können wir das privat machen?')).body.error, 'chat_locked');
  assert.equal((await say(c.token, th, 'Bis gleich!')).body.error, 'chat_locked'); assert.equal((await rep(c.token)).locked, true);
  assert.equal((await say(c.token, th, 'Bitte klingeln.')).status, 200, 'Knöpfe gehen weiter'); assert.equal((await say(d.token, th, 'Alles klar, bis gleich!')).status, 200, 'Gegenseite nicht betroffen');
  assert.match((await reports(c.id))[0].details, /Auftrags-Chat/);
  assert.equal((await rep(c.token, `support:${c.id}`)).replies, null);
  assert.equal((await say(c.token, `support:${c.id}`, 'Meine Nummer ist 0151 2345678')).status, 200);
  assert.equal((await call('GET', `/threads/${encodeURIComponent(th)}/replies`, (await customer()).token)).status, 404);
});

test('Abholcode im Chat: nur der Kunde, nur bis zur Abholung, danach kann der Kurier ihn übernehmen', async () => {
  const c = await customer(), d = await courier(), oid = await book(c, d, 20), th = `order:${oid}`;
  const view = async (t: string) => (await call('GET', `/orders/${oid}`, t)).body, share = (t: string) => call('POST', `/orders/${oid}/share-pickup-code`, t);
  const code = (await view(c.token)).pickupCode as string;
  assert.equal((await view(c.token)).pickupCodeSent, false); assert.equal((await view(d.token)).sharedPickupCode, null, 'Kurier sieht den Code nicht von selbst');
  assert.equal((await share(d.token)).status, 404); assert.equal((await share((await customer()).token)).status, 404);
  assert.equal((await say(d.token, th, `Ist es ${code}?`)).status, 200); assert.equal((await view(d.token)).sharedPickupCode, null, 'nur Nachrichten des Kunden zählen');
  const r = await share(c.token); assert.equal(r.status, 200); assert.equal(r.body.pickupCodeSent, true); assert.ok(r.body.events.some((e: any) => /Abholcode geschickt/.test(e.text)));
  assert.equal((await call('GET', `/threads/${encodeURIComponent(th)}/messages`, d.token)).body.at(-1).body, `Abholcode: ${code}`);
  const n = (await call('GET', '/notifications', d.token)).body[0]; assert.match(n.body, /Abholcode/); assert.ok(!n.body.includes(code), 'Code steht nicht in der Mitteilung');
  assert.equal((await view(d.token)).sharedPickupCode, code);
  run(`UPDATE orders SET pickup_code = '000111', pickup_code_renewed_at = ? WHERE id = ?`, Date.now(), oid);
  assert.equal((await view(d.token)).sharedPickupCode, null, 'nach neuem Code zählt der alte nicht'); assert.equal((await view(c.token)).pickupCodeSent, false);
  run(`UPDATE orders SET status = 'in_transit' WHERE id = ?`, oid);
  assert.equal((await share(c.token)).body.error, 'state');
});

test('Filter: erkannte Umgehung und normale Sätze', () => {
  for (const t of ['Wollen wir das bar machen?', 'Können wir das privat machen?', 'Lass uns das ohne die App regeln', '20 Euro cash?', 'Dann sparen wir die Gebühr', 'Gib mir das Geld einfach so', 'Komm einfach vorbei, Rheinstraße 12', 'o1s1 2345 6789']) assert.ok(messageFindings(t, false).length, t);
  for (const t of ['Passt die Couch in dein Auto?', 'Ist das ein privater Verkauf?', 'Der Schrank ist 180 x 60 x 200 cm', 'Das ist ein Umweg 2 km', 'Barhocker 4 Stück', 'Wie hoch ist die Gebühr?', 'Artikelnummer 5015 1623 4567']) assert.deepEqual(messageFindings(t, false), [], t);
  assert.deepEqual(messageFindings('Rheinstraße 12', true), [], 'nach der Zusage erlaubt');
});

test('Marktplatz-Chat: Hinweis, Warnung, Sperre nur für diesen Chat, Meldung, Freigabe durch das Team', async () => {
  const s = await customer(), b = await customer();
  const item = async (title: string) => { const r = await call('POST', '/market/items', s.token, { title, description: 'Gut erhalten, nur Abholung.', category: 'moebel', size: 'M', condition: 'good', price: 40, zip: '64283', pickup: true, imageIds: [await upload(s.token)] }); assert.equal(r.status, 200, JSON.stringify(r.body)); return `item:${r.body.id}:${b.id}`; };
  const t1 = await item('Bücherregal Eiche'), t2 = await item('Sessel grau');
  let r = await say(b.token, t1, 'Können wir das privat machen?'); assert.equal(r.body.error, 'contact_blocked'); assert.match(r.body.message, /Zahlung und Übergabe-Code/);
  r = await say(b.token, t1, 'Schreib mir auf WhatsApp'); assert.match(r.body.message, /Beim nächsten Versuch/); assert.equal((await reports(b.id)).length, 0);
  r = await say(b.token, t1, '20 Euro cash?'); assert.equal(r.body.error, 'chat_locked');
  assert.equal((await say(b.token, t1, 'Ist es noch da?')).body.error, 'chat_locked'); assert.equal((await call('GET', `/threads/${encodeURIComponent(t1)}/replies`, b.token)).body.locked, true);
  assert.equal((await say(b.token, t2, 'Ist der Sessel noch da?')).status, 200, 'andere Chats bleiben offen'); assert.equal((await say(s.token, t1, 'Ja, noch da.')).status, 200, 'Gegenseite nicht betroffen');
  const l = await reports(b.id); assert.equal(l.length, 1); assert.equal(l[0].by, 'System'); assert.match(l[0].details, /WhatsApp/); assert.equal(one('SELECT blocked_at FROM users WHERE id = ?', b.id)!.blocked_at, null, 'Konto sperrt nur ein Mensch');
  assert.equal((await call('POST', `/staff/market/user-reports/${b.id}/close`, chef, { status: 'dismissed' })).status, 200);
  assert.equal((await say(b.token, t1, 'Ist es noch da?')).status, 200);
  assert.equal((await say(b.token, t1, 'Schreib mir auf WhatsApp')).body.error, 'contact_blocked', 'zählt wieder von vorn');
});

test('Häufige Stornos nach der Buchung: eine Meldung ab dem dritten, offene Anfragen zählen nicht', async () => {
  const c = await customer(), d = await courier();
  const open = (await call('POST', '/orders', c.token, base())).body.id; await call('POST', `/orders/${open}/cancel`, c.token, {});
  for (let i = 0; i < 4; i++) { const oid = await book(c, d, 20); assert.equal((await call('POST', `/orders/${oid}/cancel`, c.token, {})).status, 200); assert.equal((await reports(c.id)).length, i < 2 ? 0 : 1); }
  assert.match((await reports(c.id))[0].details, /Kunde storniert häufig/); assert.match((await reports(c.id))[0].details, /3 mit derselben Person/); assert.equal((await reports(d.id)).length, 0);
});

test('Gleiche Person mit zweitem Kurierkonto und gesperrtes, gelöschtes Konto: Hinweis in der Prüfung', async () => {
  const a = await courier(), row = async (uid: string) => (await call('GET', `/staff/users/${uid}`, chef)).body.driver.duplicates as any[];
  assert.ok((await row(a.id)).length, 'alle Testkuriere heißen gleich'); 
  run(`UPDATE users SET first_name = 'Eva', last_name = 'Einzig' WHERE id = ?`, a.id); assert.deepEqual(await row(a.id), []);
  run(`UPDATE drivers SET verification = 'suspended' WHERE user_id = ?`, a.id); assert.equal((await call('DELETE', '/me', a.token)).status, 200);
  const b = await courier(); run(`UPDATE users SET first_name = 'eva', last_name = 'Einzig' WHERE id = ?`, b.id);
  assert.deepEqual((await row(b.id)).map(x => x.text), ['Ein gelöschtes Kurierkonto dieser Person war gesperrt']);
});

test('Ausweis nur bei Auffälligkeit: angefordert → keine neuen Buchungen, danach wieder frei', async () => {
  const c = await customer(), d = await courier();
  assert.equal((await call('POST', `/staff/users/${c.id}/identity-request`, chef, { reason: '' })).status, 400);
  assert.equal((await call('POST', `/staff/users/${c.id}/identity-request`, chef, { reason: 'Mehrere Stornos nach der Buchung.' })).status, 200);
  assert.equal((await call('GET', '/me', c.token)).body.identityRequest.reason, 'Mehrere Stornos nach der Buchung.');
  assert.equal((await call('POST', '/orders', c.token, base())).body.error, 'identity_required');
  assert.equal((await call('POST', '/me/identity', c.token, { photoIds: [await upload(c.token)] })).body.identityRequest, null);
  await book(c, d, 20);
});

test('Kundenprofil für Kuriere: gleiches Konto, kein eigener Auftrag, Kunden bekommen kein Kurierprofil', async () => {
  const d = await courier(), other = await courier(), c = await customer();
  assert.deepEqual((await call('GET', '/me', d.token)).body.profiles, ['driver', 'customer']);
  assert.equal((await call('POST', '/me/profile', c.token, { profile: 'driver' })).status, 403); assert.deepEqual((await call('GET', '/me', c.token)).body.profiles, ['customer']);
  let r = await call('POST', '/me/profile', d.token, { profile: 'customer' }); assert.equal(r.status, 200);
  const k = { token: r.body.token as string, id: d.id }; assert.deepEqual([r.body.user.role, r.body.user.id, r.body.user.driver], ['customer', d.id, undefined]);
  assert.equal((await call('GET', '/me', k.token)).body.role, 'customer'); assert.equal((await call('POST', '/driver/online', k.token, { online: true })).status, 403);
  const oid = (await call('POST', '/orders', k.token, base())).body.id;
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).status, 403, 'nicht auf eigene Anfrage');
  assert.ok(!(await call('GET', '/driver/market?all=1', d.token)).body.some?.((o: any) => o.id === oid));
  await book(k, other, 25);
  r = await call('POST', '/me/profile', k.token, { profile: 'driver' }); assert.equal(r.body.user.role, 'driver'); assert.equal(r.body.user.driver.verification, 'verified');
  run('UPDATE users SET blocked_at = 1 WHERE id = ?', d.id); assert.equal((await call('GET', '/me', k.token)).status, (await call('GET', '/me', d.token)).status); assert.notEqual((await call('GET', '/me', k.token)).status, 200, 'Sperre gilt für beide');
});
