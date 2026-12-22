/* Weiterleitung nach dem Übergabe-PIN und Erstattungen über Mollie (Schritt 5–6, Eigentümer 22.12.2026) – nur gegen die Attrappe.
 * Regeln: Anteil Kurier = Lieferpreis − Provision an sein Mollie-Konto, Wiederholung bei 404/vorübergehenden Fehlern, Warnung ab Tag 60;
 * Erstattungen trägt BringMove, beim Kurier zurückgeholt wird nur nach endgültig bestätigter „Verantwortung Kurier“. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
process.env.PAYMENT_PROVIDER = 'mollie';
process.env.MOLLIE_API_KEY = 'test_' + 'A'.repeat(30);
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { one, all, run, now, id } = await import('../src/db.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const M = await import('../src/mollie.ts');
const { createMollieFake } = await import('../src/mollie-fake.ts');
const { processMollieRefunds } = await import('../src/checkout.ts');
const { processRoutes, processOrderRefunds } = await import('../src/mollieroutes.ts');
const { cockpit } = await import('../src/cockpit.ts');
const fake = createMollieFake();
M.useMollieTransport(fake.transport);
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} });
  let body: any = r.body; try { body = r.json(); } catch { /* leer */ } return { status: r.statusCode, body };
};
const webhook = (rid: string) => app.inject({ method: 'POST', url: '/api/mollie/webhook', payload: `id=${encodeURIComponent(rid)}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
const login = async (email: string) => (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const k = await login(TEST_ACCOUNTS[0].email), f = await login(TEST_ACCOUNTS[1].email);
const uid = (email: string) => one('SELECT id FROM users WHERE email = ?', email)!.id as string;
const fId = uid(TEST_ACCOUNTS[1].email);
run(`INSERT INTO mollie_accounts (user_id, organization_id, onboarding_status, can_receive, test, created_at, updated_at) VALUES (?, 'org_k1', 'completed', 1, 1, ?, ?)`, fId, now(), now());
fake.addOrganization('org_k1', true);
run(`UPDATE drivers SET trade_status = 'registered' WHERE user_id = ?`, fId);
await call('POST', '/driver/online', f, { online: true });
const meta = (await call('GET', '/meta')).body;
let slot = 0;
const order = (title: string) => ({ title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789',
  dropStreet: 'Rheinstraße 5', dropZip: '64283', date: addDays(berlinDate(), 1 + Math.floor(slot / 6)), slot: meta.slots[slot++ % 6] });

/** Anfrage → Angebot (30 €) → bezahlt (Webhook) → bestätigt. Kunde zahlt 32 € (Tests: 2 € Servicegebühr, 10 % Provision → Kurier 27 €). */
async function booked(title: string, price = 30) {
  const o = (await call('POST', '/orders', k, order(title))).body;
  assert.equal((await call('POST', `/orders/${o.id}/offer`, f, { price })).status, 200);
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  assert.equal((await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true })).status, 200);
  const c = one('SELECT * FROM checkouts WHERE order_id = ? ORDER BY created_at DESC LIMIT 1', o.id)!;
  fake.setStatus(c.provider_ref, 'paid');
  await webhook(c.provider_ref);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', o.id)!.status, 'confirmed');
  return o.id as string;
}
/** Übergabe mit PIN (Abholung übersprungen) */
async function deliver(oid: string) {
  run(`UPDATE orders SET status = 'at_dropoff', delivery_code = '4711' WHERE id = ?`, oid);
  const photos = [id('up'), id('up')];
  for (const p of photos) run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', p, fId, p + '.jpg', 'image/jpeg', now());
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, f, { code: '4711', photoIds: photos });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'delivered');
}
const routeOf = (oid: string) => one(`SELECT * FROM payment_routes WHERE order_id = ? AND kind = 'courier'`, oid)!;
const payOf = (oid: string) => one('SELECT * FROM payments WHERE order_id = ?', oid)!;
const refundRow = (oid: string) => one('SELECT * FROM order_refunds WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', oid)!;
const claimOf = (oid: string) => one('SELECT * FROM driver_claims WHERE order_id = ?', oid)!;
const fakeRefundsFor = (oid: string) => fake.refunds.filter(r => r.paymentId === payOf(oid).provider_ref);
const settle = async () => { await new Promise(r => setTimeout(r, 20)); }; // im Hintergrund gestartete Läufe abwarten
const due = () => run(`UPDATE payment_routes SET next_try_at = ? WHERE status = 'pending'`, now() - 1);
const staffRefund = (oid: string, b: Record<string, any>) => call('POST', `/staff/orders/${oid}/refunds`, 'KEY', { reason: 'Gegenstand beschädigt angekommen', ...b });
const decideAfterDeadline = (oid: string) => run('UPDATE driver_claims SET statement_due_at = ? WHERE order_id = ?', now() - 1, oid);

test('Nach dem PIN: Anteil (Lieferpreis − Provision) geht an das Mollie-Konto des Kuriers – genau einmal', async () => {
  const oid = await booked('Kommode');
  await deliver(oid);
  await settle();
  const rt = routeOf(oid);
  assert.equal(rt.status, 'created'); assert.equal(rt.amount_cents, 2700); assert.equal(rt.destination_org, 'org_k1'); assert.equal(rt.user_id, fId);
  const routes = fake.routes.filter(r => r.paymentId === payOf(oid).provider_ref);
  assert.equal(routes.length, 1); assert.equal(routes[0].amountCents, 2700); assert.equal(routes[0].organizationId, 'org_k1');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'payout_routed'`, fId), 'Kurier wird informiert');
  const n = one(`SELECT body FROM notifications WHERE user_id = ? AND type = 'payout_routed' ORDER BY created_at DESC`, fId)!.body as string;
  assert.match(n, /Auszahlungsplan bei Mollie/); assert.doesNotMatch(n, /Werktag|Tagen/); // nie eine feste Frist bis zum Bankkonto
  // Weitere Läufe leiten nicht noch einmal weiter
  await processRoutes(); await processRoutes();
  assert.equal(fake.routes.filter(r => r.paymentId === payOf(oid).provider_ref).length, 1);
  assert.equal((await call('GET', '/staff/mollie/queue', 'KEY')).body.routes.length, 0);
});

