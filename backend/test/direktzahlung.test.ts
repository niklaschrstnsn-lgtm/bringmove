/* Reine Vermittlung (Eigentümer 21.12.2026): Lieferpreis direkt zwischen Auftraggeber und Kurier, über BringMove nur 2,99 € Servicegebühr.
 * Dazu: Kurierstatus privat/gewerblich, freie Preise, keine Bankdaten, Aufträge melden. */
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
delete process.env.SETTLEMENT; // Standard: Direktzahlung (die älteren Tests laufen mit dem früheren Modell, package.json)
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { one } = await import('../src/db.ts');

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
async function register(role: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email: `direkt${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${3000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return { token: r.body.token as string, id: r.body.user.id as string };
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
  const r = await call('POST', '/driver/onboarding', t, { trade, modes, insuranceConfirmed: true, dutiesConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', ...(car ? { vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)] } : {}), idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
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
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token);
  await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: pickup_code, photoIds: [await upload(d.token), await upload(d.token)] });
  await call('POST', `/orders/${oid}/arrive-dropoff`, d.token);
  const code = (await call('POST', `/orders/${oid}/reveal-code`, c.token)).body.deliveryCode;
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code, photoIds: [await upload(d.token), await upload(d.token)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
const pay = (oid: string) => one('SELECT amount_cents, status, refunded_cents FROM payments WHERE order_id = ?', oid);

test('Buchung zieht nur 2 € ein; Lieferpreis läuft nicht über BringMove, keine Provision, kein Guthaben', async () => {
  assert.deepEqual((await call('GET', '/meta')).body.fees, { serviceFee: 2.99, commissionPercent: 0, settlement: 'direct' });
  const c = await customer(), d = await courier();
  const oid = await book(c, d, 50);
  assert.deepEqual({ ...pay(oid) }, { amount_cents: 299, status: 'captured', refunded_cents: 0 }, 'nur die Servicegebühr, sofort');
  await deliver(c, d, oid);
  assert.equal(pay(oid)!.amount_cents, 299);
  const o = one('SELECT price_cents, service_cents, fee_percent, fee_cents, driver_earning_cents, settlement FROM orders WHERE id = ?', oid)!;
  assert.deepEqual({ ...o }, { price_cents: 5000, service_cents: 299, fee_percent: 0, fee_cents: null, driver_earning_cents: null, settlement: 'direct' });
  const e = (await call('GET', '/driver/earnings', d.token)).body;
  assert.equal(e.available, 0); assert.equal(e.week.total, 50); assert.equal(e.direct.rides, 1); assert.equal(e.direct.total, 50);
  const kunde = (await call('GET', `/orders/${oid}/receipt`, c.token)).body, kurier = (await call('GET', `/orders/${oid}/receipt`, d.token)).body;
  assert.equal(kunde.settlement, 'direct'); assert.equal(kunde.deliveryPrice, 50); assert.equal(kunde.serviceFee, 2.99); assert.match(kunde.note, /direkt/);
  assert.equal(kurier.deliveryPrice, 50); assert.equal(kurier.fee, undefined);
  const view = (await call('GET', `/orders/${oid}`, c.token)).body;
  assert.equal(view.settlement, 'direct'); assert.equal(view.deliveryPrice, 50); assert.equal(view.serviceFee, 2.99); assert.equal(view.price, 52.99);
  assert.equal((await call('POST', `/orders/${oid}/tip`, c.token, { amount: 5 })).body.error, 'direct_payment');
});

test('Storno vor der Abholung erstattet die Servicegebühr – durch Kunde und durch Kurier', async () => {
  const c = await customer(), d = await courier();
  const a = await book(c, d, 30);
  assert.equal((await call('POST', `/orders/${a}/cancel`, c.token)).status, 200);
  assert.deepEqual({ ...pay(a) }, { amount_cents: 299, status: 'refunded', refunded_cents: 299 });
  const b = await book(c, d, 30, { slot: '14:00–16:00' });
  const r = await call('POST', `/orders/${b}/driver-cancel`, d.token, { reason: 'Krank' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(pay(b)!.status, 'refunded');
  assert.equal(one('SELECT settlement FROM orders WHERE id = ?', b)!.settlement, null, 'Anfrage wieder offen');
});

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

test('Kurierstatus: privat nur mit Auto, Rad/zu Fuß gewerblich; Status und Zeitpunkte gespeichert', async () => {
  assert.equal((await courier('none', ['bike'], 400) as any).error, 'mode_trade');
  assert.equal((await courier('neighbor', ['foot'], 400) as any).error, 'trade');
  const p = await courier('none', ['car']), g = await courier('later', ['foot', 'bike']);
  assert.equal((await call('PATCH', '/driver/modes', p.token, { modes: ['bike'] })).body.error, 'mode_trade');
  const row = (id: string) => one('SELECT courier_status, duties_confirmed_at, insurance_confirmed_at FROM drivers WHERE user_id = ?', id)!;
  assert.equal(row(p.id).courier_status, 'private_cost_sharing'); assert.equal(row(g.id).courier_status, 'commercial');
  assert.ok(row(g.id).duties_confirmed_at > 0 && row(g.id).insurance_confirmed_at > 0);
  assert.equal((await call('POST', '/driver/listings', p.token, {})).body.error, 'trade_required');
});

test('Keine Bankdaten: Auszahlungskonto und Auszahlung abgelehnt, altes Konto löschbar', async () => {
  const d = await courier();
  const r = await call('PUT', '/driver/payout-account', d.token, { holder: 'Kai Test', iban: 'DE89370400440532013000', password: 'Sicher!Passwort1' });
  assert.equal(r.status, 410); assert.equal(one('SELECT COUNT(*) n FROM payout_accounts WHERE user_id = ?', d.id)!.n, 0);
  assert.equal((await call('POST', '/driver/payouts', d.token, {})).status, 410);
  assert.equal((await call('DELETE', '/driver/payout-account', d.token)).status, 200);
});

test('Auftrag melden: Warteschlange, Sperren beendet den Auftrag und erstattet die Servicegebühr', async () => {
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
  assert.equal(pay(oid)!.status, 'refunded');
  assert.equal((await call('GET', '/staff/market/order-reports', s)).body.length, 0);
});

test('Erstattung durch das Team: höchstens die Servicegebühr, keine Rückforderung an den Kurier', async () => {
  const s = (await call('POST', '/staff/login', undefined, { email: 'chef@bringmove.de', password: 'Sicher!Passwort1' })).body.token;
  const c = await customer(), d = await courier(), oid = await book(c, d, 40);
  await deliver(c, d, oid);
  assert.equal((await call('POST', `/staff/orders/${oid}/refunds`, s, { reason: 'Schaden gemeldet', amount: 10 })).body.error, 'amount');
  assert.equal((await call('POST', `/staff/orders/${oid}/refunds`, s, { reason: 'Schaden gemeldet', liability: 'driver', liabilityNote: 'Fotos zeigen Schaden', statementDays: 7 })).body.error, 'liability');
  const r = await call('POST', `/staff/orders/${oid}/refunds`, s, { reason: 'Kulanz nach Beschwerde' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.amount, 2.99); assert.equal(r.body.pricePart, 0); assert.equal(r.body.servicePart, 2.99);
});

test('Migration: bestehende Aufträge bleiben im früheren Modell, Nachbarschaftshilfe wird gewerblich mit offenem Nachweis', async () => {
  const { MIGRATIONS } = await import('../src/migrations.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE orders (id TEXT, status TEXT); INSERT INTO orders VALUES ('o1','confirmed');
    CREATE TABLE drivers (user_id TEXT, account_type TEXT, trade_status TEXT); INSERT INTO drivers VALUES ('a','individual','neighbor'),('b','individual','none'),('c','company',NULL),('d','individual',NULL),('e','employee',NULL);`);
  MIGRATIONS.find(m => m.id === '2026-12-21-08-direct-settlement')!.up(db as any);
  assert.equal((db.prepare('SELECT settlement FROM orders').get() as any).settlement, null);
  assert.deepEqual(db.prepare('SELECT trade_status t, courier_status c FROM drivers ORDER BY user_id').all().map((r: any) => [r.t, r.c]),
    [['later', 'commercial'], ['none', 'private_cost_sharing'], [null, 'commercial'], [null, null], [null, null]]);
});
