/* Helfer & Handwerker (services.ts): Schalter, Profil, Anfrage, Sperrliste, Umkreis, Angebot, Buchung, Adresse, Chat, Abschluss, Bewertung, Absagen, Privatgrenze, Steuerzähler, Löschen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-')); process.env.ADMIN_KEY = 'test-schluessel'; process.env.CONTACT_GATE = 'off'; process.env.PAYMENT_MODE = 'direct'; process.env.CONTACT_CHECK = 'on';
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { all, one, run, now } = await import('../src/db.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { workProblem, servicesTick } = await import('../src/services.ts');
const { privateUsage } = await import('../src/privatelimit.ts');
const { yearTotals } = await import('../src/psttg.ts');
const { slotTaken } = await import('../src/orders.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const app = await buildApp();
async function call(method: string, url: string, token?: string | null, payload?: any) {
  const headers: Record<string, string> = token === 'team' ? { 'x-admin-key': 'test-schluessel' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers }); return { status: res.statusCode, body: res.json() };
}
let n = 0;
type U = { t: string; id: string };
async function user(first: string, role = 'customer'): Promise<U> {
  clearAllHits();
  const r = await call('POST', '/auth/register', null, { role, firstName: first, lastName: 'Muster', email: `h${++n}@test.de`, password: 'Sicher!Passwort1', phone: `0152 ${30000000 + n}`, acceptTerms: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); const uid = (await call('GET', '/me', r.body.token)).body.id;
  run('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE id = ?', uid); return { t: r.body.token, id: uid };
}
async function helper(first: string, skills = ['assembly', 'carry'], trade = 'registered', zip = '64283') {
  const u = await user(first, 'driver');
  run(`UPDATE drivers SET verification = 'verified', selfie_status = 'ok', last_selfie_at = ?, trade_status = ?, base_zip = ?, radius_km = 10 WHERE user_id = ?`, now(), trade, zip, u.id);
  if (skills.length) { const r = await call('PUT', '/services/profile', u.t, { skills, about: 'Ich baue gern auf.', confirm: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  return u;
}
const day = addDays(berlinDate(), 2);
const job = (over: object = {}) => ({ kind: 'assembly', title: 'Kleiderschrank aufbauen', details: 'Ein Schrank mit drei Türen, Anleitung ist da.', street: 'Rheinstraße 12', zip: '64283', date: day, slot: '10:00–12:00', people: 1, ...over });
const ask = async (u: U, over: object = {}) => { const r = await call('POST', '/services/jobs', u.t, job(over)); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const offer = (h: U, jid: string, price = 60, note = '') => call('POST', `/services/jobs/${jid}/offer`, h.t, { price, note });
const book = async (c: U, h: U, over: object = {}, price = 60) => { const j = await ask(c, over); const o = await offer(h, j.id, price); assert.equal(o.status, 200, JSON.stringify(o.body)); const r = await call('POST', `/services/jobs/${j.id}/accept`, c.t, { offerId: o.body.myOffer.id, withdrawalConsent: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const past = (jid: string) => run('UPDATE service_jobs SET day = ? WHERE id = ?', addDays(berlinDate(), -1), jid);
const notes = (uid: string, type: string) => all('SELECT title, body FROM notifications WHERE user_id = ? AND type = ?', uid, type);

test('Sperrliste: Strom, Gas, Wasser, Dach und Bäume gehen nicht, normale Arbeiten schon', () => {
  for (const t of ['Lampe anschließen', 'Bitte den Herd anschließen', 'Waschmaschine tragen und anschließen', 'Neue Steckdose installieren', 'Wasserhahn austauschen', 'Schließ bitte den Gasherd an', 'Dachrinne reinigen', 'Dachziegel tauschen', 'Einen Baum im Garten fällen', 'Tannen absägen', 'Heizung entlüften', 'Kein Problem, bitte die Lampe montieren', 'Spüle einbauen', 'Den Herd noch anzuschließen wäre gut'])
    assert.ok(workProblem(t), t);
  for (const t of ['Kleiderschrank aufbauen', 'Waschmaschine in den 3. Stock tragen', 'Schrank nach Anleitung aufbauen, anschließend Karton mitnehmen', 'Kühlschrank ins Dachgeschoss tragen', 'Hecke schneiden und Rasen mähen', 'Herd tragen, nicht anschließen', 'Küche ist schon angeschlossen, nur Regale montieren', 'Laub vom Baum zusammenrechen', 'Regal über der Heizung aufbauen', 'Gartenhaus aufräumen'])
    assert.equal(workProblem(t), null, t);
});

test('Schalter, Zugang und Eingaben', async () => {
  const c = await user('Anna'), h = await helper('Hugo', []);
  config.services = false;
  assert.equal((await call('POST', '/services/jobs', c.t, job())).status, 404); assert.equal((await call('GET', '/meta')).body.services, false); config.services = true;
  config.directPay = false; assert.equal((await call('GET', '/services/meta', c.t)).status, 404); config.directPay = true;
  assert.equal((await call('GET', '/meta')).body.services, true); assert.equal((await call('POST', '/services/jobs', null, job())).status, 401);
  assert.equal((await call('POST', '/services/jobs', h.t, job())).status, 403); // Kurierprofil fragt nicht an
  for (const [bad, code] of [[{ kind: 'strom' }, 'validation'], [{ details: 'kurz' }, 'validation'], [{ details: 'Ruf mich an unter 0151 23456789' }, 'contact_blocked'], [{ title: 'Lampe anschließen' }, 'work_forbidden'], [{ zip: '00000' }, 'service_area'], [{ street: 'Rheinstraße' }, 'validation'],
    [{ date: addDays(berlinDate(), -1) }, 'validation'], [{ date: addDays(berlinDate(), 40) }, 'validation'], [{ slot: 'mittags' }, 'validation'], [{ people: 9 }, 'validation'], [{ photoIds: ['fremd'] }, 'upload']] as [object, string][])
    assert.equal((await call('POST', '/services/jobs', c.t, job(bad))).body.error, code, JSON.stringify(bad));
  const p = await call('PUT', '/services/profile', h.t, { skills: ['carry'] }); assert.equal(p.body.error, 'confirm');
  assert.equal((await call('PUT', '/services/profile', h.t, { skills: [], confirm: true })).status, 400); assert.equal((await call('PUT', '/services/profile', c.t, { skills: ['carry'], confirm: true })).status, 403);
  assert.equal((await call('PUT', '/services/profile', h.t, { skills: ['carry', 'quatsch'], confirm: true })).body.skills.length, 1);
  assert.equal(one(`SELECT COUNT(*) n FROM courier_confirmations WHERE user_id = ? AND checkbox_key = 'services'`, h.id)!.n, 1);
  run(`UPDATE drivers SET verification = 'pending' WHERE user_id = ?`, h.id); assert.equal((await call('GET', '/services/market', h.t)).body.error, 'not_verified');
  for (let i = 0; i < 5; i++) await ask(c); assert.equal((await call('POST', '/services/jobs', c.t, job())).body.error, 'too_many');
});

test('Von der Anfrage bis zur Bewertung: Adresse und Nummer erst nach der Buchung', async () => {
  const c = await user('Berta'), h = await helper('Hans'), far = await helper('Fred', ['assembly'], 'registered', '20095'), garden = await helper('Gerd', ['garden']), other = await helper('Otto');
  const j = await ask(c); assert.deepEqual([notes(h.id, 'service_request').length, notes(far.id, 'service_request').length, notes(garden.id, 'service_request').length], [1, 0, 0]);
  const m = (await call('GET', '/services/market', h.t)).body, seen = m.open.find((x: any) => x.id === j.id); assert.ok(seen); assert.equal(seen.street, null); assert.ok(!JSON.stringify(m).includes('Rheinstraße') && !JSON.stringify(m).includes('+49152'));
  assert.ok(!(await call('GET', '/services/market', far.t)).body.open.some((x: any) => x.id === j.id));
  assert.equal((await offer(garden, j.id)).body.error, 'no_profile'); assert.equal((await offer(h, j.id, 60, 'Schreib mir: a@b.de')).body.error, 'contact_blocked'); assert.equal((await offer(h, j.id, 0)).status, 400);
  const o = (await offer(h, j.id, 60, 'Ich bringe Werkzeug mit.')).body; await offer(other, j.id, 80); await offer(h, j.id, 55, 'Ich bringe Werkzeug mit.');
  const v = (await call('GET', `/services/jobs/${j.id}`, c.t)).body; assert.deepEqual(v.offers.map((x: any) => x.price), [55, 80]); assert.equal(v.offers[0].helper.rating, null); assert.ok(!JSON.stringify(v).includes('+49152'));
  assert.equal((await call('GET', `/services/jobs/${j.id}`, (await user('Neugier')).t)).status, 404);
  // Chat vor der Buchung: ohne Kontaktdaten, Fremde kommen nicht hinein
  const th = encodeURIComponent(`service:${j.id}:${h.id}`);
  assert.equal((await call('POST', `/threads/${th}/messages`, c.t, { body: 'Passt dir auch 11 Uhr?' })).status, 200); assert.equal((await call('POST', `/threads/${th}/messages`, h.t, { body: 'Meine Nummer ist 0151 23456789' })).body.error, 'contact_blocked');
  assert.equal((await call('GET', `/threads/${th}/messages`, other.t)).status, 404); assert.ok((await call('GET', '/threads', h.t)).body.some((t: any) => t.subtitle === 'Kleiderschrank aufbauen'));
  // Buchen
  const fid = o.myOffer.id; assert.equal((await call('POST', `/services/jobs/${j.id}/accept`, c.t, { offerId: fid })).body.error, 'withdrawal_consent');
  assert.equal((await call('POST', `/services/jobs/${j.id}/accept`, c.t, { offerId: fid, price: 60, withdrawalConsent: true })).body.error, 'price_changed'); assert.equal((await call('POST', `/services/jobs/${j.id}/accept`, h.t, { offerId: fid, withdrawalConsent: true })).status, 404);
  const b = (await call('POST', `/services/jobs/${j.id}/accept`, c.t, { offerId: fid, price: 55, withdrawalConsent: true })).body; assert.equal(b.status, 'booked'); assert.ok(b.helper.phone);
  const hv = (await call('GET', `/services/jobs/${j.id}`, h.t)).body; assert.equal(hv.street, 'Rheinstraße 12'); assert.ok(hv.customer.phone); assert.equal((await call('GET', `/services/jobs/${j.id}`, other.t)).body.street, null); assert.equal(notes(other.id, 'service_declined').length, 1);
  assert.equal((await call('POST', `/services/jobs/${j.id}/accept`, c.t, { offerId: fid, withdrawalConsent: true })).status, 409); assert.ok(slotTaken(h.id, day, '10:00–12:00'));
  assert.equal((await call('POST', `/threads/${th}/messages`, h.t, { body: 'Ich komme um 10 Uhr. 0151 23456789' })).status, 200); assert.equal((await call('POST', `/threads/${encodeURIComponent(`service:${j.id}:${other.id}`)}/messages`, other.t, { body: 'Hallo?' })).status, 409);
  assert.equal((await call('DELETE', '/me', h.t)).body.error, 'active_order');
  // Abschluss
  assert.equal((await call('POST', `/services/jobs/${j.id}/finished`, h.t)).body.error, 'too_early'); assert.equal((await call('POST', `/services/jobs/${j.id}/done`, c.t)).body.error, 'too_early'); past(j.id);
  assert.equal((await call('POST', `/services/jobs/${j.id}/finished`, h.t)).status, 200); assert.equal((await call('POST', `/services/jobs/${j.id}/cancel`, c.t, { reason: 'Doch nicht' })).status, 409); assert.equal((await call('POST', `/services/jobs/${j.id}/done`, c.t)).body.status, 'done');
  assert.equal((await call('POST', `/services/jobs/${j.id}/rate`, c.t, { stars: 6 })).status, 400); assert.equal((await call('POST', `/services/jobs/${j.id}/rate`, c.t, { stars: 5, comment: 'Schnell und freundlich' })).body.rating.stars, 5); assert.equal((await call('POST', `/services/jobs/${j.id}/rate`, c.t, { stars: 1 })).body.error, 'rated');
  const card = (await call('GET', '/services/profile', h.t)).body.card; assert.deepEqual([card.rating, card.done], [5, 1]); assert.deepEqual([yearTotals(h.id)[0]!.transactions, yearTotals(h.id)[0]!.revenue], [1, 55]);
  const ex = (await call('GET', '/me/export', c.t)).body.helferUndHandwerker; assert.equal(ex.anfragen[0].strasse, 'Rheinstraße 12'); assert.equal(ex.angebote.length, 0);
});

test('Absagen: Helfer sagt ab, die Anfrage ist wieder offen; Kunde sagt ab, alles endet', async () => {
  const c = await user('Clara'), h = await helper('Heinz'), x = await helper('Xaver'), j = await book(c, h);
  assert.equal((await call('POST', `/services/jobs/${j.id}/cancel`, h.t, {})).status, 400); assert.equal((await call('POST', `/services/jobs/${j.id}/cancel`, x.t, { reason: 'Quatsch' })).status, 404);
  const before = notes(x.id, 'service_request').length; assert.equal((await call('POST', `/services/jobs/${j.id}/cancel`, h.t, { reason: 'Ich bin krank' })).status, 200);
  const v = (await call('GET', `/services/jobs/${j.id}`, c.t)).body; assert.deepEqual([v.status, v.helper, v.offers.length], ['open', null, 0]); assert.equal(notes(x.id, 'service_request').length, before + 1); assert.equal((await call('GET', `/services/jobs/${j.id}`, h.t)).body.street, null);
  await offer(x, j.id, 70); assert.equal((await call('POST', `/services/jobs/${j.id}/cancel`, c.t, {})).body.status, 'cancelled'); assert.equal(notes(x.id, 'service_declined').length, 1);
});

test('Ohne Gewerbe gilt dieselbe Jahresgrenze wie bei Lieferfahrten, kein Doppeltermin', async () => {
  const c = await user('Dora'), h = await helper('Paul', ['assembly', 'carry'], 'none');
  const j = await ask(c); assert.equal((await offer(h, j.id, 260)).body.error, 'private_limit_amount'); await book(c, h, { slot: '14:00–16:00' }, 200); assert.equal(privateUsage(h.id).cents, 20000);
  assert.equal((await offer(h, j.id, 60)).body.error, 'private_limit_amount'); assert.equal((await offer(h, j.id, 40)).status, 200);
  const same = await ask(c, { slot: '14:00–16:00' }); assert.equal((await offer(h, same.id, 10)).body.error, 'busy');
});

test('Fristen: abgelaufen, automatisch fertig, nach 180 Tagen geleert', async () => {
  const c = await user('Emil'), h = await helper('Hilde'), a = await ask(c), b = await book(c, h, { slot: '16:00–18:00' }); past(a.id); past(b.id);
  await call('POST', `/services/jobs/${b.id}/finished`, h.t); servicesTick(); const st = (i: string) => one('SELECT status, street, wiped FROM service_jobs WHERE id = ?', i)!; assert.deepEqual([st(a.id).status, st(b.id).status], ['expired', 'booked']);
  run('UPDATE service_jobs SET finished_at = ? WHERE id = ?', now() - 4 * 86400_000, b.id); servicesTick(); assert.equal(st(b.id).status, 'done'); assert.equal(st(b.id).street, 'Rheinstraße 12');
  servicesTick(now() + 181 * 86400_000); assert.equal(st(b.id).street, ''); assert.equal(st(b.id).wiped, 1);
});

test('Melden, Konsole, Konto löschen', async () => {
  const c = await user('Frida'), h = await helper('Horst'), j = await ask(c); await offer(h, j.id);
  assert.equal((await call('POST', `/services/jobs/${j.id}/report`, h.t, { reason: 'fraud', details: 'Komisch' })).status, 200); assert.ok(one(`SELECT details FROM reports WHERE target_id = ?`, c.id)!.details.includes('Kleiderschrank'));
  assert.equal((await call('GET', '/staff/services', c.t)).status, 403); const s = (await call('GET', '/staff/services', 'team')).body; assert.ok(s.jobs.some((x: any) => x.id === j.id && x.offers === 1)); assert.ok(s.helpers.length);
  assert.equal((await call('POST', `/staff/services/jobs/${j.id}/remove`, 'team', { reason: 'Nicht erlaubt' })).status, 200); assert.equal((await call('GET', `/services/jobs/${j.id}`, c.t)).body.cancelledBy, 'team');
  const { writeFileSync, existsSync } = await import('node:fs'); const file = join(process.env.UPLOAD_DIR!, 'probe.jpg'); writeFileSync(file, 'x');
  run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', 'up-probe', c.id, 'probe.jpg', 'image/jpeg', now());
  const k = await ask(c, { photoIds: ['up-probe'] }); assert.equal(k.photos.length, 1); assert.equal((await call('DELETE', '/me', c.t)).status, 200); const r = one('SELECT status, street, details FROM service_jobs WHERE id = ?', k.id)!; assert.deepEqual([r.status, r.street, r.details], ['cancelled', '', '']); assert.ok(!existsSync(file)); assert.equal(one(`SELECT 1 FROM uploads WHERE id = 'up-probe'`), undefined);
  assert.equal((await call('DELETE', '/me', h.t)).status, 200); assert.equal(one('SELECT 1 FROM service_providers WHERE user_id = ?', h.id), undefined);
});
