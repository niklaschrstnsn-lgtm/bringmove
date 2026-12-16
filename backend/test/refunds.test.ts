/* Transport-Erstattungen (Plan A): Teil-/Vollerstattung, Verantwortung, Auszahlungsstand, Rückforderung ohne stille Verrechnung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, all, run, id, now } = await import('../src/db.ts');
const { hashPassword } = await import('../src/auth.ts');
const { bookEarning } = await import('../src/payouts.ts');
const { orderMoney } = await import('../src/refunds.ts');
const { config } = await import('../src/config.ts');
const app = await buildApp();
createTestAccounts();
const customer = testAccountId(0);

const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.json() };
};

let n = 0;
/** Frischer, geprüfter Fahrer mit eigenem Guthaben (jeder Test für sich) */
async function newDriver(kind: 'individual' | 'company' = 'individual') {
  n++;
  const uid = id('u'), email = `rf${n}@test.de`;
  run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, terms_version, created_at)
       VALUES (?, 'driver', ?, ?, 'Erika', 'Muster', ?, 1, 'verified', 1, '01.01.1990', 'testphase', ?)`, uid, email, hashPassword(TEST_PASSWORD), `+4915200${String(n).padStart(4, '0')}`, now());
  run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, account_type) VALUES (?, 'verified', 'ok', ?, 0, 'Transporter', ?)`, uid, now(), kind);
  const token = (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
  assert.ok(token, 'Login');
  assert.equal((await call('PUT', '/driver/payout-account', token, { holder: 'Erika Muster', iban: 'DE89370400440532013000', password: TEST_PASSWORD })).status, 200);
  return { uid, token };
}
let seq = 0;
/** Zugestellte Fahrt mit eingezogener Testzahlung – über die echte Preislogik (bookEarning, 2 € Pauschale) */
function delivered(driverId: string, priceCents: number, title = 'Testfahrt') {
  const oid = id('o'), t = now() - 3600_000 + (++seq) * 1000;
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, service_cents, pickup_code, delivery_code, created_at, confirmed_at, pickup_at, delivered_at)
       VALUES (?,?,?, 'Möbel', 'M', 5000, 'Teststraße 1', '64285', 'Darmstadt', 'Verkäufer', '', 'Teststraße 2', '64283', 'Darmstadt', '2026-12-17', '10:00–12:00', 'delivered', ?, ?, ?, '1', '2', ?, ?, ?, ?)`,
    oid, customer, title, driverId, priceCents, config.serviceFeeCents ?? 200, t, t, t, t);
  bookEarning(oid);
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, created_at, updated_at, captured_at) VALUES (?,?,?,?, 'captured', 'test', ?, 1, ?, ?, ?)`,
    id('pay'), oid, customer, priceCents + (config.serviceFeeCents ?? 200), id('tp'), t, t, t);
  return oid;
}
const earnings = async (token: string) => (await call('GET', '/driver/earnings', token)).body;
const refund = (oid: string, body: any) => call('POST', `/staff/orders/${oid}/refunds`, 'KEY', body);
const claimOf = (oid: string) => one('SELECT * FROM driver_claims WHERE order_id = ? ORDER BY created_at DESC', oid)!;
/** Prüfregel: was der Kunde netto bezahlt hat = Fahrerverdienst + Provision + Pauschale (jeweils netto) − Kosten, die BringMove trägt */
function checkBalance(oid: string) {
  const o = one('SELECT * FROM orders WHERE id = ?', oid)!;
  const m = orderMoney(o);
  assert.equal(m.earningNetCents + m.feeNetCents + m.serviceNetCents - m.borneCents, m.paidCents! - m.refundedCents, `Prüfregel für ${oid}: ${JSON.stringify(m)}`);
  assert.ok(m.refundedCents <= m.paidCents!, 'nie mehr erstattet als bezahlt');
  assert.ok(m.feeNetCents >= 0 && m.feeNetCents <= o.fee_cents, 'Provision nie doppelt/zu viel storniert');
}

test('Preislogik unverändert: 10 % Provision vom Fahrerpreis, 2 € Pauschale, Verdienst = Preis − Provision', async () => {
  const d = await newDriver();
  const oid = delivered(d.uid, 10000);
  const o = one('SELECT * FROM orders WHERE id = ?', oid)!;
  assert.equal(o.fee_cents, 1000); assert.equal(o.driver_earning_cents, 9000); assert.equal(o.service_cents, 200);
  assert.equal((await earnings(d.token)).available, 90);
});

