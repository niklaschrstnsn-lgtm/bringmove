/* Migration 2026-12-17-01-transport-refunds: Altfälle übernehmen, ohne Guthaben oder Kontostände zu verändern */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId } = await import('./fixtures.ts');
const { db, one, all, run, id, now } = await import('../src/db.ts');
const { MIGRATIONS, runMigrations } = await import('../src/migrations.ts');
const { balance } = await import('../src/payouts.ts');
const { orderMoney } = await import('../src/refunds.ts');
await buildApp();
createTestAccounts();
const customer = testAccountId(0);

function driver(name: string) {
  const uid = id('u');
  run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, created_at) VALUES (?, 'driver', ?, 'x', ?, 'Alt', ?)`, uid, `${name}@alt.de`, name, now());
  run(`INSERT INTO drivers (user_id, verification, account_type) VALUES (?, 'verified', 'individual')`, uid);
  return uid;
}
let t0 = now() - 30 * 86400_000;
/** Zustellung wie im alten Code: festgeschriebene Werte, Zahlung mit Status */
function order(did: string, price: number, payStatus: 'captured' | 'refunded') {
  const oid = id('o'); t0 += 3600_000;
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, service_cents, fee_cents, driver_earning_cents, pickup_code, delivery_code, created_at, delivered_at)
       VALUES (?,?, 'Alt', 'Möbel', 'M', 0, 'a', '64285', 'x', 'v', '', 'b', '64283', 'y', '2026-11-01', '10:00–12:00', 'delivered', ?, ?, 200, ?, ?, '1', '2', ?, ?)`,
    oid, customer, did, price, Math.round(price / 10), price - Math.round(price / 10), t0, t0);
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, test, created_at, updated_at, refunded_at) VALUES (?,?,?,?,?, 'test', 1, ?, ?, ?)`,
    id('pay'), oid, customer, price + 200, payStatus, t0, t0, payStatus === 'refunded' ? t0 + 7200_000 : null);
  return oid;
}
function payout(did: string, cents: number, status: string) {
  const pid = id('po'); t0 += 3600_000;
  run(`INSERT INTO payouts (id, user_id, amount_cents, status, holder, iban_enc, iban_masked, reference, created_at) VALUES (?,?,?,?, 'x', 'x', 'DE•', 'ref', ?)`, pid, did, cents, status, t0);
  return pid;
}
/** Guthaben-Formel vor der Korrektur (nur eingezogene Zahlungen zählen) */
function oldAvailable(did: string) {
  const earned = all(`SELECT o.id, o.driver_earning_cents e FROM orders o WHERE o.driver_id = ? AND o.status = 'delivered' AND o.driver_earning_cents IS NOT NULL`, did)
    .filter(o => { const p = one('SELECT status FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1', o.id); return !p || p.status === 'captured'; })
    .reduce((s, o) => s + o.e, 0);
  return earned - one(`SELECT COALESCE(SUM(amount_cents),0) s FROM payouts WHERE user_id = ? AND status != 'failed'`, did)!.s;
}

test('Altfälle: Guthaben vor und nach der Migration gleich, Altfall dokumentiert, Auszahlungen zugeordnet', () => {
  // Fahrer A: der gemeldete Fehler – erst ausgezahlt, dann erstattet (alter Stand: −45 €)
  const a = driver('Anna');
  const a1 = order(a, 10000, 'captured');
  payout(a, 9000, 'paid');
  run(`UPDATE payments SET status = 'refunded' WHERE order_id = ?`, a1);
  order(a, 5000, 'captured');
  // Fahrer B: Erstattung vor der Auszahlung, Auszahlung beantragt
  const b = driver('Ben');
  order(b, 3000, 'refunded');
  order(b, 2000, 'captured');
  payout(b, 1800, 'requested');
  // Fahrer C: ohne Erstattung, mit fehlgeschlagener und bezahlter Auszahlung
  const c = driver('Cem');
  order(c, 4000, 'captured');
  payout(c, 3600, 'failed');
  payout(c, 3600, 'paid');

  const before = [a, b, c].map(oldAvailable);
  assert.deepEqual(before, [-4500, 0, 0]);
  // Datenstand „vor der Migration“ herstellen und Migration erneut laufen lassen
  run('DELETE FROM payout_items'); run('DELETE FROM claim_events'); run('DELETE FROM claim_statements'); run('DELETE FROM driver_claims'); run('DELETE FROM refund_liability_log'); run('DELETE FROM order_refunds'); run('UPDATE payments SET refunded_cents = 0');
  MIGRATIONS.find(m => m.id === '2026-12-17-01-transport-refunds')!.up(db as any);

  assert.deepEqual([a, b, c].map(u => balance(u).available), before, 'kein Guthaben verändert');
  const legacy = all(`SELECT * FROM order_refunds WHERE liability = 'legacy'`);
  assert.equal(legacy.length, 2);
  for (const r of legacy) assert.equal(all('SELECT * FROM refund_liability_log WHERE refund_id = ?', r.id).length, 1);
  assert.equal(one('SELECT COUNT(*) n FROM driver_claims')!.n, 0, 'keine automatische Forderung aus Altfällen');
  for (const p of all(`SELECT * FROM payouts WHERE status != 'failed'`))
    assert.equal(one('SELECT SUM(amount_cents) s FROM payout_items WHERE payout_id = ?', p.id)!.s, p.amount_cents, 'Zuordnung deckt jede Auszahlung exakt');
  // Altfall-Erstattung bildet das alte Verhalten nach (Prüfregel)
  const m = orderMoney(one('SELECT * FROM orders WHERE id = ?', a1)!);
  assert.equal(m.earningNetCents, 0); assert.equal(m.feeNetCents, 0); assert.equal(m.serviceNetCents, 0);
  assert.equal(m.earningNetCents + m.feeNetCents + m.serviceNetCents - m.borneCents, m.paidCents! - m.refundedCents);
  // Migration ist wiederholbar, ohne doppelte Altfälle
  MIGRATIONS.find(m => m.id === '2026-12-17-01-transport-refunds')!.up(db as any);
  assert.equal(all(`SELECT * FROM order_refunds WHERE liability = 'legacy'`).length, 2);
});

test('Altfall prüfen: Team ordnet die Verantwortung neu zu – erst dann ändert sich das Guthaben, mit Benachrichtigung', async () => {
  const { setLiability } = await import('../src/refunds.ts');
  const a = one(`SELECT id FROM users WHERE email = 'Anna@alt.de'`)!.id;
  const r = one(`SELECT r.* FROM order_refunds r JOIN orders o ON o.id = r.order_id WHERE r.liability = 'legacy' AND o.driver_id = ?`, a)!;
  setLiability(null, r.id, { liability: 'platform', note: 'Altfall geprüft: Fahrer nicht verantwortlich' });
  assert.equal(balance(a).available, 4500, 'stille Verrechnung aus der Zeit vor der Korrektur aufgehoben');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'refund_info'`, a));
});