test('404 und vorübergehende Fehler: erneut mit wachsendem Abstand; andere Fehler → Konsole, „Erneut versuchen“', async () => {
  const oid = await booked('Regal');
  fake.failNext(404);
  await deliver(oid); await settle();
  let rt = routeOf(oid);
  assert.equal(rt.status, 'pending'); assert.equal(rt.attempts, 1); assert.match(rt.last_error, /404/);
  assert.ok(rt.next_try_at > now() + 30_000 && rt.next_try_at <= now() + 61_000, 'erster neuer Versuch nach etwa einer Minute');
  await processRoutes(); // noch nicht fällig → nichts passiert
  assert.equal(routeOf(oid).attempts, 1);
  due(); fake.failNext(503); await processRoutes();
  rt = routeOf(oid);
  assert.equal(rt.status, 'pending'); assert.equal(rt.attempts, 2); assert.ok(rt.next_try_at > now() + 4 * 60_000, 'zweiter Abstand länger');
  due(); fake.failNext(422); await processRoutes();
  rt = routeOf(oid);
  assert.equal(rt.status, 'failed'); assert.equal(rt.next_try_at, null);
  const q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  const row = q.routes.find((r: any) => r.orderId === oid);
  assert.equal(row.status, 'failed'); assert.equal(row.amount, 27); assert.equal(row.attempts, 3); assert.match(row.lastError, /422/);
  assert.ok(cockpit(['payouts.manage']).todo.some((t: any) => t.label === 'Weiterleitungen an Kuriere fehlgeschlagen'));
  // Nur das Team darf erneut versuchen
  assert.ok([401, 403].includes((await call('POST', `/staff/mollie/routes/${rt.id}/retry`, f)).status));
  const r = await call('POST', `/staff/mollie/routes/${rt.id}/retry`, 'KEY');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.status, 'created');
  assert.equal(fake.routes.filter(x => x.paymentId === payOf(oid).provider_ref).length, 1);
  assert.equal((await call('POST', `/staff/mollie/routes/${rt.id}/retry`, 'KEY')).body.error, 'state');
});