test('Volle Erstattung, Verantwortung ungeklärt (Standard), vor der Auszahlung: Fahrer behält 90 €, alles dokumentiert', async () => {
  const d = await newDriver();
  const oid = delivered(d.uid, 10000);
  assert.equal((await refund(oid, {})).status, 400, 'Grund ist Pflicht');
  const r = await refund(oid, { reason: 'Kunde unzufrieden, Klärung läuft' });
  assert.equal(r.status, 200); assert.equal(r.body.amount, 102); assert.equal(r.body.liability, 'unclear');
  assert.equal(one('SELECT status FROM payments WHERE order_id = ?', oid)!.status, 'refunded');
  const e = await earnings(d.token);
  assert.equal(e.available, 90, 'Verdienst bleibt unverändert');
  const item = e.items.find((x: any) => x.orderId === oid);
  assert.ok(item, 'Fahrt bleibt in der Liste'); assert.equal(item.refunds[0].liability, 'unclear');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'refund_info'`, d.uid), 'Fahrer wird informiert');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'refund'`, customer), 'Kunde wird informiert');
  assert.equal(all('SELECT * FROM refund_liability_log WHERE refund_id = ?', r.body.id).length, 1, 'Verantwortung einzeln protokolliert');
  const m = orderMoney(one('SELECT * FROM orders WHERE id = ?', oid)!);
  assert.equal(m.feeNetCents, 1000); assert.equal(m.serviceNetCents, 0); assert.equal(m.borne.unclear, 10000);
  checkBalance(oid);
  assert.equal((await refund(oid, { reason: 'nochmal erstatten' })).status, 409, 'keine doppelte Erstattung');
  // Beleg des Fahrers zeigt Original und aktuellen Stand
  const rc = (await call('GET', `/orders/${oid}/receipt`, d.token)).body;
  assert.equal(rc.fee, 10); assert.equal(rc.net, 90); assert.equal(rc.current.net, 90); assert.equal(rc.refunds.length, 1);
});

test('Alle Verantwortungsarten werden einzeln gespeichert; nur „Fahrer“ berührt den Verdienst', async () => {
  const d = await newDriver();
  for (const liability of ['platform', 'customer', 'goodwill']) {
    const oid = delivered(d.uid, 5000);
    assert.equal((await refund(oid, { reason: 'Test der Zuordnung', liability })).status, 400, 'Begründung der Zuordnung ist Pflicht');
    const r = await refund(oid, { reason: 'Test der Zuordnung', liability, liabilityNote: 'Nach Prüfung des Falls' });
    assert.equal(r.status, 200); assert.equal(r.body.liability, liability);
    checkBalance(oid);
  }
  assert.equal((await refund(delivered(d.uid, 5000), { reason: 'Test', liability: 'irgendwer' })).status, 400);
  assert.equal((await earnings(d.token)).available, 4 * 45, 'Verdienst aller Fahrten unverändert');
});

