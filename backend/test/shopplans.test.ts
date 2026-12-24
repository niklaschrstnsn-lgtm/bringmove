/* Laden-Abos (shopplans.ts) und ihre Funktionen (shopextras.ts). Die Preise hier sind Testwerte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.SHOP_PLAN_PRICES = '1000,10000,2000,20000';
const { buildApp } = await import('../src/app.ts');
const { all, one, run } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { createStaff } = await import('../src/staff.ts');
const { addPeriod, shopPlansTick } = await import('../src/shopplans.ts');
const { holdUntil, shopReservationsTick } = await import('../src/shopextras.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp();
const DAY = 86400_000;
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
async function user(first: string, role = 'customer') {
  const r = await call('POST', '/auth/register', undefined, { role, email: `abo${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${5000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); confirmContact(r.body.user.id); run('UPDATE users SET phone_verified = 1 WHERE id = ?', r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
const base = { name: 'Blumen Test', category: 'flowers', about: 'Frisch.', hours: { mo: [['09:00', '18:00']], sa: [['10:00', '14:00']] }, delivery: true };
async function shop() {
  const o = await user('Berta', 'shop');
  await call('PUT', '/market/business', o.token, { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true });
  const r = await call('PUT', '/shop/mine', o.token, base); assert.equal(r.status, 200, JSON.stringify(r.body));
  run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, o.id);
  return { ...o, sid: r.body.shop.id as string };
}
type Shop = Awaited<ReturnType<typeof shop>>;
const quote = (o: Shop, plan: string, interval = 'month') => call('POST', '/shop/plan', o.token, { plan, interval, quote: true });
async function book(o: Shop, plan: string, interval = 'month') { const q = (await quote(o, plan, interval)).body; return call('POST', '/shop/plan', o.token, { plan, interval, amount: q.amount, confirm: true }); }
const plan = async (o: Shop) => (await call('GET', '/shop/mine', o.token)).body.extras.plan;
const end = (o: Shop, ms = 1000) => run('UPDATE shop_subscriptions SET ends_at = ? WHERE shop_id = ?', Date.now() - ms, o.sid);
const pays = (o: Shop) => all('SELECT * FROM shop_plan_payments WHERE shop_id = ? ORDER BY rowid', o.sid);
const add = (o: { token: string }, name: string, more = {}) => call('POST', '/shop/articles', o.token, { name, price: 5, ...more });
createStaff({ email: 'abo-admin@test.de', password: 'Moderation!Test1', firstName: 'Adi', lastName: 'Test', role: 'admin' });
createStaff({ email: 'abo-support@test.de', password: 'Moderation!Test1', firstName: 'Sue', lastName: 'Test', role: 'support' });
const login = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: 'Moderation!Test1' })).body.token as string;
const admin = await login('abo-admin@test.de');

test('Tarife: Preise kommen aus der Einstellung; ohne Preise und im Live-Betrieb mit Testgeld keine Buchung', async () => {
  let p = (await call('GET', '/shop/plans')).body;
  assert.deepEqual(p.plans.map((x: any) => [x.id, x.month, x.year, x.saving]), [['free', 0, null, null], ['plus', 10, 100, 20], ['business', 20, 200, 40]]);
  assert.equal(p.bookable, true);
  const o = await shop(), before = config.shopPlanPrices, dev = config.dev;
  config.shopPlanPrices = ''; p = (await call('GET', '/shop/plans')).body;
  assert.deepEqual([p.bookable, p.plans[1].month], [false, null]); assert.equal((await quote(o, 'plus')).body.error, 'plans_closed');
  config.shopPlanPrices = before; config.dev = false;
  assert.equal((await quote(o, 'plus')).body.error, 'plans_closed', 'live nie mit Testgeld');
  config.dev = dev;
});

test('Buchen: nur mit Bestätigung und angezeigtem Betrag, Testzahlung wird festgehalten', async () => {
  const o = await shop();
  assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'plus', interval: 'month', amount: 10 })).body.error, 'confirm');
  assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'plus', interval: 'month', amount: 1, confirm: true })).body.error, 'price_changed');
  assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'gold', interval: 'month' })).status, 400);
  assert.equal(pays(o).length, 0);
  const r = await book(o, 'plus'); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.mine.extras.plan.plan, r.body.mine.limits.articles], ['plus', 150]);
  assert.deepEqual(pays(o).map(p => [p.amount_cents, p.test]), [[1000, 1]]);
  assert.equal((await quote(o, 'plus')).body.error, 'same_plan');
});

test('Wechsel nach oben rechnet den Rest an, nach unten erst zum Ende; Jahr → Monat nach oben geht nicht', async () => {
  const o = await shop(); await book(o, 'plus');
  const t = Date.now(); run('UPDATE shop_plan_payments SET period_start = ?, period_end = ? WHERE shop_id = ?', t - 15 * DAY, t + 15 * DAY + 60_000, o.sid);
  const q = (await quote(o, 'business')).body; assert.deepEqual([q.kind, q.credit, q.amount], ['now', 5, 15]);
  await book(o, 'business'); assert.deepEqual(pays(o).map(p => [p.amount_cents, p.credit_cents]), [[1000, 0], [1500, 500]]);
  assert.equal((await quote(o, 'plus')).body.kind, 'later'); await book(o, 'plus');
  assert.deepEqual([(await plan(o)).plan, (await plan(o)).next.plan, pays(o).length], ['business', 'plus', 2], 'noch nichts bezahlt');
  end(o); shopPlansTick();
  assert.deepEqual([(await plan(o)).plan, (await plan(o)).next, pays(o).length], ['plus', null, 3]);
  const y = await shop(); await book(y, 'plus', 'year');
  assert.equal((await quote(y, 'business')).body.error, 'interval');
  const yq = (await quote(y, 'business', 'year')).body; assert.ok(yq.amount >= 100 && yq.amount <= 100.6, 'frisches Jahr wird angerechnet, der angebrochene Tag nicht');
});

test('Kündigen, zurücknehmen, verlängern: Zahlung genau einmal je Zeitraum', async () => {
  const o = await shop(); await book(o, 'plus');
  await call('POST', '/shop/plan/cancel', o.token); assert.equal((await plan(o)).cancelled, true);
  assert.equal((await quote(o, 'plus')).body.kind, 'keep'); await book(o, 'plus');
  assert.deepEqual([(await plan(o)).cancelled, pays(o).length], [false, 1], 'Zurücknehmen kostet nichts');
  end(o); const due = one('SELECT ends_at e FROM shop_subscriptions WHERE shop_id = ?', o.sid)!.e; shopPlansTick(); shopPlansTick();
  assert.equal(pays(o).length, 2); assert.equal(pays(o)[1].period_start, due, 'schließt lückenlos an');
  end(o, 5 * DAY); shopPlansTick(); assert.ok(pays(o)[2].period_start > Date.now() - 60_000, 'ausgefallene Tage werden nicht berechnet');
  await call('POST', '/shop/plan/cancel', o.token); end(o); shopPlansTick();
  assert.deepEqual([(await plan(o)).plan, pays(o).length], ['free', 3]);
  assert.equal((await call('POST', '/shop/plan/cancel', o.token)).body.error, 'no_plan');
  // Fällt die Buchbarkeit weg, endet das Abo, statt kostenlos weiterzulaufen
  await book(o, 'plus'); const p = config.shopPlanPrices; config.shopPlanPrices = ''; end(o); shopPlansTick(); config.shopPlanPrices = p;
  assert.equal((await plan(o)).plan, 'free');
  assert.equal(new Date(addPeriod(Date.UTC(2026, 0, 31), 'month')).toISOString().slice(0, 10), '2026-02-28');
  assert.equal(new Date(addPeriod(Date.UTC(2026, 1, 28), 'month', Date.UTC(2026, 0, 31))).toISOString().slice(0, 10), '2026-03-31');
});

test('Testzeitraum vom Team: endet von selbst ohne Kosten, nur mit Recht, nie über ein bezahltes Abo', async () => {
  const o = await shop(), g = (b: any, t = admin) => call('POST', `/staff/shops/${o.sid}/plan`, t, b);
  assert.equal((await g({ plan: 'plus', days: 90 }, await login('abo-support@test.de'))).status, 403);
  assert.equal((await g({ plan: 'plus', days: 0 })).status, 400);
  assert.equal((await g({ plan: 'plus', days: 90 })).status, 200);
  assert.deepEqual([(await plan(o)).plan, (await plan(o)).interval], ['plus', 'grant']);
  run('UPDATE shop_subscriptions SET ends_at = ? WHERE shop_id = ?', Date.now() + 5 * DAY, o.sid); shopPlansTick(); shopPlansTick();
  assert.equal(all(`SELECT 1 FROM notifications WHERE user_id = ? AND title LIKE 'Dein Testzeitraum endet%'`, o.id).length, 1);
  end(o); shopPlansTick(); assert.deepEqual([(await plan(o)).plan, pays(o).length], ['free', 0]);
  await g({ plan: 'plus', days: 90 }); await book(o, 'plus'); assert.equal(pays(o).length, 0, 'bezahlt wird erst nach dem Test');
  end(o); shopPlansTick(); assert.deepEqual([(await plan(o)).interval, pays(o).length], ['month', 1]);
  assert.equal((await g({ plan: 'business', days: 9 })).body.error, 'paid_plan'); assert.equal((await g({ plan: 'free' })).body.error, 'paid_plan');
});

test('Grenzen je Tarif; nach dem Ende wird pausiert statt gelöscht und der Laden wählt selbst', async () => {
  const o = await shop();
  run(`INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?, ?, 'logo.jpg', 'image/jpeg', 1)`, 'up_' + o.id, o.id);
  assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, logoId: 'up_' + o.id })).body.error, 'plan_required');
  for (const [m, u, b] of [['POST', '/shop/offers', { title: 'Zehn Prozent' }], ['POST', '/shop/ads', {}], ['POST', '/shop/invites', { name: 'Kim' }], ['POST', '/shop/import', { text: 'A' }], ['POST', '/shop/branches', {}], ['PUT', '/shop/rules', {}]] as const)
    assert.equal((await call(m, u, o.token, b)).body.error, 'plan_required', u);
  await book(o, 'plus');
  assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, logoId: 'up_' + o.id })).status, 200);
  assert.ok((await call('GET', `/shops/${o.sid}`)).body.logo);
  for (let i = 1; i <= 12; i++) assert.equal((await add(o, `Artikel ${i}`)).status, 200);
  await call('POST', '/shop/plan/cancel', o.token); end(o); shopPlansTick();
  const pub = (await call('GET', `/shops/${o.sid}`)).body, mine = (await call('GET', '/shop/mine', o.token)).body;
  assert.deepEqual([pub.articles.length, pub.articleCount, pub.logo, mine.shop.articles.length], [10, 10, null, 12]);
  assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, logoId: 'up_' + o.id })).status, 200, 'gespeichertes Logo bleibt liegen');
  const paused = mine.shop.articles.filter((a: any) => a.paused); assert.deepEqual(paused.map((a: any) => a.name), ['Artikel 11', 'Artikel 12']);
  assert.equal((await call('POST', `/shop/articles/${paused[0].id}/pause`, o.token, { paused: false })).body.error, 'article_limit');
  await call('POST', `/shop/articles/${pub.articles[0].id}/pause`, o.token, { paused: true });
  assert.equal((await call('POST', `/shop/articles/${paused[0].id}/pause`, o.token, { paused: false })).status, 200);
  assert.ok((await call('GET', `/shops/${o.sid}`)).body.articles.some((a: any) => a.name === 'Artikel 11'));
  assert.equal((await add(o, 'Noch einer')).body.error, 'article_limit');
});

test('Reservieren: zurücklegen, abholen, ablehnen, stornieren, ablaufen', async () => {
  const o = await shop(), k = await user('Kim'), x = await user('Xaver');
  const aid = (await add(o, 'Rosen')).body.shop.articles[0].id, off = (await add(o, 'Weg', { available: false })).body.shop.articles[1].id;
  const res = (t: string, b = {}) => call('POST', `/shops/${o.sid}/reserve`, t, { articleId: aid, ...b });
  assert.equal((await res(o.token)).body.error, 'own_shop'); assert.equal((await res(k.token, { articleId: off })).body.error, 'not_available');
  assert.equal((await res(k.token, { qty: 0 })).status, 400); assert.equal((await res(k.token, { note: 'Ruf an 0151 23456789' })).body.error, 'contact_blocked');
  const r = (await res(k.token, { qty: 2, note: 'Bitte in Rot' })).body; assert.deepEqual([r.status, r.customer], ['open', null]);
  assert.equal((await res(k.token)).body.error, 'already');
  const desk = (await call('GET', '/shop/reservations', o.token)).body; assert.deepEqual([desk[0].customer, desk[0].note, desk[0].code, desk[0].label, r.label], ['Kim T.', 'Bitte in Rot', r.code, 'Neu', 'Wartet auf den Laden']);
  assert.equal(JSON.stringify(desk).includes('abo'), false, 'keine E-Mail des Kunden');
  const set = (t: string, status: string, rid = r.id, more = {}) => call('POST', `/shop/reservations/${rid}`, t, { status, ...more });
  assert.equal((await set(x.token, 'ready')).status, 409, 'kein Laden'); assert.equal((await set(o.token, 'done')).body.error, 'state');
  const ready = (await set(o.token, 'ready')).body[0]; assert.ok(ready.holdUntil > Date.now()); await set(o.token, 'done');
  assert.equal((await call('GET', '/shops/reservations', k.token)).body[0].status, 'done');
  assert.equal((await call('POST', `/shops/reservations/${r.id}/cancel`, k.token)).body.error, 'state');
  const b = (await res(x.token)).body; assert.equal((await call('POST', `/shops/reservations/${b.id}/cancel`, k.token)).status, 404);
  await set(o.token, 'declined', b.id, { answer: 'Heute leider aus.' }); assert.equal((await call('GET', '/shops/reservations', x.token)).body[0].answer, 'Heute leider aus.');
  const c = (await res(k.token)).body; await set(o.token, 'ready', c.id); run('UPDATE shop_reservations SET hold_until = 1 WHERE id = ?', c.id); shopReservationsTick();
  assert.equal(one('SELECT status FROM shop_reservations WHERE id = ?', c.id)!.status, 'expired');
  const mon = Date.parse('2026-01-05T10:00:00+01:00'), h = base.hours as any; // Montag; nächster offener Tag ist Samstag
  assert.equal(holdUntil(h, 1, mon), Date.parse('2026-01-10T14:00:00+01:00')); assert.equal(holdUntil({}, 1, Date.parse('2026-07-06T10:00:00+02:00')), Date.parse('2026-07-07T20:00:00+02:00'));
});

test('Aktionen, Werbeplätze als getrennte Anzeige, Reihenfolge der Läden bleibt gleich', async () => {
  const o = await shop(), z = await shop(); await book(o, 'plus');
  const order = async () => (await call('GET', '/shops')).body.shops.map((s: any) => s.id);
  const before = await order(), day = new Date(Date.now() + 5 * DAY).toISOString().slice(0, 10);
  assert.equal((await call('POST', '/shop/offers', o.token, { title: 'Rosenwoche', lastDay: '2020-01-01' })).body.error, 'date');
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/shop/offers', o.token, { title: `Aktion ${i}`, lastDay: day })).status, 200);
  assert.equal((await call('POST', '/shop/offers', o.token, { title: 'Elfte', lastDay: day })).body.error, 'offer_limit');
  run(`UPDATE shop_offers SET last_day = '2020-01-01' WHERE shop_id = ? AND title = 'Aktion 0'`, o.sid);
  assert.equal((await call('GET', `/shops/${o.sid}`)).body.offers.length, 9);
  const aid = (await add(o, 'Nelken')).body.shop.articles[0].id;
  assert.equal((await call('POST', '/shop/ads', o.token, { articleId: 'fremd' })).status, 404);
  assert.equal((await call('POST', '/shop/ads', o.token, { articleId: aid })).body.extras.ads.left, 1);
  assert.equal((await call('POST', '/shop/ads', o.token, {})).body.error, 'running');
  const l = (await call('GET', '/shops')).body; assert.deepEqual([l.ads.length, l.ads[0].shop.id, l.ads[0].article.name], [1, o.sid, 'Nelken']);
  assert.deepEqual(await order(), before, 'Werbung und Abo ändern die Liste nicht');
  assert.equal((await call('GET', '/shops?q=blumen')).body.ads.length, 0); assert.equal((await call('GET', '/shops?cat=fashion')).body.ads.length, 0);
  run('UPDATE shop_ads SET ends_at = 1'); await call('POST', '/shop/ads', o.token, {}); run('UPDATE shop_ads SET ends_at = 1');
  assert.equal((await call('POST', '/shop/ads', o.token, {})).body.error, 'ad_limit'); void z;
});

test('Mitarbeiter: Code, Rechte, Grenze, ruhender Zugang nach dem Abo-Ende', async () => {
  const o = await shop(), k = await user('Kim'), other = await shop(); await book(o, 'plus');
  const inv = async (name: string) => { const r = await call('POST', '/shop/invites', o.token, { name }); return r.body.extras?.invites.at(-1)?.code ?? r.body.error; };
  const c = await inv('Kim'); await inv('Zwei'); await inv('Drei'); assert.equal(await inv('Vier'), 'staff_limit');
  assert.equal((await call('POST', '/shop/join', k.token, { code: 'FALSCH22' })).body.error, 'invite_invalid');
  assert.equal((await call('POST', '/shop/join', other.token, { code: c })).body.error, 'has_shop');
  const j = await call('POST', '/shop/join', k.token, { code: c }); assert.deepEqual([j.body.owner, j.body.shop.id, j.body.extras.staff.length], [false, o.sid, 0]);
  assert.equal((await call('POST', '/shop/join', k.token, { code: c })).status, 404, 'Code gilt einmal');
  assert.equal((await add(k, 'Von Kim')).status, 200); assert.equal((await call('GET', '/shop/reservations', k.token)).status, 200);
  for (const [m, u, b] of [['PUT', '/shop/mine', base], ['POST', '/shop/plan', { plan: 'business', interval: 'month' }], ['POST', '/shop/plan/cancel', {}], ['POST', '/shop/invites', { name: 'Freund' }]] as const) assert.equal((await call(m, u, k.token, b)).body.error, 'owner_only', u);
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 5 })).body.error, 'own_shop');
  await call('POST', '/shop/plan/cancel', o.token); end(o); shopPlansTick();
  assert.equal((await add(k, 'Ruht')).body.error, 'no_shop'); await book(o, 'plus'); assert.equal((await add(k, 'Wieder da')).status, 200);
  await call('DELETE', `/shop/staff/${k.id}`, o.token); assert.equal((await add(k, 'Weg')).body.error, 'no_shop');
});

test('Business: Filialen, Nähe, eigene Regeln, Statistik je Filiale', async () => {
  const o = await shop(), k = await user('Kim'); await book(o, 'business');
  const f = { name: 'Filiale Süd', street: 'Südweg 4', zip: '64297', city: 'Darmstadt', hours: { di: [['09:00', '12:00']] } };
  assert.equal((await call('POST', '/shop/branches', o.token, { ...f, zip: '00000' })).status, 400);
  const bid = (await call('POST', '/shop/branches', o.token, f)).body.extras.branches[0].id;
  assert.equal((await call('GET', '/shops?zip=64297')).body.shops.find((s: any) => s.id === o.sid).km, 0, 'nächster Standort zählt');
  assert.equal((await call('PUT', '/shop/rules', o.token, { holdDays: 9 })).status, 400);
  await call('PUT', '/shop/rules', o.token, { holdDays: 3, deliveryFrom: '20', pickupNote: 'Eingang im Hof' });
  const d = (await call('GET', `/shops/${o.sid}`, k.token)).body; assert.deepEqual([d.rules, d.branches[0].name], [{ holdDays: 3, pickupNote: 'Eingang im Hof', deliveryFrom: 20 }, 'Filiale Süd']);
  const aid = (await add(o, 'Rosen')).body.shop.articles[0].id;
  const r = (await call('POST', `/shops/${o.sid}/reserve`, k.token, { articleId: aid, branchId: bid })).body; assert.deepEqual([r.place, r.pickupNote], ['Filiale Süd', 'Eingang im Hof']);
  assert.equal((await call('DELETE', `/shop/branches/${bid}`, o.token)).body.error, 'open_reservations');
  for (const kind of ['route', 'route']) await call('POST', `/shops/${o.sid}/seen`, k.token, { kind, ref: bid });
  await call('POST', `/shops/${o.sid}/seen`, k.token, { kind: 'article', ref: aid }); await call('GET', `/shops/${o.sid}`, k.token); await call('GET', `/shops/${o.sid}`, o.token);
  const s = (await call('GET', '/shop/stats', o.token)).body;
  assert.deepEqual([s.views.now, s.routes.now, s.articles.now, s.reservations.now, s.top[0]], [1, 1, 1, 1, { name: 'Rosen', n: 1 }], 'je Gerät und Tag einmal, eigenes Team nie');
  assert.deepEqual([s.branches[1], s.months.length, s.months[0].views], [{ name: 'Filiale Süd', routes: 1, reservations: 1 }, 12, 1]);
  assert.equal(JSON.stringify(all('SELECT * FROM shop_stats')).includes(k.id), false);
  const free = await shop(); assert.deepEqual(Object.keys((await call('GET', '/shop/stats', free.token)).body), ['level', 'views']);
});

test('Artikelliste: prüfen, übernehmen, aktualisieren, Fehler und Grenze', async () => {
  const o = await shop(); await book(o, 'plus'); await add(o, 'Rosen');
  const text = 'Name;Preis;Abteilung;Beschreibung\nRosen;1.299,00 €;Sträuße;"Rot; mit Grün"\nTulpen;9,90\n"Topf ""klein""";12.50;Töpfe\nX;1\nNelken;abc\nTulpen;5\n';
  const imp = (b: any) => call('POST', '/shop/import', o.token, b);
  const t = (await imp({ text })).body; assert.deepEqual([t.applied, t.added, t.updated, t.errors.map((e: any) => e.line)], [false, 2, 1, [5, 6, 7]]);
  assert.equal((await call('GET', '/shop/mine', o.token)).body.shop.articles.length, 1, 'Prüfen ändert nichts');
  await imp({ text, apply: true });
  const a = (await call('GET', '/shop/mine', o.token)).body.shop.articles; assert.equal(a.length, 3);
  assert.deepEqual([a.find((x: any) => x.name === 'Rosen').price, a.find((x: any) => x.name === 'Rosen').description, a.find((x: any) => x.name === 'Topf "klein"').price], [1299, 'Rot; mit Grün', 12.5]);
  assert.equal((await imp({ text: Array.from({ length: 149 }, (_, i) => `Artikel Nummer ${i};1`).join('\n') })).body.error, 'article_limit');
});

test('Datenauskunft und Kontolöschung nehmen alles mit, Belege bleiben', async () => {
  const o = await shop(), k = await user('Kim'); await book(o, 'business');
  const aid = (await add(o, 'Rosen')).body.shop.articles[0].id; await call('POST', `/shops/${o.sid}/reserve`, k.token, { articleId: aid });
  const { exportUserData } = await import('../src/privacy.ts'), { forgetShops } = await import('../src/shops.ts');
  assert.equal((exportUserData(k.id) as any).laeden.reservierungen[0].artikel, 'Rosen'); assert.equal((exportUserData(o.id) as any).laeden.meinLaden.abo.plan, 'business');
  forgetShops(o.id);
  for (const t of ['shop_subscriptions', 'shop_reservations', 'shop_stats']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE shop_id = ?`, o.sid)!.n, 0, t);
  assert.equal(pays(o).length, 1);
});
