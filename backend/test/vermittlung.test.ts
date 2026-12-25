/* Vermittlerrolle und Schutzregeln (Eigentümer 21.12.2026): freie Preise, Kurierstatus, Sperren bis zur Bestätigung von E-Mail und
 * Handynummer, Kontaktfreigabe erst nach bezahlter Buchung, Chat-Filter, Aufträge melden, Jahressummen (PStTG), Prüfstand der Unterlagen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
delete process.env.SERVICE_FEE_CENTS; // Standard: 2,99 €
delete process.env.PLATFORM_FEE_PERCENT; // Standard: 8 %
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { one, run } = await import('../src/db.ts');
const { confirmContact } = await import('./fixtures.ts');
const { contactFindings, bypassFindings } = await import('../src/contact.ts');
const { refreshProvider, yearTotals } = await import('../src/psttg.ts');
const { MIGRATIONS } = await import('../src/migrations.ts');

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
async function deliver(c: { token: string }, d: { token: string }, oid: string) {
  const { pickup_code } = one('SELECT pickup_code FROM orders WHERE id = ?', oid)!;
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token, { early: true });
  await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: pickup_code, photoIds: [await upload(d.token), await upload(d.token)] });
  await call('POST', `/orders/${oid}/arrive-dropoff`, d.token);
  const code = (await call('POST', `/orders/${oid}/reveal-code`, c.token)).body.deliveryCode;
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code, photoIds: [await upload(d.token), await upload(d.token)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
const pay = (oid: string) => one('SELECT amount_cents, status, refunded_cents FROM payments WHERE order_id = ?', oid);

test('Preise sind frei: Wunschpreis und Angebot ohne Mindest- oder Höchstpreis, für Private nur ein Richtwert', async () => {
  const c = await customer(), d = await courier('none', ['car']);
  const oid = (await call('POST', '/orders', c.token, base({ wishPrice: 3 }))).body.id;
  const h = (await call('GET', `/orders/${oid}`, d.token)).body.priceHint;
  assert.ok(h.costGuide > 0); assert.equal(h.perKm, 0.35); assert.equal(h.cap, undefined); assert.equal(h.floor, undefined);
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price: h.costGuide + 40 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.myOffer.kind, 'counter');
  r = await call('POST', `/orders/${oid}/offer`, d.token, { accept: true });
  assert.equal(r.body.order.myOffer.price, 3); assert.equal(r.body.order.myOffer.kind, 'accept');
  assert.equal((await call('POST', '/orders', c.token, base({ wishPrice: -1 }))).body.error, 'wish_price');
  const o2 = (await call('POST', '/orders', c.token, base())).body.id;
  assert.equal((await call('POST', `/orders/${o2}/offer`, d.token, { accept: true })).body.error, 'no_wish');
  const g = await courier('later', ['bike']);
  assert.equal((await call('GET', `/orders/${o2}`, g.token)).body.priceHint.costGuide, null, 'Fahrtkosten-Richtwert nur bei privater Mitnahme');
});

test('Kurierstatus: privat mit jeder Transportart; Status und Zeitpunkte gespeichert', async () => {
  assert.equal((await courier('neighbor', ['foot'], 400) as any).error, 'trade');
  const p = await courier('none', ['car']), g = await courier('later', ['foot', 'bike']);
  const row = (id: string) => one('SELECT courier_status, duties_confirmed_at, insurance_confirmed_at FROM drivers WHERE user_id = ?', id)!;
  // Privat auch mit Rad und zu Fuß (Eigentümer 25.12.2026); der Fahrtkosten-Richtwert gilt nur fürs Auto
  const r = await courier('none', ['bike', 'foot']), kunde = await customer(), oid = (await call('POST', '/orders', kunde.token, base())).body.id;
  assert.equal(row(r.id).courier_status, 'private_cost_sharing');
  assert.equal((await call('GET', `/orders/${oid}`, r.token)).body.priceHint.costGuide, null);
  assert.ok((await call('GET', `/orders/${oid}`, p.token)).body.priceHint.costGuide > 0);
  assert.equal((await call('GET', '/me', r.token)).body.driver.privateLimit.maxAmount, 250, 'gleiche Jahresgrenze');
  const w = await call('PATCH', '/driver/modes', p.token, { modes: ['bike'] }); assert.equal(w.status, 200, JSON.stringify(w.body));
  assert.equal(row(p.id).courier_status, 'private_cost_sharing'); assert.equal(row(g.id).courier_status, 'commercial');
  assert.ok(row(g.id).duties_confirmed_at > 0 && row(g.id).insurance_confirmed_at > 0);
  assert.equal((await call('POST', '/driver/listings', p.token, {})).body.error, 'trade_required');
});

test('Auftrag melden: Warteschlange, Sperren beendet den Auftrag und gibt die Zahlung frei', async () => {
  const { createStaff } = await import('../src/staff.ts');
  createStaff({ email: 'chef@bringmove.de', password: 'Sicher!Passwort1', firstName: 'Clara', lastName: 'Chef', role: 'owner' });
  const s = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token;
  const c = await customer(), d = await courier(), oid = await book(c, d, 20);
  assert.equal((await call('POST', `/orders/${oid}/report`, c.token, { reason: 'illegal' })).body.error, 'validation', 'nicht den eigenen');
  assert.equal((await call('POST', `/orders/${oid}/report`, d.token, { reason: 'toString' })).body.error, 'validation');
  assert.equal((await call('POST', `/orders/${oid}/report`, d.token, { reason: 'illegal', details: 'Verbotene Ware' })).status, 200);
  assert.equal((await call('POST', `/orders/${oid}/report`, d.token, { reason: 'illegal' })).body.duplicate, true);
  const row = one(`SELECT status, reporter_id, target_type, target_id, reason, details, created_at FROM reports WHERE target_type = 'order'`)!;
  assert.equal(row.status, 'open'); assert.equal(row.reporter_id, d.id); assert.equal(row.target_id, oid);
  const q = (await call('GET', '/staff/market/order-reports', s)).body;
  assert.equal(q[0].order.id, oid); assert.equal(q[0].reports[0].reason, 'Unzulässiger Inhalt'); assert.equal(q[0].order.canBlock, true);
  assert.equal((await call('GET', '/staff/market/order-reports', d.token)).status >= 401, true);
  const r = await call('POST', `/staff/market/order-reports/${oid}/close`, s, { block: true, note: 'Verbotene Ware laut Foto.' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(one('SELECT status, cancelled_by FROM orders WHERE id = ?', oid)!.cancelled_by, 'staff');
  assert.equal(pay(oid)!.status, 'released', 'Vormerkung freigegeben');
  assert.equal((await call('GET', '/staff/market/order-reports', s)).body.length, 0);
});

test('Buchen, Anbieten und Auszahlen nur mit bestätigter E-Mail-Adresse und Handynummer', async () => {
  const c = await customer(), d = await courier();
  const oid = (await call('POST', '/orders', c.token, base())).body.id;
  run('UPDATE users SET email_verified = 0 WHERE id = ?', d.id);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).body.error, 'email_required');
  assert.equal((await call('POST', '/driver/payouts', d.token, {})).body.error, 'email_required');
  run('UPDATE users SET email_verified = 1, phone_verified = 0 WHERE id = ?', d.id);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).body.error, 'phone_required');
  run('UPDATE users SET phone_verified = 1 WHERE id = ?', d.id);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).status, 200);
  const f = (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  run('UPDATE users SET email_verified = 0 WHERE id = ?', c.id);
  assert.equal((await call('POST', `/orders/${oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true })).body.error, 'email_required');
  run('UPDATE users SET email_verified = 1 WHERE id = ?', c.id);
  assert.equal((await call('POST', `/orders/${oid}/offers/${f.id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
});

test('Adresse und Kontakt erst nach bestätigter Zahlung', async () => {
  const c = await customer(), d = await courier();
  assert.equal((await call('POST', '/orders', c.token, base({ notes: 'Ruf an: 0151 2345678' }))).body.error, 'contact_blocked');
  const oid = await book(c, d, 20);
  let v = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.equal(v.pickup.street, 'Rheinstraße 40'); assert.equal(v.pickup.sellerPhone, '+491519988776');
  assert.equal(v.drop.street, undefined, 'Lieferadresse erst nach der Abholung');
  run(`UPDATE payments SET status = 'released' WHERE order_id = ?`, oid);
  v = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.equal(v.pickup.street, undefined); assert.equal(v.pickup.sellerPhone, undefined); assert.equal(v.pickup.district, 'Darmstadt-Mitte');
  assert.equal((await call('POST', `/threads/${encodeURIComponent('order:' + oid)}/messages`, c.token, { body: 'Meine Nummer: 0151 2345678' })).body.error, 'contact_blocked', 'Kontakt erst nach der Zahlung');
  run(`UPDATE payments SET status = 'authorized' WHERE order_id = ?`, oid);
  const say = (body: string) => call('POST', `/threads/${encodeURIComponent('order:' + oid)}/messages`, c.token, { body });
  assert.equal((await say('Klingel defekt, ruf kurz an: 0151 2345678')).status, 200, 'nach der Zahlung erlaubt');
  assert.equal((await say('Bitte klingeln.')).status, 200);
});

test('Filter-Muster: erkennt Verschleierung, lässt normale Sätze durch', () => {
  for (const t of ['0151 2345678', '0 1 5 1 2 3 4 5 6 7 8'.replace('0 1 5 1', '0151'), '+49 151 234 567 89', 'null eins fünf eins zwei drei vier', 'max(at)gmail.com', 'schau auf www.beispiel.de', 'https://t.co/x', 'schreib mir bei Telegram', 'PayPal geht auch', 'mein-shop.de'])
    assert.ok(contactFindings(t).length, t);
  for (const t of ['Kann ich bar bezahlen?', 'Ich zahle dir das bar', 'ohne die App bezahlen', 'an BringMove vorbei buchen', 'Gebühr sparen', 'Gib mir deine Nummer'])
    assert.ok(bypassFindings(t).length, t);
  for (const t of ['Ist der Barhocker noch da?', 'Termin am 05.01.2027 zwischen 10:00 und 12:00 Uhr', 'Der Schrank ist 200 x 90 x 60 cm', 'Passt 64283 nach 64289?', 'Kann der Kurier direkt an die Haustür kommen?', 'Ich habe zwei Kartons und drei Taschen', 'Steht auf bringmove.de', 'Zahlt man den Aufpreis für das Tragen extra?', 'Ist die Bar im Wohnzimmer zerlegt?'])
    assert.deepEqual([...contactFindings(t), ...bypassFindings(t)], [], t);
});

test('Jahressummen je Anbieter: Kalenderjahr, Anzahl, Umsatz – mehrfaches Berechnen ändert nichts', async () => {
  const c = await customer(), d = await courier();
  await deliver(c, d, await book(c, d, 50));
  const b = await book(c, d, 30, { slot: '14:00–16:00' }); await deliver(c, d, b);
  await call('POST', `/orders/${b}/tip`, c.token, { amount: 5 });
  const y = Number(berlinDate().slice(0, 4));
  const want = [{ year: y, transactions: 2, revenue: 80, fee: 6.4, tips: 5, threshold: false }];
  assert.deepEqual(yearTotals(d.id), want); refreshProvider(d.id); refreshProvider(d.id); assert.deepEqual(yearTotals(d.id), want);
  assert.deepEqual((await call('GET', '/driver/earnings', d.token)).body.years, want);
  run('UPDATE orders SET delivered_at = ? WHERE id = ?', Date.UTC(y - 1, 11, 31, 22, 30), b); // 31.12., 23:30 Uhr in Berlin
  refreshProvider(d.id); assert.deepEqual(yearTotals(d.id).map(t => [t.year, t.transactions, t.revenue]), [[y, 1, 50], [y - 1, 1, 30]]);
  assert.deepEqual((await call('GET', '/driver/earnings', d.token)).body.rolling, { transactions: 2, revenue: 80 }, 'letzte 12 Monate über den Jahreswechsel');
  const s = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token;
  assert.equal((await call('GET', `/staff/provider-years?year=${y}`, s)).body.providers.find((p: any) => p.id === d.id).revenue, 50);
  assert.ok((await call('GET', '/staff/provider-years', d.token)).status >= 401);
});

test('Prüfstand: nichts gilt als geprüft, solange der Ausweis fehlt oder die Prüfung läuft', async () => {
  const d = await register('driver', 'Kai');
  const checks = async (t: string) => (await call('GET', '/me', t)).body.driver.checks;
  assert.deepEqual(await checks(d.token), { id: 'missing', selfie: 'missing', vehicle: 'missing' });
  run(`UPDATE drivers SET verification = 'pending', modes = 'bike' WHERE user_id = ?`, d.id);
  assert.deepEqual(await checks(d.token), { id: 'checking', selfie: 'checking', vehicle: null });
  run(`UPDATE drivers SET verification = 'verified', selfie_status = 'due' WHERE user_id = ?`, d.id);
  assert.deepEqual(await checks(d.token), { id: 'ok', selfie: 'due', vehicle: null });
});

test('Externer Prüfdienst ohne Anschluss lehnt ab, statt freizugeben', async () => {
  const { kycProvider } = await import('../src/kyc.ts'); const { config } = await import('../src/config.ts');
  config.kycProvider = 'extern';
  try { assert.throws(() => kycProvider().start('u1'), /nicht verfügbar/); } finally { config.kycProvider = 'manual'; }
});

test('Migrationen: laufende Direktzahlungs-Testaufträge auf Gesamtbetrag, nur echte Bestätigungen übernommen', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users VALUES ('a'),('b');
    CREATE TABLE orders (id TEXT, status TEXT, price_cents INTEGER, service_cents INTEGER, fee_percent REAL, settlement TEXT);
    INSERT INTO orders VALUES ('lauf','confirmed',5000,299,0,'direct'),('echt','confirmed',5000,299,0,'direct'),('fertig','delivered',4000,299,0,'direct'),('alt','confirmed',3000,200,10,NULL);
    CREATE TABLE payments (id TEXT, order_id TEXT, amount_cents INTEGER, status TEXT, test INTEGER, captured_at INTEGER);
    INSERT INTO payments VALUES ('1','lauf',299,'captured',1,5),('2','echt',299,'captured',0,5),('3','fertig',299,'captured',1,5),('4','alt',3200,'authorized',1,NULL);
    CREATE TABLE drivers (user_id TEXT, courier_status TEXT, duties_confirmed_at INTEGER, insurance_confirmed_at INTEGER, independent_confirmed_at INTEGER);
    INSERT INTO drivers VALUES ('a','commercial',7,8,9),('b',NULL,NULL,NULL,NULL);`);
  for (const id of ['2026-12-21-09-platform-payment', '2026-12-21-10-courier-confirmations', '2026-12-21-11-provider-year-totals']) MIGRATIONS.find(m => m.id === id)!.up(db as any);
  assert.deepEqual(db.prepare('SELECT order_id o, amount_cents a, status s FROM payments ORDER BY id').all().map((r: any) => [r.o, r.a, r.s]),
    [['lauf', 5299, 'authorized'], ['echt', 299, 'captured'], ['fertig', 299, 'captured'], ['alt', 3200, 'authorized']]);
  assert.deepEqual(db.prepare('SELECT id i, fee_percent f FROM orders ORDER BY id').all().map((r: any) => [r.i, r.f]), [['alt', 10], ['echt', 0], ['fertig', 0], ['lauf', 8]]);
  assert.deepEqual(db.prepare('SELECT checkbox_key k, text_version v, accepted_at t, courier_status s FROM courier_confirmations ORDER BY checkbox_key').all().map((r: any) => [r.k, r.v, r.t, r.s]),
    [['duties', 'altbestand', 7, 'commercial'], ['insurance', 'altbestand', 8, 'commercial']]);
});

test('Hinweise in Stufen: höchstens einer je Stufe, Lesebestätigung mit Zeitpunkt, kein Einfluss auf Aufträge', async () => {
  const { hintsOf, raiseHint } = await import('../src/hints.ts');
  const c = await customer(), d = await courier('later', ['car']), y = Number(berlinDate().slice(0, 4));
  const set = (n: number, cents: number) => { run('DELETE FROM provider_year_totals WHERE user_id = ?', d.id); run('INSERT INTO provider_year_totals VALUES (?,?,?,?,0,0,0)', d.id, y, n, cents); raiseHint(d.id); };
  const open = async () => (await call('GET', '/me', d.token)).body.driver.hint;
  // Ohne Gewerbe gibt es statt der Hinweise die Jahresgrenze (privatelimit.ts)
  const p = await courier('none', ['car']); run('INSERT INTO provider_year_totals VALUES (?,?,?,?,0,0,0)', p.id, y, 30, 900_00); raiseHint(p.id);
  assert.equal(hintsOf(p.id).length, 0);
  set(9, 699_99); assert.equal(await open(), null);
  set(3, 700_00); set(4, 750_00);
  let h = await open(); assert.equal(h.stage, 1); assert.match(h.text, /ändert nichts an deinem Konto/); assert.equal(hintsOf(d.id).length, 1);
  assert.equal(one(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND type = 'hint'`, d.id)!.n, 1);
  assert.equal((await call('POST', `/driver/hints/${h.id}/confirm`, d.token, {})).status, 400);
  const other = await courier(); assert.equal((await call('POST', `/driver/hints/${h.id}/confirm`, other.token, { confirm: true })).status, 404);
  const at = (await call('POST', `/driver/hints/${h.id}/confirm`, d.token, { confirm: true })).body.confirmedAt; assert.ok(at > 0);
  assert.equal((await call('POST', `/driver/hints/${h.id}/confirm`, d.token, { confirm: true })).body.confirmedAt, at, 'erster Zeitpunkt bleibt');
  assert.equal(await open(), null);
  set(30, 100_00); h = await open(); assert.equal(h.stage, 3, 'Stufe 2 übersprungen'); set(25, 1500_00); assert.equal(hintsOf(d.id).length, 2);
  // Ungelesen: Aufträge sehen, anbieten und online bleiben geht unverändert
  const oid = (await call('POST', '/orders', c.token, base({ slot: '16:00–18:00' }))).body.id;
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).status, 200);
});

test('Meldungen: Ampel nach Grund, Rot zuerst, Team kann umstufen', async () => {
  const s = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token;
  const c = await customer(), a = await courier(), b = await courier();
  assert.equal((await call('POST', `/users/${a.id}/report`, c.token, { reason: 'other' })).status, 200);
  assert.equal((await call('POST', `/users/${b.id}/report`, c.token, { reason: 'fraud' })).status, 200);
  const q = async () => (await call('GET', '/staff/market/user-reports', s)).body.filter((x: any) => [a.id, b.id].includes(x.user.id));
  let l = await q(); assert.deepEqual(l.map((x: any) => [x.user.id, x.triage]), [[b.id, 'red'], [a.id, 'green']]);
  const rid = l[0].reports[0].id;
  assert.equal((await call('POST', `/staff/reports/${rid}/triage`, s, { triage: 'blau' })).status, 400);
  assert.ok((await call('POST', `/staff/reports/${rid}/triage`, c.token, { triage: 'green' })).status >= 401);
  assert.equal((await call('POST', `/staff/reports/${rid}/triage`, s, { triage: 'yellow' })).status, 200);
  l = await q(); assert.equal(l[0].triage, 'yellow');
  assert.equal(one('SELECT blocked_at FROM users WHERE id = ?', b.id)!.blocked_at, null);
});

test('Kurier-Abo ist nur vorbereitet: Tarife ohne Preis, Abschluss gesperrt', async () => {
  const d = await courier();
  const r = (await call('GET', '/driver/subscription', d.token)).body;
  assert.equal(r.open, false); assert.deepEqual(r.plans.map((p: any) => [p.id, p.price]), [['car', null], ['bike', null], ['foot', null]]); assert.equal(r.current, null);
  assert.equal((await call('POST', '/driver/subscription', d.token, { plan: 'car' })).body.error, 'subscription_closed');
  assert.equal(one('SELECT COUNT(*) n FROM courier_subscriptions')!.n, 0);
});

test('Bestätigung von E-Mail und Handynummer: in der Demo abschaltbar, im Live-Betrieb nie', async () => {
  const { config } = await import('../src/config.ts'); const { execFileSync } = await import('node:child_process');
  const c = await register('customer', 'Kim', false);
  assert.equal((await call('POST', '/orders', c.token, base())).body.error, 'registration_incomplete');
  config.contactCheck = false;
  try {
    assert.equal((await call('POST', '/orders', c.token, base())).status, 200);
    const me = (await call('GET', '/me', c.token)).body; assert.equal(me.contactCheck, false); assert.deepEqual(me.registration, { steps: 2, done: 2 }); assert.equal(me.phoneVerified, false);
  } finally { config.contactCheck = true; }
  const src = `try { const { config } = await import(${JSON.stringify(new URL('../src/config.ts', import.meta.url).href)}); console.log('check=' + config.contactCheck); } catch (e) { console.log(String(e)); }`;
  const out = (env: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { env: { PATH: process.env.PATH, NODE_ENV: env, CONTACT_CHECK: 'off', JWT_SECRET: 'x'.repeat(40) } as any, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  assert.match(out('development'), /check=false/); assert.match(out('production'), /check=true/);
});