test('Fahrer verantwortlich, noch nicht ausgezahlt: Betrag wird nur zurückgehalten, Prüfung mit Belegen, Widerspruch möglich', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'Fahrt A'), b = delivered(d.uid, 5000, 'Fahrt B');
  const r = await refund(a, { reason: 'Schaden am Gegenstand', liability: 'driver', liabilityNote: 'Fotos zeigen Schaden nach Übergabe' });
  assert.equal(r.status, 200); assert.equal(r.body.claim.status, 'review'); assert.equal(r.body.claim.amount, 90); assert.equal(r.body.claim.withheld, 90);
  let e = await earnings(d.token);
  assert.equal(e.available, 45, 'nur Fahrt A ist betroffen'); assert.equal(e.inReview, 90);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'claim_review'`, d.uid));
  checkBalance(a);
  // Fahrer widerspricht
  const c = claimOf(a);
  assert.equal((await call('POST', `/driver/claims/${c.id}/dispute`, d.token, { text: 'kurz' })).status, 400);
  assert.equal((await call('POST', `/driver/claims/${c.id}/dispute`, d.token, { text: 'Der Schaden war schon bei der Abholung da, siehe Abholfotos.' })).body.status, 'disputed');
  // Bestätigen nur mit Belegen und Begründung
  assert.equal((await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { note: 'bestätigt' })).status, 400);
  const ok = await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { evidence: 'Abholfotos ohne Schaden, Zustellfotos mit Kratzer (Fall-Fotos)', note: 'Schaden entstand beim Transport', amountCents: 6000 });
  assert.equal(ok.status, 200); assert.equal(ok.body.status, 'settled_order', 'aus dem nicht ausgezahlten Verdienst derselben Fahrt');
  e = await earnings(d.token);
  assert.equal(e.available, 45 + 30, 'reduzierter Betrag: 30 € werden wieder frei'); assert.equal(e.inReview, 0);
  checkBalance(a); checkBalance(b);
  assert.equal(orderMoney(one('SELECT * FROM orders WHERE id = ?', a)!).borne.driver_reduced, 3000, 'Rest trägt BringMove');
});

test('Erlass: zurückgehaltener Verdienst wird wieder frei', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 4000);
  await refund(a, { reason: 'Verspätung', liability: 'driver', liabilityNote: 'Fahrer kam zu spät' });
  assert.equal((await earnings(d.token)).available, 0);
  const c = claimOf(a);
  assert.equal((await call('POST', `/staff/claims/${c.id}/waive`, 'KEY', { note: 'Stau, nicht vom Fahrer verschuldet' })).body.status, 'waived');
  assert.equal((await earnings(d.token)).available, 36);
  checkBalance(a);
});

test('Beantragte Auszahlung: ohne ausdrückliche Anpassung 409 und nichts gebucht; mit Anpassung sinkt nur der Anteil dieser Fahrt', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000), b = delivered(d.uid, 10000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal(po.amount, 180); assert.equal(po.status, 'requested');
  assert.equal(all('SELECT * FROM payout_items WHERE payout_id = ?', po.id).length, 2, 'Auszahlung ist den Fahrten zugeordnet');
  const blocked = await refund(a, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden' });
  assert.equal(blocked.status, 409); assert.equal(blocked.body.error, 'payout_pending');
  assert.equal(one('SELECT refunded_cents FROM payments WHERE order_id = ?', a)!.refunded_cents, 0, 'vor dem Zahlungsanbieter abgebrochen');
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds WHERE order_id = ?', a)!.n, 0);
  const r = await refund(a, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden', adjustPayout: true });
  assert.equal(r.status, 200); assert.equal(r.body.claim.withheld, 90);
  const p = one('SELECT * FROM payouts WHERE id = ?', po.id)!;
  assert.equal(p.amount_cents, 9000); assert.equal(p.status, 'requested');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'payout_adjusted'`, d.uid), 'Fahrer wird über die Anpassung informiert');
  assert.equal((await earnings(d.token)).available, 0, 'kein negativer Stand');
  // SEPA-Datei enthält den angepassten Betrag
  config.sepa.iban = 'DE02120300000000202051'; config.sepa.name = 'BringMove';
  const xml = (await app.inject({ method: 'GET', url: '/api/admin/payouts.sepa.xml', headers: { 'x-admin-key': 'k' } })).body;
  assert.match(xml, /<InstdAmt Ccy="EUR">90\.00<\/InstdAmt>/);
  checkBalance(a); checkBalance(b);
  config.sepa.iban = '';
});

test('Beantragte Auszahlung nur aus dieser Fahrt: wird nicht ausgeführt, Betrag in Prüfung', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  await refund(a, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden', adjustPayout: true });
  const p = one('SELECT * FROM payouts WHERE id = ?', po.id)!;
  assert.equal(p.status, 'failed'); assert.match(p.fail_reason, /Erstattung/);
  const e = await earnings(d.token);
  assert.equal(e.available, 0); assert.equal(e.inReview, 45);
});