test('Wartet ohne Fehlversuch, solange ein Support-Fall offen oder das Mollie-Konto nicht bereit ist', async () => {
  const oid = await booked('Spiegel');
  run(`INSERT INTO cases (id, user_id, order_id, type, description, step, created_at, updated_at) VALUES (?, ?, ?, 'damage', 'Kratzer', 1, ?, ?)`, 'case_w1', one('SELECT customer_id FROM orders WHERE id = ?', oid)!.customer_id, oid, now(), now());
  await deliver(oid); await settle();
  let rt = routeOf(oid);
  assert.equal(rt.status, 'pending'); assert.equal(rt.attempts, 0); assert.match(rt.hold_reason, /Support-Fall/);
  run('UPDATE cases SET step = 4 WHERE id = ?', 'case_w1');
  run(`UPDATE mollie_accounts SET can_receive = 0 WHERE user_id = ?`, fId);
  due(); await processRoutes();
  rt = routeOf(oid);
  assert.equal(rt.status, 'pending'); assert.equal(rt.attempts, 0); assert.match(rt.hold_reason, /Mollie-Konto/);
  run(`UPDATE mollie_accounts SET can_receive = 1 WHERE user_id = ?`, fId);
  due(); await processRoutes();
  assert.equal(routeOf(oid).status, 'created');
});

test('Frist: ab Tag 60 Warnung in Konsole und Cockpit, nach 90 Tagen kein Versuch mehr', async () => {
  const oid = await booked('Truhe');
  run(`UPDATE mollie_accounts SET can_receive = 0 WHERE user_id = ?`, fId); // hält die Weiterleitung auf
  await deliver(oid); await settle();
  run('UPDATE payments SET created_at = ? WHERE order_id = ?', now() - 61 * 86_400_000, oid);
  let q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  const row = q.routes.find((r: any) => r.orderId === oid);
  assert.equal(row.warn, true); assert.ok(row.daysLeft <= 29 && row.daysLeft >= 28);
  assert.ok(q.counts.routesWarn >= 1);
  assert.ok(cockpit(['payouts.manage']).todo.some((t: any) => /Frist läuft ab/.test(t.label)));
  run('UPDATE payments SET created_at = ? WHERE order_id = ?', now() - 91 * 86_400_000, oid);
  run(`UPDATE mollie_accounts SET can_receive = 1 WHERE user_id = ?`, fId);
  due(); await processRoutes();
  assert.equal(routeOf(oid).status, 'failed'); assert.match(routeOf(oid).last_error, /90 Tagen/);
  assert.equal((await call('POST', `/staff/mollie/routes/${routeOf(oid).id}/retry`, 'KEY')).body.error, 'deadline');
  assert.equal(fake.routes.filter(x => x.paymentId === payOf(oid).provider_ref).length, 0);
  run(`UPDATE payment_routes SET status = 'created' WHERE order_id = ?`, oid); // aus der Warteschlange für die folgenden Tests
  q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  assert.equal(q.routes.some((r: any) => r.orderId === oid), false);
});

test('Storno vor der Abholung: volle Erstattung vom BringMove-Guthaben, Fehler stehen in der Konsole', async () => {
  const oid = await booked('Lampe');
  fake.failNext(500);
  assert.equal((await call('POST', `/orders/${oid}/cancel`, k)).status, 200);
  await settle();
  assert.match(payOf(oid).mollie_error, /Störung/);
  const q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  const row = q.refunds.find((r: any) => r.orderId === oid);
  assert.equal(row.kind, 'storno'); assert.equal(row.state, 'failed'); assert.equal(row.amount, 32);
  assert.equal((await call('POST', `/staff/mollie/refunds/storno/${payOf(oid).id}/retry`, 'KEY')).status, 200);
  assert.equal(payOf(oid).mollie_status, 'refunded'); assert.equal(payOf(oid).mollie_error, null);
  const rf = fakeRefundsFor(oid);
  assert.equal(rf.length, 1); assert.equal(rf[0].amountCents, 3200); assert.equal(rf[0].reverseRouting, false);
  assert.equal(routeOf(oid), undefined, 'vor der Abholung gibt es keine Weiterleitung');
  await processMollieRefunds();
  assert.equal(fakeRefundsFor(oid).length, 1, 'nicht doppelt');
});

