/* R-17 (Eigentümer 21.12.2026): Testgeld darf nie in eine echte SEPA-Datei gelangen.
 * Teil 1: Echtgeld-Sperre im Code (`realPayouts.open`, Standard geschlossen, keine Umgebungsvariable).
 *         Bei geschlossener Sperre: beide Exportwege und der Abruf gespeicherter Dateien abgelehnt, kein „ausgezahlt“ von Hand –
 *         auch mit gültiger SEPA-IBAN, gültigem Exportschlüssel, echter Zahlungsgrundlage und Live-Betrieb.
 * Teil 2: Bei (künftig) geöffneter Sperre: Testgeld, Altbestände und Umgehungen über Datensätze bleiben blockiert.
 * Nur Testdaten, keine echten Konten oder Zahlungen. Bestehende Auszahlungen werden nur gelesen. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-r17-up-'));
process.env.ADMIN_KEY = 'k';
const BACKEND = fileURLToPath(new URL('..', import.meta.url));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, TEST_PASSWORD, markPaymentReal } = await import('./fixtures.ts');
const { one, all, run, id, now } = await import('../src/db.ts');
const { hashPassword } = await import('../src/auth.ts');
const P = await import('../src/payouts.ts');
const Pay = await import('../src/payments.ts');
const { config } = await import('../src/config.ts');
const { createStaff } = await import('../src/staff.ts');
const app = await buildApp();
createTestAccounts();
const customer = testAccountId(0);
const IBAN = 'DE89370400440532013000';
const KEY = randomBytes(32).toString('hex');

async function call(method: string, url: string, token?: string, payload?: any) {
  const headers: Record<string, string> = token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {};
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  let body: any; try { body = r.json(); } catch { body = r.body; }
  return { status: r.statusCode, body, raw: r.body };
}
createStaff({ email: 'inhaber@r17.de', password: TEST_PASSWORD, firstName: 'In', lastName: 'Haber', role: 'owner' });
const OWNER = (await call('POST', '/staff/login', undefined, { email: 'inhaber@r17.de', password: TEST_PASSWORD })).body.token as string;
assert.ok(OWNER);

let n = 0;
async function driver() {
  n++; const uid = id('u'), email = `r17_${n}@test.de`;
  run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, terms_version, created_at)
       VALUES (?, 'driver', ?, ?, 'Erika', 'Muster', ?, 1, 'verified', 1, '01.01.1990', 'testphase', ?)`, uid, email, hashPassword(TEST_PASSWORD), `+4915317${String(n).padStart(4, '0')}`, now());
  run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, account_type) VALUES (?, 'verified', 'ok', ?, 0, 'Transporter', 'individual')`, uid, now());
  const token = (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
  assert.equal((await call('PUT', '/driver/payout-account', token, { holder: 'Erika Muster', iban: IBAN, password: TEST_PASSWORD })).status, 200);
  return { uid, token };
}
let seq = 0;
function order(did: string, cents: number) {
  const oid = id('o'), t = now() - 3600_000 + (++seq) * 1000;
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, service_cents, pickup_code, delivery_code, created_at, confirmed_at, pickup_at, delivered_at)
       VALUES (?,?, 'Testfahrt', 'Möbel', 'M', 0, 'A 1', '64285', 'Darmstadt', 'V', '', 'B 2', '64283', 'Darmstadt', '2026-12-21', '10:00–12:00', 'delivered', ?, ?, 200, '1', '2', ?, ?, ?, ?)`,
    oid, customer, did, cents, t, t, t, t);
  P.bookEarning(oid); return oid;
}
/** Testzahlung über die echten Funktionen (Anbieter „test“) */
function testPaid(did: string, cents: number) { const o = order(did, cents); Pay.authorizeOrder(o, customer, cents + 200, did); Pay.captureOrder(o); return o; }
/** Echte, eingezogene Kundenzahlung (nur Testdaten) */
function realPaid(did: string, cents: number) { const o = testPaid(did, cents); markPaymentReal(o); return o; }
function rawPayout(uid: string, status: string, cents = 4500) {
  const acc = one('SELECT * FROM payout_accounts WHERE user_id = ?', uid)!, pid = id('po');
  run(`INSERT INTO payouts (id, user_id, amount_cents, status, iban_masked, holder, iban_enc, reference, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    pid, uid, cents, status, acc.iban_masked, acc.holder, acc.iban_enc, `Alt ${pid}`, now());
  return pid;
}
const exportNew = () => call('POST', '/admin/sepa-exports', 'KEY');
const exportOld = () => call('GET', '/admin/payouts.sepa.xml', 'KEY');
const exportCount = () => one('SELECT COUNT(*) n FROM sepa_exports')!.n as number;
const statusOf = (pid: string) => one('SELECT status FROM payouts WHERE id = ?', pid)!.status as string;
const noXml = (r: { raw: string }) => !r.raw.includes('<CdtTrfTxInf>') && !r.raw.includes(IBAN);
const payoutsSum = () => createHash('sha256').update(JSON.stringify(all('SELECT * FROM payouts ORDER BY id'))).digest('hex');
const lockAudits = () => one(`SELECT COUNT(*) n FROM audit_log WHERE action = 'Echtgeld-Sperre: abgelehnt'`)!.n as number;
/** Live-Betrieb nachstellen, mit allem, was eine Auszahlung braucht: SEPA-IBAN, Name, gültiger Exportschlüssel */
function liveWithEverything() {
  config.sepa.iban = 'DE02120300000000202051'; config.sepa.name = 'BringMove';
  config.sepaExportKey = KEY; config.sepaExportKeyPrevious = [];
  config.blockTestPayouts = true; config.dev = false;
}
beforeEach(() => {
  P.realPayouts.open = false;
  liveWithEverything();
  // Jeder Test ohne beantragte Auszahlungen anderer Tests (nur Testdaten dieser Datei)
  run(`UPDATE payouts SET status = 'failed', fail_reason = 'Testbereinigung' WHERE status = 'requested'`);
});

/* ================= Teil 1: Sperre im Code ================= */

test('S1 Standard: Sperre geschlossen – auch wenn die Umgebung alles für echte Auszahlungen setzt', () => {
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--input-type=module', '-e',
    `const P = await import('./src/payouts.ts'); console.log(JSON.stringify({ open: P.realPayouts.open }));`], {
    cwd: BACKEND, encoding: 'utf8',
    env: { ...process.env, DB_PATH: ':memory:', NODE_ENV: 'production', PUBLIC_URL: 'http://localhost', JWT_SECRET: randomBytes(32).toString('hex'),
      SEPA_DEBTOR_IBAN: 'DE02120300000000202051', SEPA_DEBTOR_NAME: 'BringMove', SEPA_EXPORT_KEY: KEY, PAYMENT_PROVIDER: 'mollie',
      REAL_PAYOUTS: 'true', REAL_PAYOUTS_ENABLED: 'true', REAL_PAYOUTS_OPEN: '1', PAYOUTS_OPEN: '1' },
  });
  assert.deepEqual(JSON.parse(out.trim().split('\n').pop()!), { open: false });
});

test('S2 Kein Programmteil öffnet die Sperre: einzige Fundstelle im Quellcode ist die Deklaration mit false', () => {
  const src = join(BACKEND, 'src');
  const hits: string[] = [];
  for (const f of readdirSync(src).filter(f => f.endsWith('.ts'))) {
    const text = readFileSync(join(src, f), 'utf8');
    for (const line of text.split('\n')) if (/realPayouts\s*(\.\s*open\s*=[^=]|=\s*\{)/.test(line) || /realPayouts\s*\[/.test(line)) hits.push(`${f}: ${line.trim()}`);
  }
  assert.deepEqual(hits, ['payouts.ts: export const realPayouts = { open: false };']);
  assert.ok(!readFileSync(join(src, 'config.ts'), 'utf8').includes('realPayouts'), 'kein Konfigurationswert');
});

test('S3 Neuer Exportweg: echte Grundlage, IBAN, Schlüssel, Live-Betrieb – 409 real_payouts_locked, keine Datei, nichts geändert', async () => {
  const d = await driver(); realPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal(po.status, 'requested');
  const sum = payoutsSum(), before = exportCount(), audits = lockAudits();
  for (const token of ['KEY', OWNER]) {
    const r = await call('POST', '/admin/sepa-exports', token);
    assert.equal(r.status, 409); assert.equal(r.body.error ?? r.body.code, 'real_payouts_locked'); assert.ok(noXml(r));
  }
  assert.equal(exportCount(), before); assert.equal(statusOf(po.id), 'requested'); assert.equal(payoutsSum(), sum);
  assert.equal(lockAudits(), audits + 2, 'jeder abgelehnte Versuch steht im Protokoll');
});

test('S4 Alter Exportweg payouts.sepa.xml: ebenso 409, keine Datei, nichts geändert', async () => {
  const d = await driver(); realPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  const sum = payoutsSum(), before = exportCount();
  for (const token of ['KEY', OWNER]) {
    const r = await call('GET', '/admin/payouts.sepa.xml', token);
    assert.equal(r.status, 409); assert.equal(r.body.error ?? r.body.code, 'real_payouts_locked'); assert.ok(noXml(r));
  }
  assert.equal(exportCount(), before); assert.equal(statusOf(po.id), 'requested'); assert.equal(payoutsSum(), sum);
});

test('S5 Gespeicherte Datei abrufen: bei geschlossener Sperre 409, auch wenn der Export früher erstellt wurde', async () => {
  const d = await driver(); realPaid(d.uid, 5000);
  await call('POST', '/driver/payouts', d.token);
  P.realPayouts.open = true; // nur in diesem Test: früher erstellter Export
  const c = await exportNew(); assert.equal(c.status, 200);
  P.realPayouts.open = false;
  const r = await call('GET', `/admin/sepa-exports/${c.body.id}.xml`, 'KEY');
  assert.equal(r.status, 409); assert.equal(r.body.error ?? r.body.code, 'real_payouts_locked'); assert.ok(noXml(r));
  assert.equal(one('SELECT fetch_count FROM sepa_exports WHERE id = ?', c.body.id)!.fetch_count, 0, 'kein Abruf gezählt');
});

test('S6 Von Hand „ausgezahlt“: bei geschlossener Sperre immer 409 – echt, Test, beantragt, in Überweisung, Admin-Schlüssel und Inhaber', async () => {
  const dR = await driver(); realPaid(dR.uid, 5000); const pR = (await call('POST', '/driver/payouts', dR.token)).body;
  const dT = await driver(); testPaid(dT.uid, 5000);
  config.blockTestPayouts = false; const pT = (await call('POST', '/driver/payouts', dT.token)).body; config.blockTestPayouts = true;
  const dP = await driver(); const pP = rawPayout(dP.uid, 'processing'); // Altbestand: aus früherem Export
  const sum = payoutsSum();
  for (const pid of [pR.id, pT.id, pP]) for (const token of ['KEY', OWNER]) {
    const r = await call('POST', `/admin/payouts/${pid}/paid`, token, {});
    assert.equal(r.status, 409, pid); assert.equal(r.body.error ?? r.body.code, 'real_payouts_locked');
  }
  assert.equal(payoutsSum(), sum, 'kein Status geändert');
  assert.equal(one(`SELECT COUNT(*) n FROM notifications WHERE type = 'payout_paid' AND user_id IN (?,?,?)`, dR.uid, dT.uid, dP.uid)!.n, 0, 'keine Meldung „überwiesen“');
});

test('S7 Sperre gilt auch außerhalb des Live-Betriebs (NODE_ENV ≠ production)', async () => {
  config.blockTestPayouts = false; config.dev = true;
  const d = await driver(); realPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal((await exportNew()).status, 409); assert.equal((await exportOld()).status, 409);
  assert.equal((await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY', {})).status, 409);
  assert.equal(statusOf(po.id), 'requested');
});

test('S8 „Fehlgeschlagen“ für blockierte Auszahlungen bleibt möglich (bewegt kein Geld, Betrag wieder verfügbar)', async () => {
  const d = await driver(); testPaid(d.uid, 5000);
  config.blockTestPayouts = false; const po = (await call('POST', '/driver/payouts', d.token)).body;
  const r = await call('POST', `/admin/payouts/${po.id}/failed`, 'KEY', { reason: 'Testzahlung' });
  assert.equal(r.status, 200); assert.equal(statusOf(po.id), 'failed');
});

/* ================= Teil 2: hinter der Sperre (künftig geöffnet) ================= */

async function expectBlocked(label: string) {
  P.realPayouts.open = true;
  const before = exportCount(), sum = payoutsSum();
  const a = await exportNew(), b = await exportOld();
  for (const r of [a, b]) { assert.equal(r.status, 409, label); assert.equal(r.body.error ?? r.body.code, 'test_payout', label); assert.ok(noXml(r), label); }
  assert.equal(exportCount(), before, label); assert.equal(payoutsSum(), sum, label);
}

test('U1 Testzahlung über die echten Zahlungsfunktionen, Guthabenschutz aus (Fehlkonfiguration): Export blockiert', async () => {
  config.blockTestPayouts = false;
  const d = await driver(); const o = testPaid(d.uid, 5000);
  assert.deepEqual(Object.values(one('SELECT test, provider FROM payments WHERE order_id = ?', o)!), [1, 'test']);
  assert.equal((await call('POST', '/driver/payouts', d.token)).status, 200);
  await expectBlocked('Testzahlung');
});

test('U2 Testzahlung im Live-Betrieb: schon der Antrag wird abgelehnt', async () => {
  const d = await driver(); testPaid(d.uid, 5000);
  const r = await call('POST', '/driver/payouts', d.token);
  assert.equal(r.status, 400); assert.equal(r.body.error ?? r.body.code, 'test_earnings');
});

test('U3 Altauftrag ohne Zahlungsdatensatz: blockiert', async () => {
  config.blockTestPayouts = false;
  const d = await driver(); order(d.uid, 5000);
  assert.equal((await call('POST', '/driver/payouts', d.token)).status, 200);
  await expectBlocked('ohne Zahlung');
});

test('U4 Alte Auszahlung ohne Posten (direkt in der Datenbank): blockiert', async () => {
  const d = await driver(); rawPayout(d.uid, 'requested');
  await expectBlocked('ohne Posten');
});

test('U5 Alte Auszahlung mit Posten „nicht zugeordnet“: blockiert', async () => {
  const d = await driver(); const pid = rawPayout(d.uid, 'requested');
  run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'unassigned', 4500, ?)`, pid, now());
  await expectBlocked('unassigned');
});