test('Bereits ausgezahlt: kein negativer Kontostand, keine stille Verrechnung; Verrechnung nur nach Zustimmung', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal((await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY')).status, 200);
  const r = await refund(a, { reason: 'Gegenstand nie angekommen', liability: 'driver', liabilityNote: 'Keine Zustellfotos, Kunde meldet Verlust' });
  assert.equal(r.body.claim.withheld, 0); assert.equal(r.body.claim.paidPart, 90);
  assert.equal((await earnings(d.token)).available, 0, 'nicht −90 €');
  // Neue Fahrt: voll verfügbar und voll auszahlbar, obwohl eine Forderung in Prüfung ist
  delivered(d.uid, 5000);
  assert.equal((await earnings(d.token)).available, 45);
  const c = claimOf(a);
  assert.equal((await call('POST', `/driver/claims/${c.id}/offset`, d.token, { confirm: true })).status, 409, 'Zustimmung erst nach bestätigter Prüfung');
  const po2 = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal(po2.amount, 45, 'ohne Zustimmung keine Verrechnung');
  await call('POST', `/admin/payouts/${po2.id}/paid`, 'KEY');
  // Prüfung bestätigt → offene Forderung, Fahrer entscheidet
  assert.equal((await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { evidence: 'Kein Zustellfoto, GPS-Spur endet vor Ziel', note: 'Zustellung nicht nachgewiesen' })).body.status, 'confirmed');
  let list = (await call('GET', '/driver/claims', d.token)).body;
  assert.equal(list[0].open, 90);
  delivered(d.uid, 20000);
  assert.equal((await earnings(d.token)).available, 180, 'auch nach Bestätigung nichts automatisch abgezogen');
  assert.equal((await call('POST', `/driver/claims/${c.id}/offset`, d.token, {})).status, 400, 'Zustimmung muss ausdrücklich sein');
  assert.equal((await call('POST', `/driver/claims/${c.id}/offset`, d.token, { confirm: true })).status, 200);
  assert.ok(one('SELECT offset_consent_text FROM driver_claims WHERE id = ?', c.id)!.offset_consent_text, 'Zustimmungstext gespeichert');
  const po3 = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal(po3.amount, 90, '180 € minus vereinbarte 90 €');
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', c.id)!.status, 'settled_offset');
  assert.ok(one(`SELECT 1 FROM payout_items WHERE payout_id = ? AND kind = 'claim_offset' AND claim_id = ?`, po3.id, c.id), 'Position „Rückforderung“ in der Auszahlung');
  // Fehlgeschlagene Auszahlung öffnet die Forderung wieder
  await call('POST', `/admin/payouts/${po3.id}/failed`, 'KEY', { reason: 'IBAN abgelehnt' });
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', c.id)!.status, 'confirmed');
  assert.equal((await earnings(d.token)).available, 180);
  list = (await call('GET', '/driver/claims', d.token)).body;
  assert.equal(list[0].open, 90);
  checkBalance(a);
});

test('Verrechnung kleiner als die Forderung: nur Verrechnung, nichts überwiesen, Rest bleibt offen', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000);
  const po = (await call('POST', '/driver/payouts', d.token)).body; await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY');
  await refund(a, { reason: 'Verlust', liability: 'driver', liabilityNote: 'Zustellung nicht nachgewiesen' });
  const c = claimOf(a);
  await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { evidence: 'Kein Zustellfoto vorhanden', note: 'Zustellung nicht nachgewiesen' });
  await call('POST', `/driver/claims/${c.id}/offset`, d.token, { confirm: true });
  delivered(d.uid, 5000);
  const p = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal(p.amount, 0); assert.equal(p.status, 'paid');
  assert.equal((await call('GET', '/driver/claims', d.token)).body[0].open, 45);
  assert.equal((await earnings(d.token)).available, 0);
  assert.equal(one(`SELECT COUNT(*) n FROM payouts WHERE status = 'requested' AND user_id = ?`, d.uid)!.n, 0, 'nichts in der SEPA-Datei');
});

test('Überweisung durch den Fahrer und Widerspruch nach Bestätigung', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 3000), b = delivered(d.uid, 3000);
  const po = (await call('POST', '/driver/payouts', d.token)).body; await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY');
  for (const oid of [a, b]) await refund(oid, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden' });
  const ca = claimOf(a), cb = claimOf(b);
  for (const c of [ca, cb]) await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { evidence: 'Fotos vor und nach dem Transport', note: 'Schaden beim Transport' });
  assert.equal((await call('POST', `/staff/claims/${ca.id}/transfer`, 'KEY', { note: 'Eingang 27,00 € am 17.12.' })).body.status, 'settled_transfer');
  assert.equal((await call('POST', `/driver/claims/${cb.id}/dispute`, d.token, { text: 'Ich habe neue Fotos, die das Gegenteil zeigen.' })).body.status, 'disputed');
  assert.equal((await call('POST', `/staff/claims/${ca.id}/waive`, 'KEY', { note: 'zu spät' })).status, 409, 'beglichene Forderung bleibt beglichen');
});