test('Abbruch mitten in der Migration: alles zurückgerollt, Kontostände unverändert; danach sauber wiederholbar', () => {
  const ID = '2026-12-17-01-transport-refunds';
  const drivers = all(`SELECT DISTINCT driver_id FROM orders WHERE driver_id IS NOT NULL`).map(r => r.driver_id as string);
  // Stand „vor der Migration“ wirklich herstellen: neue Tabellen und Spalte weg, Eintrag in schema_migrations weg
  for (const t of ['claim_events', 'claim_statements', 'payout_items', 'driver_claims', 'refund_liability_log', 'order_refunds']) db.exec(`DROP TABLE ${t}`);
  db.exec('ALTER TABLE payments DROP COLUMN refunded_cents');
  run('DELETE FROM schema_migrations WHERE id = ?', ID);
  // Altlast ohne Betrag darf die Migration nicht stoppen
  const z = driver('Zoe'); const zo = order(z, 0, 'refunded'); run('UPDATE payments SET amount_cents = 0 WHERE order_id = ?', zo);
  const before = drivers.map(oldAvailable);
  const cols = () => all('PRAGMA table_info(payments)').map(c => c.name as string);
  const tables = () => all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('order_refunds','refund_liability_log','driver_claims','payout_items','claim_statements','claim_events')`).length;

  // Abbruch erzwingen: die Migration scheitert beim Buchen des ersten Altfalls
  db.exec(`CREATE TEMP TRIGGER mig_abort BEFORE UPDATE ON payments BEGIN SELECT RAISE(ABORT, 'Testabbruch'); END`);
  assert.throws(() => runMigrations(db as any), /2026-12-17-01-transport-refunds fehlgeschlagen: Testabbruch/);
  assert.equal(tables(), 0, 'keine halb angelegten Tabellen');
  assert.ok(!cols().includes('refunded_cents'), 'Spalte zurückgerollt');
  assert.equal(one('SELECT COUNT(*) n FROM schema_migrations WHERE id = ?', ID)!.n, 0, 'nicht als erledigt markiert');
  assert.deepEqual(drivers.map(oldAvailable), before, 'Kontostände unverändert');

  // Ursache behoben → Migration läuft beim nächsten Start vollständig
  db.exec('DROP TRIGGER mig_abort');
  runMigrations(db as any);
  assert.equal(tables(), 6);
  assert.equal(one('SELECT COUNT(*) n FROM schema_migrations WHERE id = ?', ID)!.n, 1);
  assert.deepEqual(drivers.map(u => balance(u).available), before, 'Kontostände nach der Migration wie vorher');
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds WHERE order_id = ?', zo)!.n, 0, 'Zahlung ohne Betrag übersprungen');
  const n = one('SELECT COUNT(*) n FROM order_refunds')!.n;
  runMigrations(db as any); // läuft kein zweites Mal
  assert.equal(one('SELECT COUNT(*) n FROM order_refunds')!.n, n);
  for (const p of all(`SELECT * FROM payouts WHERE status != 'failed'`))
    assert.equal(one('SELECT SUM(amount_cents) s FROM payout_items WHERE payout_id = ?', p.id)!.s, p.amount_cents);
});