test('U6 Alte Auszahlung, Posten auf eine Testfahrt (direkt geschrieben): blockiert', async () => {
  const d = await driver(); const o = testPaid(d.uid, 5000); const pid = rawPayout(d.uid, 'requested');
  run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, ?, 'earning', 4500, ?)`, pid, o, now());
  await expectBlocked('Posten Testfahrt');
});

test('U7 Widersprüchlicher Zahlungsdatensatz (Anbieter test, test = 0) und (test = 1, anderer Anbieter): blockiert', async () => {
  config.blockTestPayouts = false;
  const d = await driver(); const o1 = testPaid(d.uid, 5000);
  run(`UPDATE payments SET test = 0 WHERE order_id = ?`, o1);
  assert.equal((await call('POST', '/driver/payouts', d.token)).status, 200);
  await expectBlocked('provider test, test 0');
  run(`UPDATE payouts SET status = 'failed' WHERE status = 'requested'`);
  const d2 = await driver(); const o2 = testPaid(d2.uid, 5000);
  run(`UPDATE payments SET provider = 'testbank' WHERE order_id = ?`, o2);
  assert.equal((await call('POST', '/driver/payouts', d2.token)).status, 200);
  await expectBlocked('test 1, anderer Anbieter');
});

test('U8 Status von Hand zurück auf „beantragt“ nach einem Export: 409 export_conflict, keine zweite Datei', async () => {
  P.realPayouts.open = true;
  const d = await driver(); realPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  assert.equal((await exportNew()).status, 200); assert.equal(statusOf(po.id), 'processing');
  run(`UPDATE payouts SET status = 'requested' WHERE id = ?`, po.id); // Manipulation nachgestellt
  const before = exportCount();
  for (const r of [await exportNew(), await exportOld()]) { assert.equal(r.status, 409); assert.equal(r.body.error ?? r.body.code, 'export_conflict'); assert.ok(noXml(r)); }
  assert.equal(exportCount(), before);
  assert.equal((await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY', {})).status, 409);
});

test('U9 Auszahlungen „in Überweisung“ oder „ausgezahlt“ aus dem Altbestand werden nie erneut exportiert', async () => {
  P.realPayouts.open = true;
  const d = await driver(); rawPayout(d.uid, 'processing'); rawPayout(d.uid, 'paid');
  const r = await exportNew();
  assert.equal(r.status, 404); assert.equal(r.body.error ?? r.body.code, 'empty');
});

test('U10 Blockierte Auszahlung bei geöffneter Sperre von Hand „ausgezahlt“: 409 blocked, auch außerhalb des Live-Betriebs', async () => {
  P.realPayouts.open = true; config.blockTestPayouts = false; config.dev = true;
  const d = await driver(); testPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  const r = await call('POST', `/admin/payouts/${po.id}/paid`, 'KEY', {});
  assert.equal(r.status, 409); assert.equal(r.body.error ?? r.body.code, 'blocked'); assert.equal(statusOf(po.id), 'requested');
});

test('U11 Gegenprobe: echte Grundlage bei geöffneter Sperre wird exportiert (der Schutz sperrt nicht alles blind)', async () => {
  P.realPayouts.open = true;
  const d = await driver(); realPaid(d.uid, 5000);
  const po = (await call('POST', '/driver/payouts', d.token)).body;
  const r = await exportOld();
  assert.equal(r.status, 200); assert.match(r.raw, /<InstdAmt Ccy="EUR">45\.00<\/InstdAmt>/);
  assert.equal(statusOf(po.id), 'processing');
});

test('U12 Volle IBAN steht in keiner Antwort der Auszahlungsliste', async () => {
  const r = await call('GET', '/admin/payouts', 'KEY');
  assert.equal(r.status, 200); assert.ok(!r.raw.includes(IBAN));
});