test('Teilerstattungen: eindeutig je Fahrt und Betrag, Pauschale erst zuletzt, Provision exakt (Rundung)', async () => {
  const d = await newDriver();
  const oid = delivered(d.uid, 3333); // Provision 333 €-Cent, Verdienst 3000
  assert.equal(one('SELECT fee_cents FROM orders WHERE id = ?', oid)!.fee_cents, 333);
  for (let i = 0; i < 3; i++) {
    const r = await refund(oid, { reason: `Teil ${i + 1}`, amountCents: 1111, liability: 'driver', liabilityNote: 'Teilweise beschädigt' });
    assert.equal(r.status, 200); assert.equal(r.body.pricePart, 11.11); assert.equal(r.body.servicePart, 0);
    checkBalance(oid);
  }
  const sumFee = one(`SELECT SUM(fee_reversal_cents) s FROM order_refunds WHERE order_id = ?`, oid)!.s;
  assert.equal(sumFee, 333, 'Provision genau einmal vollständig zurückgenommen');
  assert.equal(one('SELECT status FROM payments WHERE order_id = ?', oid)!.status, 'captured', 'Teilerstattung lässt Status');
  assert.equal((await refund(oid, { reason: 'zu viel', amountCents: 201 })).status, 400, 'nie mehr als der Rest');
  const last = await refund(oid, { reason: 'Rest inkl. Pauschale' });
  assert.equal(last.body.amount, 2); assert.equal(last.body.servicePart, 2);
  assert.equal(one('SELECT status FROM payments WHERE order_id = ?', oid)!.status, 'refunded');
  checkBalance(oid);
  const m = orderMoney(one('SELECT * FROM orders WHERE id = ?', oid)!);
  assert.equal(m.refunds.length, 4); assert.equal(m.refundedCents, 3533);
  // Kundenbeleg
  const rc = (await call('GET', `/orders/${oid}/receipt`, (await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: TEST_PASSWORD })).body.token)).body;
  assert.equal(rc.refunded, 35.33); assert.equal(rc.paidNet, 0);
});

test('Gleicher Schlüssel (idemKey) → nur eine Erstattung', async () => {
  const d = await newDriver();
  const oid = delivered(d.uid, 5000);
  const a = await refund(oid, { reason: 'Doppelklick-Test', amountCents: 1000, idemKey: 'k-1' });
  const b = await refund(oid, { reason: 'Doppelklick-Test', amountCents: 1000, idemKey: 'k-1' });
  assert.equal(a.body.id, b.body.id); assert.equal(b.body.duplicate, true);
  assert.equal(one('SELECT refunded_cents FROM payments WHERE order_id = ?', oid)!.refunded_cents, 1000);
});

test('Verantwortung später ändern: ungeklärt → Fahrer (Prüfung) → BringMove (Forderung erlassen), alles protokolliert', async () => {
  const d = await newDriver();
  const oid = delivered(d.uid, 10000);
  const r = (await refund(oid, { reason: 'Reklamation' })).body;
  assert.equal((await earnings(d.token)).available, 90);
  assert.equal((await call('POST', `/staff/refunds/${r.id}/liability`, 'KEY', { liability: 'driver' })).status, 400, 'Begründung Pflicht');
  const toDriver = await call('POST', `/staff/refunds/${r.id}/liability`, 'KEY', { liability: 'driver', note: 'Fahrer hat Schaden eingeräumt' });
  assert.equal(toDriver.body.claim.status, 'review');
  assert.equal((await earnings(d.token)).available, 0);
  const toPlatform = await call('POST', `/staff/refunds/${r.id}/liability`, 'KEY', { liability: 'platform', note: 'Doch technischer Fehler der App' });
  assert.equal(toPlatform.body.liability, 'platform'); assert.equal(toPlatform.body.claim.status, 'waived');
  assert.equal((await earnings(d.token)).available, 90);
  const back = await call('POST', `/staff/refunds/${r.id}/liability`, 'KEY', { liability: 'driver', note: 'Neue Belege zum Schaden' });
  assert.equal(back.status, 200); assert.equal(back.body.claim.status, 'review', 'Forderung wird neu geprüft, keine zweite angelegt');
  assert.equal(one('SELECT COUNT(*) n FROM driver_claims WHERE refund_id = ?', r.id)!.n, 1);
  assert.equal(all('SELECT * FROM refund_liability_log WHERE refund_id = ?', r.id).length, 4);
  checkBalance(oid);
  const detail = (await call('GET', `/staff/orders/${oid}/refunds`, 'KEY')).body;
  assert.equal(detail.log.length, 4); assert.equal(detail.refundable, 0);
});

