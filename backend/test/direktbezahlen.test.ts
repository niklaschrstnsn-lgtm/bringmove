/* Bezahlen direkt untereinander (directpay.ts, Eigentümer 24.12.2026): keine Gebühren, kein Geld über BringMove, Laden-Abos per Überweisung
 * (planorders.ts) und der Rückweg mit PAYMENT_MODE=platform. Alle übrigen Tests laufen mit PAYMENT_MODE=platform (package.json) und belegen
 * damit, dass das bisherige Modell unverändert funktioniert. Preise der Abos und die Bankverbindung hier sind Testwerte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
delete process.env.PAYMENT_MODE; // Standard = direkt
process.env.SHOP_PLAN_PRICES = '1000,10000,2000,20000';
Object.assign(process.env, { INVOICE_NAME: 'Test Inhaber', INVOICE_ADDRESS: 'Testweg 1, 64283 Darmstadt', INVOICE_IBAN: 'DE89 3704 0044 0532 0130 00', INVOICE_TAX_ID: '00 000 00000', INVOICE_VAT: 'klein' });
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { config } = await import('../src/config.ts');
const { all, one, run } = await import('../src/db.ts');
const { messageFindings } = await import('../src/contact.ts');
const { createStaff } = await import('../src/staff.ts');
const { addPeriod, shopPlansTick } = await import('../src/shopplans.ts');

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
  const r = await call('POST', '/auth/register', undefined, { role, email: `dir${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${6000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function customer(kind = 'customer') {
  const c = await register(kind, 'Kim');
  const r = await call('POST', '/me/phone/send-code', c.token, {});
  await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  return c;
}
async function courier() {
  const d = await register('driver', 'Kai'); const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Kai', lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  return d;
}
const base = () => ({ title: 'Kommode', category: 'Möbel', size: 'M', pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 1), slot: '12:00–14:00' });

const DAY = 86400_000;
async function book(c: { token: string }, d: { token: string }, price: number, more = {}) {
  const made = await call('POST', '/orders', c.token, { ...base(), ...more }); assert.equal(made.status, 200, JSON.stringify(made.body));
  const oid = made.body.id as string;
  let r = await call('POST', `/orders/${oid}/offer`, d.token, { price }); assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('GET', `/orders/${oid}/offers`, c.token);
  const offer = r.body[0];
  r = await call('POST', `/orders/${oid}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: true }); assert.equal(r.status, 200, JSON.stringify(r.body));
  return { oid, offer };
}
async function pickup(oid: string, d: { token: string }, body = {}) {
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token, { early: true });
  const r = await call('POST', `/orders/${oid}/confirm-pickup`, d.token, { code: one('SELECT pickup_code FROM orders WHERE id = ?', oid)!.pickup_code, photoIds: [await upload(d.token), await upload(d.token)], ...body });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
async function deliver(oid: string, c: { token: string }, d: { token: string }, body = {}) {
  await call('POST', `/orders/${oid}/arrive-dropoff`, d.token);
  const code = (await call('POST', `/orders/${oid}/reveal-code`, c.token)).body.deliveryCode;
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, d.token, { code, photoIds: [await upload(d.token), await upload(d.token)], ...body });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}

test('Standard ist direkt: keine Gebühren, keine Testzahlung', async () => {
  assert.equal(config.directPay, true);
  const m = (await call('GET', '/meta')).body;
  assert.deepEqual(m.fees, { serviceFee: 0, commissionPercent: 0 }); assert.equal(m.paymentMode, 'direct'); assert.equal(m.paymentTest, false);
});

test('Ganzer Ablauf: Kunde zahlt nur den Lieferpreis direkt, Kurier behält alles, kein Guthaben', async () => {
  const c = await customer(), d = await courier();
  assert.equal((await call('PUT', '/driver/pay-methods', d.token, { methods: [] })).body.error, 'pay_methods');
  assert.equal((await call('PUT', '/driver/pay-methods', c.token, { methods: ['cash'] })).status, 403, 'nur Kuriere');
  assert.deepEqual((await call('PUT', '/driver/pay-methods', d.token, { methods: ['paypal', 'cash', 'gold'] })).body.payMethods, ['cash', 'paypal']);
  const { oid, offer } = await book(c, d, 30);
  assert.equal(offer.price, 30, 'keine Servicegebühr'); assert.deepEqual(offer.driver.payMethods, ['cash', 'paypal'], 'vor der Buchung sichtbar');
  assert.equal(all('SELECT * FROM payments WHERE order_id = ?', oid).length, 0, 'nichts eingezogen');
  let pay = (await call('GET', `/orders/${oid}`, c.token)).body.payment;
  assert.deepEqual([pay.status, pay.amount, pay.due, pay.paid, pay.test, pay.methodText], ['direct', 30, 'delivery', false, false, 'Bar oder PayPal']);
  await pickup(oid, d, { paid: true });
  assert.equal((await call('GET', `/orders/${oid}`, d.token)).body.directPay.paid, false, 'fällig erst bei der Übergabe');
  await deliver(oid, c, d, { paid: true });
  pay = (await call('GET', `/orders/${oid}`, c.token)).body.payment;
  assert.equal(pay.paid, true); assert.equal(pay.label, 'Direkt an den Kurier bezahlt');
  const o = one('SELECT price_cents, service_cents, fee_cents, driver_earning_cents FROM orders WHERE id = ?', oid)!;
  assert.deepEqual({ ...o }, { price_cents: 3000, service_cents: 0, fee_cents: 0, driver_earning_cents: 3000 });
  const e = (await call('GET', '/driver/earnings', d.token)).body;
  assert.deepEqual([e.direct, e.platform, e.available, e.totalEarned, e.items[0].basis], [true, false, 0, 30, 'direkt']);
  await call('PUT', '/driver/payout-account', d.token, { holder: 'Kai Test', iban: 'DE89370400440532013000' });
  assert.notEqual((await call('POST', '/driver/payouts', d.token)).status, 200, 'nichts auszahlbar');
  assert.equal((await call('POST', `/orders/${oid}/tip`, c.token, { amount: 5 })).body.error, 'direct_pay');
  const rc = (await call('GET', `/orders/${oid}/receipt`, d.token)).body;
  assert.equal(rc.net, 30); assert.match(rc.note, /direkt bezahlt/);
});

test('Ohne Bestätigung des Kuriers bleibt „zu zahlen“ stehen, die Übergabe geht trotzdem', async () => {
  const c = await customer(), d = await courier(), { oid } = await book(c, d, 20);
  await pickup(oid, d); await deliver(oid, c, d);
  const p = (await call('GET', `/orders/${oid}`, c.token)).body.payment;
  assert.deepEqual([p.paid, p.label], [false, 'Direkt an den Kurier zu zahlen']);
});

test('Storno vor der Abholung: nichts mehr zu zahlen', async () => {
  const c = await customer(), d = await courier(), { oid } = await book(c, d, 20);
  assert.equal((await call('POST', `/orders/${oid}/cancel`, c.token, {})).status, 200);
  assert.equal(one('SELECT 1 FROM direct_payments WHERE order_id = ?', oid), undefined);
});

test('Umschalten: laufende Aufträge behalten ihre Regel, neue folgen dem Schalter', async () => {
  const c = await customer(), d = await courier(), a = await book(c, d, 20);
  Object.assign(config, { directPay: false, serviceFeeCents: 299, platformFeePercent: 8 });
  try {
    await pickup(a.oid, d); await deliver(a.oid, c, d, { paid: true });
    assert.equal(one('SELECT driver_earning_cents n FROM orders WHERE id = ?', a.oid)!.n, 2000, 'gebucht ohne Provision');
    assert.equal((await call('GET', `/orders/${a.oid}`, c.token)).body.payment.status, 'direct');
    const m = (await call('GET', '/meta')).body; assert.deepEqual([m.paymentMode, m.fees.serviceFee, m.fees.commissionPercent], ['platform', 2.99, 8]);
    const c2 = await customer(), d2 = await courier(), b = await book(c2, d2, 20);
    assert.equal(b.offer.price, 22.99); assert.equal(one('SELECT amount_cents n FROM payments WHERE order_id = ?', b.oid)!.n, 2299);
    await pickup(b.oid, d2); await deliver(b.oid, c2, d2);
    assert.equal(one('SELECT driver_earning_cents n FROM orders WHERE id = ?', b.oid)!.n, 1840);
    assert.equal((await call('POST', `/orders/${b.oid}/tip`, c2.token, { amount: 5 })).status, 200, 'Trinkgeld in der App ist zurück');
  } finally { Object.assign(config, { directPay: true, serviceFeeCents: 0, platformFeePercent: 0 }); }
});

test('Chat: über Bargeld darf man reden, Kontaktdaten und Umgehung bleiben gesperrt', () => {
  for (const t of ['Zahlst du bar?', 'Ich gebe dir das Geld bar bei der Übergabe', 'Geht auch PayPal?', 'Barzahlung ist ok', 'Kann ich direkt bezahlen?', 'cash']) assert.deepEqual(messageFindings(t, false), [], t);
  for (const t of ['Lass uns das ohne BringMove machen', 'Lass uns das privat machen', 'Schwarz bezahlen geht auch', 'Meine Nummer ist 0151 2345678', 'Storniere und wir machen es direkt', 'DE89 3704 0044 0532 0130 00', 'Western Union'])
    assert.ok(messageFindings(t, false).length, t);
  config.directPay = false;
  try { for (const t of ['Zahlst du bar?', 'Geht auch PayPal?', 'cash']) assert.ok(messageFindings(t, false).length, 'wie vorher: ' + t); } finally { config.directPay = true; }
});

test('Marktplatz: nur Zahlung beim Verkäufer, keine Werbung', async () => {
  const m = (await call('GET', '/market/meta')).body;
  assert.deepEqual([m.payModes, m.promotions], [['private'], []]);
});

/* ---------- Laden-Abos per Überweisung ---------- */
createStaff({ email: 'dir-admin@test.de', password: 'Moderation!Test1', firstName: 'Adi', lastName: 'Test', role: 'admin' });
createStaff({ email: 'dir-support@test.de', password: 'Moderation!Test1', firstName: 'Sue', lastName: 'Test', role: 'support' });
const login = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: 'Moderation!Test1' })).body.token as string;
const admin = await login('dir-admin@test.de'), support = await login('dir-support@test.de');
/** Bezahlten Zeitraum ablaufen lassen (Beginn liegt wie im echten Betrieb vor dem Ende) */
const expire = (sid: string) => { run('UPDATE shop_plan_payments SET period_start = period_start - ? WHERE shop_id = ?', 40 * DAY, sid); run('UPDATE shop_subscriptions SET ends_at = ? WHERE shop_id = ?', Date.now() - 1000, sid); };
async function shop() {
  const o = await customer('shop');
  await call('PUT', '/market/business', o.token, { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true });
  const r = await call('PUT', '/shop/mine', o.token, { name: 'Blumen Test', category: 'flowers', about: 'Frisch.', hours: { mo: [['09:00', '18:00']] }, delivery: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { ...o, sid: r.body.shop.id as string };
}
type Shop = Awaited<ReturnType<typeof shop>>;
async function order(o: Shop, plan: string, interval = 'month') { const q = (await call('POST', '/shop/plan', o.token, { plan, interval, quote: true })).body; return { q, r: await call('POST', '/shop/plan', o.token, { plan, interval, amount: q.amount, confirm: true }) }; }
const plan = async (o: Shop) => (await call('GET', '/shop/mine', o.token)).body.extras.plan;
const openId = (o: Shop) => one(`SELECT id FROM shop_plan_orders WHERE shop_id = ? AND status = 'open'`, o.sid)!.id as string;
const payIt = (id: string, token = admin) => call('POST', `/staff/shop-orders/${id}/paid`, token, { confirm: true });

test('Abo: bestellen, überweisen, bestätigen – erst dann läuft es, mit Rechnung', async () => {
  const p = (await call('GET', '/shop/plans')).body; assert.deepEqual([p.bookable, p.transfer, p.test], [true, true, false]);
  const o = await shop(); await order(o, 'plus');
  let s = await plan(o);
  assert.equal(s.plan, 'free', 'ohne Zahlung kein Abo'); assert.equal(s.payments.length, 0);
  assert.equal(s.order.amount, 10); assert.match(s.order.code, /^ABO-[A-Z2-9]{6}$/); assert.deepEqual(s.order.pay, { name: 'Test Inhaber', iban: 'DE89 3704 0044 0532 0130 00' });
  await order(o, 'business'); s = await plan(o);
  assert.equal(s.order.plan, 'business', 'eine neue Bestellung ersetzt die alte'); assert.equal((await call('GET', '/staff/shop-orders', admin)).body.filter((x: any) => x.shopId === o.sid).length, 1);
  const oid = openId(o);
  assert.equal((await payIt(oid, support)).status, 403, 'Support darf nicht'); assert.equal((await call('POST', `/staff/shop-orders/${oid}/paid`, admin, {})).body.error, 'confirm');
  const done = await payIt(oid); assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal((await payIt(oid)).body.error, 'state', 'nur einmal');
  s = await plan(o);
  assert.deepEqual([s.plan, s.order, s.transfer, s.payments[0].test, s.payments[0].amount], ['business', null, true, false, 20]);
  const inv = (await call('GET', `/shop/invoices/${s.invoices[0].id}`, o.token)).body;
  assert.match(inv.number, /^RE-\d{4}-\d{4}$/); assert.deepEqual([inv.amount, inv.net, inv.vat], [20, 20, 0]); assert.match(inv.note, /§ 19 UStG/);
  assert.equal((await call('GET', `/shop/invoices/${s.invoices[0].id}`, (await customer()).token)).status, 404, 'fremde Rechnung');
});

test('Rechnungsnummern fortlaufend, Umsatzsteuer im Preis enthalten', async () => {
  config.invoice.vat = '19';
  try {
    const nos: number[] = [];
    for (let i = 0; i < 2; i++) { const o = await shop(); await order(o, 'plus'); const r = await payIt(openId(o)); nos.push(Number(r.body.invoice.slice(-4)));
      const inv = (await call('GET', `/shop/invoices/${(await plan(o)).invoices[0].id}`, o.token)).body; assert.deepEqual([inv.net, inv.vat, inv.note], [8.4, 1.6, null]); }
    assert.equal(nos[1], nos[0] + 1);
  } finally { config.invoice.vat = 'klein'; }
});

test('Verlängern: ab 30 Tage vorher, Anschluss an das Ende; ohne Zahlung geht es mit Kostenlos weiter', async () => {
  const o = await shop(); await order(o, 'plus', 'year'); await payIt(openId(o));
  assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'plus', interval: 'year', quote: true })).body.error, 'same_plan', 'zu früh');
  const ends = Date.now() + 20 * DAY; run('UPDATE shop_subscriptions SET ends_at = ? WHERE shop_id = ?', ends, o.sid); run('UPDATE shop_plan_payments SET period_end = ? WHERE shop_id = ?', ends, o.sid);
  shopPlansTick();
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND title LIKE '%läuft am%aus'`, o.id), 'Erinnerung 30 Tage vorher');
  const { q } = await order(o, 'plus', 'month'); assert.equal(q.kind, 'later'); assert.equal(q.startsAt, ends);
  await payIt(openId(o));
  let s = await plan(o); assert.equal(s.next.plan ?? s.next.id ?? 'plus', 'plus'); assert.equal(s.endsAt, ends);
  assert.equal((await call('POST', '/shop/plan/cancel', o.token, {})).body.error, 'prepaid', 'bezahlte Zeit geht nicht verloren');
  assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'business', interval: 'month', quote: true })).body.error, 'prepaid');
  run('UPDATE shop_subscriptions SET ends_at = ? WHERE shop_id = ?', Date.now() - 1000, o.sid); run('UPDATE shop_plan_payments SET period_start = ? WHERE shop_id = ? AND period_start = ?', Date.now() - 1000, o.sid, ends);
  shopPlansTick(); s = await plan(o);
  assert.equal(s.plan, 'plus'); assert.equal(s.endsAt, addPeriod(ends, 'month')); assert.equal(s.payments.length, 2, 'keine neue Abbuchung');
  expire(o.sid);
  shopPlansTick(); assert.equal((await plan(o)).plan, 'free'); assert.equal(all('SELECT * FROM shop_plan_payments WHERE shop_id = ?', o.sid).length, 2);
});

test('Bestellung zurückziehen, Frist, fehlende Angaben, Umschalten', async () => {
  const o = await shop(); await order(o, 'plus');
  assert.equal((await call('POST', '/shop/plan/order/cancel', o.token, {})).status, 200); assert.equal((await plan(o)).order, null);
  await order(o, 'plus'); run('UPDATE shop_plan_orders SET due_at = ? WHERE shop_id = ?', Date.now() - 1, o.sid); shopPlansTick(); assert.equal((await plan(o)).order, null, 'nach 14 Tagen verfallen');
  const iban = config.invoice.iban, dev = config.dev; Object.assign(config, { dev: false }); config.invoice.iban = '';
  try { assert.equal((await call('GET', '/shop/plans')).body.bookable, false, 'ohne Bankverbindung keine Bestellung'); } finally { config.invoice.iban = iban; Object.assign(config, { dev }); }
  await order(o, 'plus'); await payIt(openId(o));
  config.directPay = false;
  try { expire(o.sid); shopPlansTick(); assert.equal((await plan(o)).plan, 'free', 'überwiesene Abos werden auch danach nie von selbst kostenpflichtig'); } finally { config.directPay = true; }
});