test('Erstattung nach der Lieferung, Verantwortung ungeklärt: sofort, BringMove trägt, nichts beim Kurier zurückgeholt', async () => {
  const oid = await booked('Kiste');
  await deliver(oid); await settle();
  const r = await staffRefund(oid, { liability: 'unclear' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await settle();
  const row = refundRow(oid);
  assert.equal(row.mollie_state, 'sent'); assert.equal(row.reverse_cents, 0); assert.equal(row.reverse_routing, 0);
  const rf = fakeRefundsFor(oid);
  assert.equal(rf.length, 1); assert.equal(rf[0].amountCents, 3200); assert.equal(rf[0].reverseRouting, false); assert.equal(rf[0].reversedCents, 0);
  assert.equal(routeOf(oid).reversed_cents, 0); assert.equal(routeOf(oid).status, 'created');
});

test('Verantwortung Kurier, Anteil schon weitergeleitet: Erstattung wartet, nach endgültiger Bestätigung volle Rückholung (reverseRouting)', async () => {
  const oid = await booked('Sofa');
  await deliver(oid); await settle();
  const r = await staffRefund(oid, { liability: 'driver', liabilityNote: 'Transportschaden laut Fotos', statementDays: 7 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await settle();
  assert.equal(refundRow(oid).mollie_state, 'waiting_decision');
  assert.equal(fakeRefundsFor(oid).length, 0, 'Kunde wartet auf die Entscheidung – nichts gesendet');
  assert.match(one(`SELECT body FROM notifications WHERE user_id = (SELECT customer_id FROM orders WHERE id = ?) AND type = 'refund' ORDER BY created_at DESC, rowid DESC`, oid)!.body, /sobald das entschieden ist/);
  const q = (await call('GET', '/staff/mollie/queue', 'KEY')).body.refunds.find((x: any) => x.orderId === oid);
  assert.equal(q.state, 'waiting_decision'); assert.equal(q.canAdvance, true);
  await processOrderRefunds(); assert.equal(fakeRefundsFor(oid).length, 0, 'Hintergrundlauf sendet nichts vor der Entscheidung');
  // Vor Fristablauf keine Entscheidung
  const cl = claimOf(oid);
  assert.equal((await call('POST', `/staff/claims/${cl.id}/confirm`, 'KEY', { evidence: 'Fotos bei Abholung und Übergabe verglichen', note: 'Schaden beim Transport entstanden' })).body.error, 'statement_pending');
  decideAfterDeadline(oid);
  const c = await call('POST', `/staff/claims/${cl.id}/confirm`, 'KEY', { evidence: 'Fotos bei Abholung und Übergabe verglichen', note: 'Schaden beim Transport entstanden' });
  assert.equal(c.status, 200, JSON.stringify(c.body)); assert.equal(c.body.status, 'settled_order');
  await settle();
  const row = refundRow(oid);
  assert.equal(row.mollie_state, 'sent'); assert.equal(row.reverse_cents, 2700); assert.equal(row.reverse_routing, 1);
  const rf = fakeRefundsFor(oid);
  assert.equal(rf.length, 1); assert.equal(rf[0].amountCents, 3200); assert.equal(rf[0].reverseRouting, true);
  assert.equal(routeOf(oid).status, 'reversed'); assert.equal(routeOf(oid).reversed_cents, 2700);
  assert.match(one(`SELECT body FROM notifications WHERE user_id = ? AND type = 'claim_confirmed' ORDER BY created_at DESC`, fId)!.body, /über Mollie von deinem weitergeleiteten Anteil/);
  // Nach der Rückholung kann nicht mehr einfach erlassen werden
  assert.equal((await call('POST', `/staff/claims/${cl.id}/waive`, 'KEY', { note: 'Doch kein Schaden' })).body.error, 'claim_settled');
});

test('Teilerstattung mit Verantwortung Kurier: nach Bestätigung Teil-Rückholung (routingReversals)', async () => {
  const oid = await booked('Stuhl');
  await deliver(oid); await settle();
  assert.equal((await staffRefund(oid, { liability: 'driver', liabilityNote: 'Bein abgebrochen', statementDays: 3, amountCents: 1000 })).status, 200);
  decideAfterDeadline(oid);
  assert.equal((await call('POST', `/staff/claims/${claimOf(oid).id}/confirm`, 'KEY', { evidence: 'Foto vom Bein, Aussage Kunde', note: 'Beim Tragen beschädigt' })).status, 200);
  await settle();
  const rf = fakeRefundsFor(oid);
  assert.equal(rf.length, 1); assert.equal(rf[0].amountCents, 1000); assert.equal(rf[0].reverseRouting, false); assert.equal(rf[0].reversedCents, 900); // 10 € − 10 % Provision
  const call0 = fake.calls.filter(x => x.path.endsWith('/refunds') && (x.body as any)?.routingReversals).at(-1)!;
  assert.deepEqual((call0.body as any).routingReversals, [{ amount: { currency: 'EUR', value: '9.00' }, source: { type: 'organization', organizationId: 'org_k1' } }]);
  assert.equal(routeOf(oid).reversed_cents, 900); assert.equal(routeOf(oid).status, 'created');
});

test('Erlassen oder vorab erstatten: ohne Rückholung, BringMove trägt', async () => {
  const a = await booked('Tisch');
  await deliver(a); await settle();
  await staffRefund(a, { liability: 'driver', liabilityNote: 'Kante beschädigt', statementDays: 5 });
  assert.equal(refundRow(a).mollie_state, 'waiting_decision');
  assert.equal((await call('POST', `/staff/claims/${claimOf(a).id}/waive`, 'KEY', { note: 'Schaden war schon vorher da' })).status, 200);
  await settle();
  assert.equal(refundRow(a).mollie_state, 'sent'); assert.equal(refundRow(a).reverse_cents, 0);
  assert.equal(fakeRefundsFor(a)[0].reverseRouting, false); assert.equal(fakeRefundsFor(a)[0].reversedCents, 0);
  assert.equal(routeOf(a).reversed_cents, 0);

  const b = await booked('Vitrine');
  await deliver(b); await settle();
  await staffRefund(b, { liability: 'driver', liabilityNote: 'Glas gesprungen', statementDays: 14 });
  const rid = refundRow(b).id;
  assert.equal((await call('POST', `/staff/mollie/refunds/${rid}/advance`, 'KEY', { note: 'x' })).body.error, 'validation');
  const adv = await call('POST', `/staff/mollie/refunds/${rid}/advance`, 'KEY', { note: 'Kunde soll nicht warten' });
  assert.equal(adv.status, 200, JSON.stringify(adv.body)); assert.equal(adv.body.state, 'sent');
  assert.equal(fakeRefundsFor(b)[0].reversedCents, 0);
  assert.equal((await call('POST', `/staff/mollie/refunds/${rid}/advance`, 'KEY', { note: 'Nochmal versucht' })).body.error, 'state');
  // Spätere Bestätigung holt nichts mehr über Mollie zurück – der Rest bleibt eine offene Forderung (Überweisung)
  decideAfterDeadline(b);
  const c = await call('POST', `/staff/claims/${claimOf(b).id}/confirm`, 'KEY', { evidence: 'Fotos zeigen Sprung nach Übergabe', note: 'Beim Ausladen gesprungen' });
  assert.equal(c.body.status, 'confirmed'); assert.equal(c.body.open, 27);
  assert.equal(fakeRefundsFor(b).length, 1); assert.equal(routeOf(b).reversed_cents, 0);
  // Verrechnung mit späteren Auszahlungen gibt es mit Mollie (noch) nicht
  assert.equal((await call('POST', `/driver/claims/${claimOf(b).id}/offset`, f, { confirm: true })).body.error, 'mollie_offset');
});

test('Anteil noch nicht weitergeleitet: Erstattung sofort, bestätigte Rückforderung verringert die Weiterleitung', async () => {
  const oid = await booked('Kommode klein');
  run(`INSERT INTO cases (id, user_id, order_id, type, description, step, created_at, updated_at) VALUES (?, ?, ?, 'damage', 'Delle', 1, ?, ?)`, 'case_w2', one('SELECT customer_id FROM orders WHERE id = ?', oid)!.customer_id, oid, now(), now());
  await deliver(oid); await settle();
  assert.equal(routeOf(oid).status, 'pending');
  await staffRefund(oid, { liability: 'driver', liabilityNote: 'Delle beim Tragen', statementDays: 2, amountCents: 1000, caseId: 'case_w2' });
  await settle();
  assert.equal(refundRow(oid).mollie_state, 'sent', 'kein Warten – es ist noch nichts beim Kurier');
  assert.equal(fakeRefundsFor(oid)[0].reversedCents, 0);
  decideAfterDeadline(oid);
  assert.equal((await call('POST', `/staff/claims/${claimOf(oid).id}/confirm`, 'KEY', { evidence: 'Fotos vor und nach der Fahrt', note: 'Delle beim Tragen entstanden' })).body.status, 'settled_order');
  run('UPDATE cases SET step = 4 WHERE id = ?', 'case_w2');
  due(); await processRoutes();
  const rt = routeOf(oid);
  assert.equal(rt.status, 'created'); assert.equal(rt.amount_cents, 1800); // 27 € − 9 € bestätigte Rückforderung
});

test('Erstattung über Mollie scheitert: Wiederholung, dann „Fehlgeschlagen“ und „Erneut versuchen“ in der Konsole', async () => {
  const oid = await booked('Hocker');
  await deliver(oid); await settle();
  fake.failNext(503);
  await staffRefund(oid, { liability: 'platform', liabilityNote: 'Unser Fehler in der App' });
  await settle();
  let row = refundRow(oid);
  assert.equal(row.mollie_state, 'pending'); assert.equal(row.attempts, 1); assert.ok(row.next_try_at > now());
  run('UPDATE order_refunds SET next_try_at = ? WHERE id = ?', now() - 1, row.id);
  fake.failNext(422); await processOrderRefunds();
  row = refundRow(oid);
  assert.equal(row.mollie_state, 'failed');
  const q = (await call('GET', '/staff/mollie/queue', 'KEY')).body;
  assert.equal(q.refunds.find((x: any) => x.id === row.id).state, 'failed');
  assert.ok(cockpit(['payouts.manage']).todo.some((t: any) => t.label === 'Erstattungen über Mollie fehlgeschlagen'));
  const r = await call('POST', `/staff/mollie/refunds/nach_lieferung/${row.id}/retry`, 'KEY');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state, 'sent');
  assert.equal(fakeRefundsFor(oid).length, 1);
  // Das Team sieht den Stand auch im Auftrag
  const detail = (await call('GET', `/staff/orders/${oid}/refunds`, 'KEY')).body;
  assert.equal(detail.refunds[0].mollie.state, 'sent');
});

test('Testanbieter: keine Weiterleitungen, Warteschlange meldet Mollie als aus', async () => {
  const { queueCourierRoute } = await import('../src/mollieroutes.ts');
  const { config } = await import('../src/config.ts');
  const before = config.paymentProvider;
  (config as any).paymentProvider = 'test';
  try {
    assert.equal(queueCourierRoute('irgendwas'), null);
    assert.equal((await call('GET', '/staff/mollie/queue', 'KEY')).body.active, false);
  } finally { (config as any).paymentProvider = before; }
  assert.equal(all(`SELECT * FROM payment_routes WHERE order_id = 'irgendwas'`).length, 0);
});