test('Unternehmen: Rückforderung richtet sich an den Vertragspartner (Firmenkonto)', async () => {
  const firm = await newDriver('company');
  const oid = delivered(firm.uid, 6000);
  await refund(oid, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden' });
  const c = claimOf(oid);
  assert.equal(c.user_id, firm.uid);
  assert.equal((await call('GET', '/driver/claims', firm.token)).body.length, 1);
  const other = await newDriver();
  assert.equal((await call('POST', `/driver/claims/${c.id}/dispute`, other.token, { text: 'Das ist nicht meine Forderung hier.' })).status, 404, 'fremde Forderung nicht sichtbar');
});

test('Statistik, Cockpit und Datenexport geben den Stand nach Erstattungen wieder', async () => {
  const d = await newDriver();
  const before = (await call('GET', '/staff/stats?days=7', 'KEY')).body.totals;
  const oid = delivered(d.uid, 10000);
  const mid = (await call('GET', '/staff/stats?days=7', 'KEY')).body.totals;
  assert.equal(Math.round((mid.fee - before.fee) * 100), 1000);
  await refund(oid, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden' });
  await call('POST', `/staff/claims/${claimOf(oid).id}/confirm`, 'KEY', { evidence: 'Fotos vor/nach Transport', note: 'Schaden beim Transport' });
  const after = (await call('GET', '/staff/stats?days=7', 'KEY')).body.totals;
  assert.equal(Math.round((after.fee - before.fee) * 100), 0, 'Provision nach Rücknahme');
  assert.ok(after.refunds.byLiability.driver.count >= 1);
  const cockpit = (await call('GET', '/staff/cockpit', 'KEY')).body;
  assert.ok(cockpit.today.refundCents >= 10200);
  const exp = (await call('GET', '/me/export', d.token)).body;
  const row = exp.auftraegeAlsFahrer.find((x: any) => x.erstattungen);
  assert.ok(row); assert.equal(row.verdienstAktuell, 0); assert.equal(row.erstattungen[0].verantwortung, 'Fahrer/Unternehmen');
});

test('Auszahlung in Bearbeitung (SEPA-Datei erzeugt) gilt als ausgezahlt: keine Anpassung, offene Forderung statt Minusstand', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal((await call('POST', `/admin/payouts/${po.id}/processing`, 'KEY')).status, 200);
  const r = await refund(a, { reason: 'Verlust gemeldet', liability: 'driver', liabilityNote: 'Zustellung nicht nachgewiesen' });
  assert.equal(r.status, 200, 'kein 409 – die Überweisung ist schon unterwegs');
  assert.equal(r.body.claim.withheld, 0); assert.equal(r.body.claim.paidPart, 90);
  assert.equal(one('SELECT amount_cents, status FROM payouts WHERE id = ?', po.id)!.amount_cents, 9000, 'laufende Überweisung bleibt unverändert');
  assert.equal((await earnings(d.token)).available, 0, 'nicht −90 €');
  // Scheitert die Überweisung, ist der Verdienst wieder da – die Forderung bleibt in Prüfung, nichts wird verrechnet
  await call('POST', `/admin/payouts/${po.id}/failed`, 'KEY', { reason: 'Bank lehnt ab' });
  assert.equal((await earnings(d.token)).available, 90);
  assert.equal(claimOf(a).status, 'review');
  checkBalance(a);
});

test('Zu hohe oder doppelte Erstattung wird abgelehnt, nichts wird gebucht', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 5000);
  assert.equal((await refund(a, { amount: 60, reason: 'Zu viel', liability: 'unclear' })).status, 400, 'mehr als 52 € geht nicht');
  assert.equal((await refund(a, { amount: 0, reason: 'Null', liability: 'unclear' })).status, 400);
  assert.equal((await refund(a, { reason: 'Ohne Zuordnung', liability: 'irgendwer' })).status, 400);
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds WHERE order_id = ?', a)!.n, 0);
  assert.equal((await refund(a, { reason: 'Komplett', liability: 'unclear' })).status, 200);
  assert.equal((await refund(a, { amount: 1, reason: 'Noch einmal', liability: 'unclear' })).status, 409, 'bereits vollständig erstattet');
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds WHERE order_id = ?', a)!.n, 1);
  checkBalance(a);
});

test('Belege zeigen Original und tatsächlichen Stand nach Teilerstattung (Kunde und Fahrer)', async () => {
  const { receipt } = await import('../src/receipts.ts');
  const d = await newDriver();
  const a = delivered(d.uid, 10000);
  await refund(a, { amount: 30, reason: 'Kratzer', liability: 'driver', liabilityNote: 'Zustellfoto zeigt Kratzer' });
  const k: any = receipt(a, customer);
  assert.equal(k.refunded, 30); assert.equal(k.paidNet, 72); assert.equal(k.payment.label, 'Teilweise erstattet');
  assert.equal(k.refunds.length, 1); assert.equal(k.refunds[0].liability, 'Fahrer/Unternehmen');
  const f: any = receipt(a, d.uid);
  assert.equal(f.current.fee, 10, 'Provision wird erst nach entschiedener Prüfung anteilig storniert');
  assert.equal(f.current.net, 90, 'Verdienst nicht endgültig gekürzt, nur in Prüfung');
  assert.equal(f.current.inReview, 27);
  const c = claimOf(a);
  await call('POST', `/staff/claims/${c.id}/confirm`, 'KEY', { evidence: 'Zustellfoto zeigt frischen Kratzer', note: 'Schaden beim Transport' });
  const f2: any = receipt(a, d.uid);
  assert.equal(f2.current.fee, 7, '10 % von 70 € verbleibendem Preis'); assert.equal(f2.current.net, 63); assert.equal(f2.current.inReview, 0);
  checkBalance(a);
});

test('Parallele Erstattungen: gleichzeitige Anfragen buchen nie mehr als bezahlt, keine doppelte Erstattung', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 5000);
  const full = await Promise.all([1, 2, 3].map(() => refund(a, { reason: 'Doppelklick in der Konsole', liability: 'unclear' })));
  assert.deepEqual(full.map(r => r.status).sort(), [200, 409, 409]);
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds WHERE order_id = ?', a)!.n, 1);
  assert.equal(one('SELECT refunded_cents FROM payments WHERE order_id = ?', a)!.refunded_cents, 5200);
  // Zwei Teilerstattungen gleichzeitig, zusammen mehr als der Rest: die zweite wird abgelehnt
  const b = delivered(d.uid, 5000);
  const part = await Promise.all([refund(b, { amount: 30, reason: 'Teil A', liability: 'unclear' }), refund(b, { amount: 30, reason: 'Teil B', liability: 'unclear' })]);
  assert.deepEqual(part.map(r => r.status).sort(), [200, 400]);
  assert.equal(one('SELECT refunded_cents FROM payments WHERE order_id = ?', b)!.refunded_cents, 3000);
  checkBalance(a); checkBalance(b);
});

test('Zuordnung zu Auszahlungen: jede Auszahlung genau gedeckt, je Fahrt nie mehr als ihr Verdienst, Erstattungen ändern bezahlte Positionen nicht', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000), b = delivered(d.uid, 4000), c = delivered(d.uid, 6000);
  await refund(b, { amount: 20, reason: 'Teil ungeklärt', liability: 'unclear' });
  const p1 = (await call('POST', '/driver/payouts', d.token)).body; await call('POST', `/admin/payouts/${p1.id}/paid`, 'KEY');
  assert.equal(p1.amount, 180);
  const items = (pid: string) => all('SELECT * FROM payout_items WHERE payout_id = ?', pid);
  assert.equal(items(p1.id).reduce((s, i) => s + i.amount_cents, 0), 18000);
  for (const [oid, e] of [[a, 9000], [b, 3600], [c, 5400]] as const)
    assert.equal(one(`SELECT COALESCE(SUM(amount_cents),0) s FROM payout_items WHERE order_id = ? AND kind = 'earning'`, oid)!.s, e);
  // Nach der Auszahlung: Erstattung mit Verantwortung Fahrer → nur Forderung, die gebuchten Positionen bleiben
  const snap = JSON.stringify(items(p1.id));
  await refund(c, { reason: 'Verlust', liability: 'driver', liabilityNote: 'Zustellung nicht nachgewiesen' });
  assert.equal(JSON.stringify(items(p1.id)), snap);
  assert.equal((await earnings(d.token)).available, 0);
  assert.equal(claimOf(c).amount_cents, 5400);
  for (const o of [a, b, c]) checkBalance(o);
});
