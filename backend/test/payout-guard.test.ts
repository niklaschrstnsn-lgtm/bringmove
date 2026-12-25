/* Auszahlungsschutz (Plan 3.4, Tests 1–92): Zahlungsgrundlage, Guthabenschutz im Live-Betrieb, immer aktive SEPA-Prüfung,
 * gespeicherte verschlüsselte SEPA-Datei mit eigenem Schlüssel, Statusregeln, Startprüfung, Exportkonflikt.
 * Nur Testdaten: neutrale Testkonten, Testzahlungen, zufällig erzeugte Testschlüssel. Keine echten Zahlungen oder Konten. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_PATH = ':memory:';
const UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-pg-up-'));
process.env.UPLOAD_DIR = UPLOAD_DIR;
process.env.ADMIN_KEY = 'k';
delete process.env.PAYOUT_ENCRYPTION_KEY;
const TEST_DAYS = 14;
const BACKEND = fileURLToPath(new URL('..', import.meta.url));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId, TEST_ACCOUNTS, TEST_PASSWORD, markPaymentReal } = await import('./fixtures.ts');
const D = await import('../src/db.ts');
const { one, all, run, id, now } = D;
const { hashPassword } = await import('../src/auth.ts');
const P = await import('../src/payouts.ts');
const { paymentBasis } = await import('../src/payments.ts');
const { config } = await import('../src/config.ts');
const K = await import('../src/sepa-crypto.ts');
const { createStaff } = await import('../src/staff.ts');
const { codeFor, stepAt } = await import('../src/totp.ts');
const app = await buildApp();
createTestAccounts();
const customer = testAccountId(0);

/* ---------- Testschlüssel: zur Laufzeit zufällig erzeugt, nirgends gespeichert ---------- */
const rawS1 = randomBytes(32), rawS2 = randomBytes(32), rawS3 = randomBytes(32);
const S1 = rawS1.toString('hex');
const S2 = rawS2.toString('base64');
const S3 = rawS3.toString('base64url');
const idOf = (raw: Buffer) => K.sepaKeyId(raw);
const KEY_FORMS = [rawS1, rawS2, rawS3].flatMap(b => [b.toString('hex'), b.toString('base64'), b.toString('base64url'), b.toString('base64').replace(/=+$/, '')]);
const DEBTOR = 'DE02120300000000202051';
const IBAN = 'DE89370400440532013000';
config.sepa.iban = DEBTOR; config.sepa.name = 'BringMove';
const PAYOUT_KEY_AT_START = config.payoutKey;

/* ---------- Aufrufe ---------- */
const seen: string[] = []; // alle API-Antworten (Test 89)
type Res = { status: number; body: any; raw: string; headers: Record<string, any> };
async function call(method: string, url: string, token?: string, payload?: any): Promise<Res> {
  const headers: Record<string, string> = token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {};
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  seen.push(r.body);
  let body: any; try { body = r.json(); } catch { body = r.body; }
  return { status: r.statusCode, body, raw: r.body, headers: r.headers as Record<string, any> };
}
const createExport = (token = 'KEY') => call('POST', '/admin/sepa-exports', token);
const fetchExport = (eid: string, token = 'KEY') => call('GET', `/admin/sepa-exports/${eid}.xml`, token);
const listExports = async () => (await call('GET', '/admin/sepa-exports', 'KEY')).body;
const listPayouts = async () => (await call('GET', '/admin/payouts', 'KEY')).body as any[];
const setStatus = (pid: string, status: string, token = 'KEY', body: any = {}) => call('POST', `/admin/payouts/${pid}/${status}`, token, body);
const earnings = async (token: string) => (await call('GET', '/driver/earnings', token)).body;
const requestPayout = (token: string) => call('POST', '/driver/payouts', token);
const refund = (oid: string, body: any) => call('POST', `/staff/orders/${oid}/refunds`, 'KEY', body.liability === 'driver' && !('statementDays' in body) ? { ...body, statementDays: TEST_DAYS } : body);
const expire = (cid: string) => run('UPDATE driver_claims SET statement_due_at = ? WHERE id = ?', now() - 1, cid);
const confirm = (cid: string, body: any) => { expire(cid); return call('POST', `/staff/claims/${cid}/confirm`, 'KEY', body); };
const claimOf = (oid: string) => one('SELECT * FROM driver_claims WHERE order_id = ? ORDER BY created_at DESC', oid)!;
const payout = (pid: string) => one('SELECT * FROM payouts WHERE id = ?', pid)!;
const statusOf = (pid: string) => payout(pid).status as string;
const exportCount = () => one('SELECT COUNT(*) n FROM sepa_exports')!.n as number;
const auditCount = (action: string) => one('SELECT COUNT(*) n FROM audit_log WHERE action = ?', action)!.n as number;
const items = (pid: string) => all('SELECT * FROM payout_items WHERE payout_id = ? ORDER BY id', pid);
const codes = (r: { reasons: { code: string }[] }) => r.reasons.map(x => x.code);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const guard = (on: boolean) => { config.blockTestPayouts = on; };
const msgIdOf = (xml: string) => /<MsgId>([^<]+)<\/MsgId>/.exec(xml)?.[1];

/* ---------- Testdaten ---------- */
let n = 0;
/** Frischer, geprüfter Fahrer mit eigenem Auszahlungskonto (jeder Test für sich) */
async function newDriver() {
  n++;
  const uid = id('u'), email = `pg${n}@test.de`;
  run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, terms_version, created_at)
       VALUES (?, 'driver', ?, ?, 'Erika', 'Muster', ?, 1, 'verified', 1, '01.01.1990', 'testphase', ?)`, uid, email, hashPassword(TEST_PASSWORD), `+4915300${String(n).padStart(4, '0')}`, now());
  run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, account_type) VALUES (?, 'verified', 'ok', ?, 0, 'Transporter', 'individual')`, uid, now());
  const token = (await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
  assert.ok(token, 'Login');
  assert.equal((await call('PUT', '/driver/payout-account', token, { holder: 'Erika Muster', iban: IBAN, password: TEST_PASSWORD })).status, 200);
  return { uid, token };
}
type Pay = 'test' | 'real' | 'none' | 'authorized';
let seq = 0;
/** Zugestellte Fahrt über die echte Preislogik (bookEarning). Zahlung: Testzahlung, echte eingezogene Zahlung (nur Testdaten), keine oder nur vorgemerkt */
function delivered(driverId: string, priceCents: number, pay: Pay = 'test', title = 'Testfahrt') {
  const oid = id('o'), t = now() - 3600_000 + (++seq) * 1000;
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, service_cents, pickup_code, delivery_code, created_at, confirmed_at, pickup_at, delivered_at)
       VALUES (?,?,?, 'Möbel', 'M', 5000, 'Teststraße 1', '64285', 'Darmstadt', 'Verkäufer', '', 'Teststraße 2', '64283', 'Darmstadt', '2026-12-17', '10:00–12:00', 'delivered', ?, ?, 200, '1', '2', ?, ?, ?, ?)`,
    oid, customer, title, driverId, priceCents, t, t, t, t);
  P.bookEarning(oid);
  if (pay === 'test') addPayment(oid, { status: 'captured', test: 1, provider: 'test', at: t, amount: priceCents + 200 });
  if (pay === 'real') addPayment(oid, { status: 'captured', test: 0, provider: 'testbank', at: t, amount: priceCents + 200 });
  if (pay === 'authorized') addPayment(oid, { status: 'authorized', test: 0, provider: 'testbank', at: t, amount: priceCents + 200, captured: false });
  return oid;
}
/** Zahlungsdatensatz direkt anlegen (nachgestellte Fälle für die Prüfreihenfolge) */
function addPayment(oid: string, p: { status: string; test: number; provider: string; at?: number; amount?: number; captured?: boolean }) {
  const t = p.at ?? now();
  run(`INSERT INTO payments (id, order_id, customer_id, amount_cents, status, provider, provider_ref, test, created_at, updated_at, captured_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    id('pay'), oid, customer, p.amount ?? 3000, p.status, p.provider, id('tp'), p.test, t, t, p.captured === false ? null : t);
}
/** Zugestimmte Rückforderung (Fahrer verantwortlich, bereits ausgezahlter Verdienst, Betrag claimCents) – über die echten Endpunkte */
async function consentedClaim(d: { uid: string; token: string }, claimCents: number) {
  const a = delivered(d.uid, 10000, 'real');
  const po = (await requestPayout(d.token)).body;
  assert.equal((await setStatus(po.id, 'paid')).status, 200);
  assert.equal((await refund(a, { reason: 'Verlust gemeldet', liability: 'driver', liabilityNote: 'Zustellung nicht nachgewiesen' })).status, 200);
  const c = claimOf(a);
  const ok = await confirm(c.id, { evidence: 'Kein Zustellfoto vorhanden', note: 'Zustellung nicht nachgewiesen', amountCents: claimCents });
  assert.equal(ok.body.status, 'confirmed', JSON.stringify(ok.body));
  assert.equal((await call('POST', `/driver/claims/${c.id}/offset`, d.token, { confirm: true })).status, 200);
  return { a, claimId: c.id as string };
}
/** Prüfsumme über Bestandsdaten (IBANs, Zwei-Faktor-Geheimnisse) – Test 77 */
const stockSum = () => sha(JSON.stringify([
  all('SELECT user_id, iban_enc FROM payout_accounts ORDER BY user_id'), all('SELECT id, iban_enc FROM payouts ORDER BY id'),
  all('SELECT id, totp_secret, totp_pending FROM users ORDER BY id')]));

/* ---------- Mitarbeiter (Konsolen-Anmeldung) ---------- */
createStaff({ email: 'inhaber@pg.de', password: TEST_PASSWORD, firstName: 'In', lastName: 'Haber', role: 'owner' });
createStaff({ email: 'support@pg.de', password: TEST_PASSWORD, firstName: 'Sup', lastName: 'Port', role: 'support' });
const staffLogin = async (email: string, code?: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD, code }));
const OWNER = (await staffLogin('inhaber@pg.de')).body.token as string;
const SUPPORT = (await staffLogin('support@pg.de')).body.token as string;
assert.ok(OWNER && SUPPORT);

/* ---------- Teilprozess: Server- und Konfigurationsstart (Tests 14, 73, 79, 81, 88, 89) ---------- */
function childEnv(extra: Record<string, string | undefined>) {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !k.startsWith('NODE_TEST') && !['PAYOUT_ENCRYPTION_KEY', 'SEPA_EXPORT_KEY', 'SEPA_EXPORT_KEY_PREVIOUS', 'NODE_ENV', 'DB_PATH'].includes(k)) env[k] = v;
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) env[k] = v;
  return env;
}
function configIn(extra: Record<string, string | undefined>) {
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--input-type=module', '-e',
    `const { config } = await import('./src/config.ts'); console.log(JSON.stringify({ block: config.blockTestPayouts, payoutKey: config.payoutKey }));`],
  { cwd: BACKEND, env: childEnv({ DB_PATH: ':memory:', ...extra }), encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').pop()!);
}
/** Snapshot der Test-Datenbank in eine eigene Datei (nur Testdaten) */
function snapshot() {
  const dir = mkdtempSync(join(tmpdir(), 'bm-pg-db-')), file = join(dir, 'snap.db');
  D.db.exec(`VACUUM INTO '${file}'`);
  return { dir, file };
}
const startOutputs: string[] = [];
/** Startet src/server.ts als eigenen Prozess; „started“, sobald er läuft, sonst der Exit-Code */
function startServer(file: string, keys: { key?: string; previous?: string }) {
  return new Promise<{ result: 'started' | number; out: string }>((resolve, reject) => {
    const ch = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server.ts'], {
      cwd: BACKEND, env: childEnv({ DB_PATH: file, PORT: '0', HOST: '127.0.0.1', PUBLIC_URL: 'http://localhost', NODE_ENV: 'development', JWT_SECRET: config.jwtSecret, ADMIN_KEY: 'k', UPLOAD_DIR,
        SEPA_EXPORT_KEY: keys.key ?? '', SEPA_EXPORT_KEY_PREVIOUS: keys.previous ?? '', SEPA_DEBTOR_IBAN: DEBTOR }) });
    let out = '', done = false;
    const finish = (result: 'started' | number) => { if (done) return; done = true; clearTimeout(timer); startOutputs.push(out); resolve({ result, out }); };
    const timer = setTimeout(() => { ch.kill('SIGKILL'); reject(new Error('Serverstart: Zeitüberschreitung\n' + out)); }, 60_000);
    const onData = (b: Buffer) => { out += b.toString(); if (out.includes('BringMove API läuft')) { finish('started'); ch.kill('SIGTERM'); } };
    ch.stdout.on('data', onData); ch.stderr.on('data', onData);
    ch.on('exit', code => finish(code ?? -1));
  });
}

beforeEach(() => {
  // Jeder Test beginnt ohne beantragte oder offene Auszahlungen anderer Tests (nur Testdaten)
  run(`UPDATE payouts SET status = 'failed', fail_reason = 'Testbereinigung' WHERE status = 'requested'`);
  run(`UPDATE payouts SET status = 'paid' WHERE status = 'processing'`);
  config.blockTestPayouts = false; config.dev = true; config.paymentProvider = 'test';
  config.sepaExportKey = S1; config.sepaExportKeyPrevious = []; config.payoutKey = PAYOUT_KEY_AT_START;
  P.realPayouts.open = true; // Diese Datei prüft den Schutz hinter der Echtgeld-Sperre; die Sperre selbst prüft test/r17-sperre.test.ts
  delete process.env.PAYOUT_ENCRYPTION_KEY;
  P.sepaFaults.beforeCommit = undefined; P.sepaFaults.statusRows = undefined;
});

/* ================= Schutz an – Grundlage ================= */

test('1 Schutz an: Testzahlung ist nicht auszahlbar, Antrag ergibt test_earnings, nichts wird gebucht', async () => {
  guard(true);
  const d = await newDriver();
  const o = delivered(d.uid, 2250, 'test');
  const e = await earnings(d.token);
  assert.equal(e.available, 0); assert.equal(e.notPayable, 20.25); assert.equal(e.guarded, true);
  assert.equal(e.items.find((i: any) => i.orderId === o).basis, 'test');
  const r = await requestPayout(d.token);
  assert.equal(r.status, 400); assert.equal(r.body.error, 'test_earnings');
  assert.equal(one('SELECT COUNT(*) n FROM payouts WHERE user_id = ?', d.uid)!.n, 0);
  assert.equal(one('SELECT COUNT(*) n FROM payout_items WHERE order_id = ?', o)!.n, 0);
});

test('2 Schutz an: Fahrt ohne Zahlungsdatensatz ist nicht auszahlbar', async () => {
  guard(true);
  const d = await newDriver();
  const o = delivered(d.uid, 3000, 'none');
  const e = await earnings(d.token);
  assert.equal(e.items.find((i: any) => i.orderId === o).basis, 'ohne');
  assert.equal(e.available, 0); assert.equal(e.notPayable, 27);
  assert.equal((await requestPayout(d.token)).body.error, 'test_earnings');
});

test('3 Schutz an: echte und Testfahrt – nur der echte Anteil ist auszahlbar, Posten nur zur echten Fahrt', async () => {
  guard(true);
  const d = await newDriver();
  const real = delivered(d.uid, 3000, 'real'), fake = delivered(d.uid, 2000, 'test');
  const e = await earnings(d.token);
  assert.equal(e.available, 27); assert.equal(e.notPayable, 18);
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 27);
  const it = items(po.id);
  assert.deepEqual(it.map(i => [i.kind, i.order_id, i.amount_cents]), [['earning', real, 2700]]);
  assert.ok(!it.some(i => i.order_id === fake));
  assert.equal((await createExport()).status, 200);
  assert.equal(statusOf(po.id), 'processing');
});

test('4 Schutz an: zugestimmte Rückforderung wird nur mit echtem Verdienst verrechnet', async () => {
  guard(true);
  const d = await newDriver();
  const { claimId } = await consentedClaim(d, 9000);
  const fake = delivered(d.uid, 5000, 'test'), real = delivered(d.uid, 6000, 'real');
  const e = await earnings(d.token);
  assert.equal(e.available, 54); assert.equal(e.notPayable, 45);
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 0, 'nur Verrechnung'); assert.equal(po.status, 'paid');
  const it = items(po.id);
  assert.deepEqual(it.filter(i => i.kind === 'earning').map(i => [i.order_id, i.amount_cents]), [[real, 5400]], 'Verdienstposten nur zur echten Fahrt');
  assert.equal(it.find(i => i.kind === 'claim_offset')!.amount_cents, 5400, 'Verrechnung höchstens so hoch wie der echte Verdienst');
  assert.ok(!it.some(i => i.order_id === fake));
  assert.equal((await call('GET', '/driver/claims', d.token)).body.find((c: any) => c.id === claimId).open, 36);
});

test('5 Schutz an: früher ausgezahlte Test-Auszahlung (Altbestand) führt zu keinem negativen oder falschen Guthaben', async () => {
  const d = await newDriver();
  delivered(d.uid, 5000, 'test');
  const old = (await requestPayout(d.token)).body;
  // Seit R-17 (21.12.2026) lässt sich eine Test-Auszahlung auch in der Entwicklung nicht mehr von Hand „ausgezahlt“ setzen …
  assert.equal((await setStatus(old.id, 'paid')).status, 409, 'blockiert, auch in der Entwicklung');
  // … Altbestand aus der Zeit davor direkt nachstellen (nur Testdaten)
  run(`UPDATE payouts SET status = 'paid', paid_at = ? WHERE id = ?`, now(), old.id);
  guard(true);
  let e = await earnings(d.token);
  assert.equal(e.available, 0); assert.equal(e.notPayable, 0);
  const real = delivered(d.uid, 3000, 'real');
  e = await earnings(d.token);
  assert.equal(e.available, 27); assert.equal(e.notPayable, 0);
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 27);
  assert.deepEqual(items(po.id).map(i => i.order_id), [real]);
});

/* ================= SEPA (immer aktiv) ================= */

test('6 SEPA: Posten unassigned → 409, keine Datei, Status bleibt beantragt', async () => {
  const d = await newDriver();
  delivered(d.uid, 3000, 'real');
  const po = (await requestPayout(d.token)).body;
  run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'unassigned', 0, ?)`, po.id, now());
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'test_payout');
  assert.ok(codes(r.body.details.blocked[0]).includes('unassigned'));
  assert.ok(!r.raw.includes('<?xml'));
  assert.equal(exportCount(), before); assert.equal(statusOf(po.id), 'requested');
});

test('7 SEPA: Verdienstposten zu einer Testfahrt → 409', async () => {
  const d = await newDriver();
  delivered(d.uid, 3000, 'test');
  const po = (await requestPayout(d.token)).body;
  const r = await createExport();
  assert.equal(r.status, 409); assert.deepEqual(codes(r.body.details.blocked[0]), ['test']);
  assert.equal(statusOf(po.id), 'requested');
});

test('8 SEPA: Verdienstposten zu einer Fahrt ohne Zahlungsdatensatz → 409', async () => {
  const d = await newDriver();
  delivered(d.uid, 3000, 'none');
  const po = (await requestPayout(d.token)).body;
  const r = await createExport();
  assert.equal(r.status, 409); assert.deepEqual(codes(r.body.details.blocked[0]), ['ohne']);
  assert.equal(statusOf(po.id), 'requested');
});

test('9 SEPA: ein Cent Abweichung, auch mit Verrechnung → 409', async () => {
  const d1 = await newDriver();
  delivered(d1.uid, 3000, 'real');
  const p1 = (await requestPayout(d1.token)).body;
  run('UPDATE payouts SET amount_cents = amount_cents + 1 WHERE id = ?', p1.id);
  const d2 = await newDriver();
  await consentedClaim(d2, 2000);
  delivered(d2.uid, 6667, 'real');
  const p2 = (await requestPayout(d2.token)).body;
  assert.equal(p2.amount, 40);
  run(`UPDATE payout_items SET amount_cents = 1999 WHERE payout_id = ? AND kind = 'claim_offset'`, p2.id);
  const r = await createExport();
  assert.equal(r.status, 409);
  const byId = new Map(r.body.details.blocked.map((b: any) => [b.payoutId, codes(b)]));
  assert.deepEqual(byId.get(p1.id), ['sum_mismatch']); assert.deepEqual(byId.get(p2.id), ['sum_mismatch']);
  assert.equal(statusOf(p1.id), 'requested'); assert.equal(statusOf(p2.id), 'requested');
});

test('10 SEPA: eine gültige und eine blockierte Auszahlung → ganzer Export bricht ab, beide bleiben beantragt', async () => {
  const d1 = await newDriver(), d2 = await newDriver();
  delivered(d1.uid, 3000, 'real'); delivered(d2.uid, 3000, 'test');
  const ok = (await requestPayout(d1.token)).body, bad = (await requestPayout(d2.token)).body;
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.details.blocked.map((b: any) => b.payoutId), [bad.id]);
  assert.equal(statusOf(ok.id), 'requested'); assert.equal(statusOf(bad.id), 'requested');
  assert.equal(exportCount(), before);
});

test('11 SEPA: nur gültige Auszahlungen, auch mit Verrechnung → Export wie bisher', async () => {
  const d1 = await newDriver(), d2 = await newDriver();
  delivered(d1.uid, 3000, 'real');
  await consentedClaim(d2, 2000);
  delivered(d2.uid, 6667, 'real');
  const p1 = (await requestPayout(d1.token)).body, p2 = (await requestPayout(d2.token)).body;
  const c = await createExport();
  assert.equal(c.status, 200); assert.equal(c.body.count, 2); assert.equal(c.body.total, 67);
  const xml = (await fetchExport(c.body.id)).raw;
  assert.match(xml, /<InstdAmt Ccy="EUR">27\.00<\/InstdAmt>/); assert.match(xml, /<InstdAmt Ccy="EUR">40\.00<\/InstdAmt>/);
  assert.match(xml, /<NbOfTxs>2<\/NbOfTxs><CtrlSum>67\.00<\/CtrlSum>/);
  assert.equal(statusOf(p1.id), 'processing'); assert.equal(statusOf(p2.id), 'processing');
});

/* ================= Konsole und Schalter ================= */

test('12 Liste zeigt Grundlage und Gründe; „Fehlgeschlagen“ bei beantragt; danach bleibt Testverdienst nicht auszahlbar', async () => {
  const d = await newDriver();
  delivered(d.uid, 5000, 'test');
  const po = (await requestPayout(d.token)).body;
  const row = (await listPayouts()).find(p => p.id === po.id);
  assert.equal(row.basis, 'test'); assert.equal(row.basisLabel, 'Testzahlung'); assert.equal(row.blocked, true);
  assert.deepEqual(row.blockReasons.map((x: any) => x.code), ['test']);
  const r = await setStatus(po.id, 'failed', 'KEY', { reason: 'Testzahlung – keine Auszahlung' });
  assert.equal(r.status, 200); assert.equal(r.body.status, 'failed');
  guard(true);
  const e = await earnings(d.token);
  assert.equal(e.available, 0); assert.equal(e.notPayable, 45);
});

test('13 Schutz aus: Guthaben und Antrag wie heute, SEPA-Prüfung gilt trotzdem', async () => {
  const d = await newDriver();
  delivered(d.uid, 5000, 'test');
  const e = await earnings(d.token);
  assert.equal(e.available, 45); assert.equal(e.guarded, false); assert.equal(e.notPayable, 0);
  const po = await requestPayout(d.token);
  assert.equal(po.status, 200); assert.equal(po.body.amount, 45);
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'test_payout');
  assert.equal(statusOf(po.body.id), 'requested');
});

test('14 Schalter ist genau bei NODE_ENV=production aktiv', () => {
  const jwt = 'x'.repeat(40);
  assert.equal(configIn({ NODE_ENV: 'production', JWT_SECRET: jwt }).block, true);
  assert.equal(configIn({ NODE_ENV: 'development', JWT_SECRET: jwt }).block, false);
  assert.equal(configIn({ NODE_ENV: 'test', JWT_SECRET: jwt }).block, false);
  assert.equal(configIn({ JWT_SECRET: jwt }).block, false);
  assert.equal(configIn({ NODE_ENV: 'Production', JWT_SECRET: jwt }).block, false);
});

/* ================= Erstattungen (echte Zahlung, Schutz an) ================= */

/** Verdienst einmal mit und einmal ohne Schutz – nur die Auszahlbarkeit darf sich unterscheiden */
async function bothWays(token: string) {
  const prev = config.blockTestPayouts;
  config.blockTestPayouts = true; const on = await earnings(token);
  config.blockTestPayouts = false; const off = await earnings(token);
  config.blockTestPayouts = prev;
  return { on, off };
}

test('15 Teilerstattung „ungeklärt“: Nettoverdienst voll auszahlbar wie in Plan A', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real');
  assert.equal((await refund(a, { amount: 30, reason: 'Teilerstattung', liability: 'unclear' })).status, 200);
  const { on, off } = await bothWays(d.token);
  assert.equal(on.available, 90); assert.equal(off.available, 90);
  guard(true);
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 90);
  assert.equal((await createExport()).status, 200);
});

test('16 Teilerstattung „Fahrer“ in Prüfung: zurückgehaltener Anteil nicht auszahlbar, nach Erlass wieder auszahlbar', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real'); delivered(d.uid, 5000, 'real');
  assert.equal((await refund(a, { amount: 30, reason: 'Kratzer', liability: 'driver', liabilityNote: 'Fotos zeigen Kratzer' })).status, 200);
  let { on, off } = await bothWays(d.token);
  assert.equal(on.available, off.available, 'gleich wie Plan A');
  assert.ok(on.inReview > 0); assert.equal(on.available, 135 - on.inReview);
  assert.equal((await call('POST', `/staff/claims/${claimOf(a).id}/waive`, 'KEY', { note: 'Nicht vom Fahrer verursacht' })).body.status, 'waived');
  ({ on, off } = await bothWays(d.token));
  assert.equal(on.available, 135); assert.equal(off.available, 135);
});

test('17 Vollerstattung „Fahrer“: Nettoverdienst 0, auszahlbar 0 €', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real');
  await refund(a, { reason: 'Verlust', liability: 'driver', liabilityNote: 'Zustellung nicht nachgewiesen' });
  await confirm(claimOf(a).id, { evidence: 'Kein Zustellfoto', note: 'Zustellung nicht nachgewiesen' });
  const { on, off } = await bothWays(d.token);
  assert.equal(on.available, 0); assert.equal(off.available, 0);
  assert.equal(on.items.find((i: any) => i.orderId === a).earning, 0);
});

test('18 Vollerstattung Kulanz/BringMove/Kunde/ungeklärt: Grundlage bleibt echt, Verdienst voll auszahlbar, SEPA bestanden', async () => {
  guard(true);
  const d = await newDriver();
  const rides: string[] = [];
  for (const liability of ['goodwill', 'platform', 'customer', 'unclear']) {
    const o = delivered(d.uid, 5000, 'real'); rides.push(o);
    const body: any = { reason: 'Vollerstattung', liability };
    if (liability !== 'unclear') body.liabilityNote = 'Nach Prüfung des Falls';
    assert.equal((await refund(o, body)).status, 200);
    assert.equal(paymentBasis(o).basis, 'echt', liability);
  }
  const { on, off } = await bothWays(d.token);
  assert.equal(on.available, 180); assert.equal(off.available, 180);
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 180);
  assert.ok(P.payoutCheck(payout(po.id)).ok);
  assert.equal((await createExport()).status, 200);
});

test('19 Altfall-Rücknahme wird abgezogen', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real');
  const pay = one('SELECT id FROM payments WHERE order_id = ?', a)!.id;
  run(`INSERT INTO order_refunds (id, order_id, payment_id, amount_cents, liability, fee_reversal_cents, earning_reversal_cents, reason, created_at, updated_at)
       VALUES (?,?,?, 2000, 'legacy', 0, 2000, 'Altfall', ?, ?)`, id('rf'), a, pay, now(), now());
  const { on, off } = await bothWays(d.token);
  assert.equal(on.available, 70); assert.equal(off.available, 70);
});

test('20 Erstattete Testzahlung, jede Verantwortung: nie auszahlbar, SEPA blockiert', async () => {
  const d = await newDriver();
  for (const liability of ['unclear', 'platform', 'customer', 'goodwill', 'driver']) {
    const o = delivered(d.uid, 5000, 'test');
    const body: any = { reason: 'Erstattung Testzahlung', liability };
    if (liability !== 'unclear') body.liabilityNote = 'Nach Prüfung des Falls';
    assert.equal((await refund(o, body)).status, 200, liability);
    assert.equal(one('SELECT status FROM payments WHERE order_id = ?', o)!.status, 'refunded');
    assert.equal(paymentBasis(o).basis, 'test');
  }
  const { on } = await bothWays(d.token);
  assert.equal(on.available, 0);
  const po = (await requestPayout(d.token)).body; // Schutz aus: Antrag wie heute
  assert.ok(po.amount > 0);
  const r = await createExport();
  assert.equal(r.status, 409); assert.ok(codes(r.body.details.blocked[0]).every(c => c === 'test'));
});

test('21 Status refunded ohne captured_at (inkonsistent): nicht echt', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 5000, 'real');
  run(`UPDATE payments SET status = 'refunded', captured_at = NULL WHERE order_id = ?`, a);
  assert.notEqual(paymentBasis(a).basis, 'echt');
  assert.equal((await bothWays(d.token)).on.available, 0);
});

test('22 Erstattung nach beantragter Auszahlung mit Anpassung: angepasster Betrag besteht SEPA; bei 0 kein Export', async () => {
  guard(true);
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real'); delivered(d.uid, 10000, 'real');
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 180);
  assert.equal((await refund(a, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden', adjustPayout: true })).status, 200);
  assert.equal(payout(po.id).amount_cents, 9000);
  assert.ok(P.payoutCheck(payout(po.id)).ok, 'Bedingung 3 bleibt erfüllt');
  const c = await createExport();
  assert.equal(c.status, 200);
  assert.match((await fetchExport(c.body.id)).raw, /<InstdAmt Ccy="EUR">90\.00<\/InstdAmt>/);
  // Sinkt der Betrag auf 0, wird die Auszahlung nicht exportiert
  const d2 = await newDriver();
  const b = delivered(d2.uid, 5000, 'real');
  const p2 = (await requestPayout(d2.token)).body;
  await refund(b, { reason: 'Schaden', liability: 'driver', liabilityNote: 'Fotos belegen Schaden', adjustPayout: true });
  assert.equal(statusOf(p2.id), 'failed');
  const r = await createExport();
  assert.equal(r.status, 404); assert.equal(r.body.error, 'empty');
  assert.equal(one('SELECT COUNT(*) n FROM sepa_export_items WHERE payout_id = ?', p2.id)!.n, 0);
});

/* ================= Mehrere Zahlungsdatensätze ================= */

async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string;
}
const accLogin = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const kTok = await accLogin(0), fTok = await accLogin(1), f2Tok = await accLogin(2);
await call('POST', '/driver/online', fTok, { online: true });
await call('POST', '/driver/online', f2Tok, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
async function openOrder(title: string) {
  const o = (await call('POST', '/orders', kTok, { title, category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] })).body;
  assert.ok(o.id, JSON.stringify(o));
  return o.id as string;
}
async function offerAndAccept(oid: string, driverTok: string, price = 30) {
  assert.equal((await call('POST', `/orders/${oid}/offer`, driverTok, { price })).status, 200);
  const offer = (await call('GET', `/orders/${oid}/offers`, kTok)).body[0];
  return call('POST', `/orders/${oid}/offers/${offer.id}/accept`, kTok, { withdrawalConsent: true });
}
async function deliver(oid: string, driverTok: string) {
  await call('POST', `/orders/${oid}/arrive-pickup`, driverTok, { early: true });
  const code = one('SELECT pickup_code, delivery_code FROM orders WHERE id = ?', oid)!;
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, driverTok, { code: code.pickup_code, photoIds: [await upload(driverTok), await upload(driverTok)] })).status, 200);
  await call('POST', `/orders/${oid}/arrive-dropoff`, driverTok);
  await call('POST', `/orders/${oid}/reveal-code`, kTok);
  assert.equal((await call('POST', `/orders/${oid}/confirm-delivery`, driverTok, { code: code.delivery_code, photoIds: [await upload(driverTok), await upload(driverTok)] })).status, 200);
}

test('23 Fahrer storniert, neues Angebot angenommen, zugestellt: zwei Datensätze, älterer released, Grundlage nach dem neuen', async () => {
  const oid = await openOrder('Regal 23');
  assert.equal((await offerAndAccept(oid, fTok)).status, 200);
  assert.equal((await call('POST', `/orders/${oid}/driver-cancel`, fTok, { reason: 'Panne' })).status, 200);
  assert.equal((await offerAndAccept(oid, f2Tok)).status, 200);
  await deliver(oid, f2Tok);
  const ps = all('SELECT status FROM payments WHERE order_id = ? ORDER BY created_at, rowid', oid).map(p => p.status);
  assert.deepEqual(ps, ['released', 'captured']);
  assert.equal(paymentBasis(oid).basis, 'test', 'Testanbieter');
  markPaymentReal(oid); // nachgestellt: echte Zahlung (nur Testdaten)
  assert.equal(paymentBasis(oid).basis, 'echt');
});

test('24 Fehlgeschlagenes Vormerken: kein Datensatz, Auftrag bleibt offen; späterer Erfolg ergibt korrekte Grundlage', async () => {
  const oid = await openOrder('Stuhl 24');
  config.paymentProvider = 'stripe'; // nicht eingerichtet → Vormerken scheitert
  const r = await offerAndAccept(oid, fTok);
  assert.notEqual(r.status, 200);
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', oid)!.n, 0);
  assert.equal(one('SELECT status FROM orders WHERE id = ?', oid)!.status, 'open');
  config.paymentProvider = 'test';
  const offer = (await call('GET', `/orders/${oid}/offers`, kTok)).body[0];
  assert.equal((await call('POST', `/orders/${oid}/offers/${offer.id}/accept`, kTok, { withdrawalConsent: true })).status, 200);
  await deliver(oid, fTok);
  assert.equal(one('SELECT COUNT(*) n FROM payments WHERE order_id = ?', oid)!.n, 1);
  assert.equal(paymentBasis(oid).basis, 'test');
});

test('25 Fehlgeschlagenes Einziehen (letzter Datensatz authorized): offen, nicht auszahlbar', async () => {
  guard(true);
  const d = await newDriver();
  const o = delivered(d.uid, 5000, 'authorized');
  assert.equal(paymentBasis(o).basis, 'offen');
  assert.equal((await earnings(d.token)).available, 0);
});

test('26 älterer Test released + neuer echt → echt; umgekehrt → test', () => {
  const t = now();
  const a = delivered(testAccountId(1), 3000, 'none');
  addPayment(a, { status: 'released', test: 1, provider: 'test', at: t - 1000 }); addPayment(a, { status: 'captured', test: 0, provider: 'testbank', at: t });
  assert.equal(paymentBasis(a).basis, 'echt');
  const b = delivered(testAccountId(1), 3000, 'none');
  addPayment(b, { status: 'released', test: 0, provider: 'testbank', at: t - 1000 }); addPayment(b, { status: 'captured', test: 1, provider: 'test', at: t });
  assert.equal(paymentBasis(b).basis, 'test');
});

test('27 älterer Datensatz nicht released: unklar, nicht auszahlbar, SEPA blockiert, Grund in der Konsole; gleicher Zeitstempel → rowid', async () => {
  const d = await newDriver();
  const t = now();
  const a = delivered(d.uid, 5000, 'none');
  addPayment(a, { status: 'captured', test: 0, provider: 'testbank', at: t - 1000 }); addPayment(a, { status: 'captured', test: 0, provider: 'testbank', at: t });
  assert.deepEqual(paymentBasis(a), { basis: 'unklar', reason: 'unklar – mehrere Zahlungsdatensätze' });
  assert.equal((await bothWays(d.token)).on.available, 0);
  const po = (await requestPayout(d.token)).body;
  const r = await createExport();
  assert.equal(r.status, 409); assert.deepEqual(codes(r.body.details.blocked[0]), ['unklar']);
  const row = (await listPayouts()).find(p => p.id === po.id);
  assert.equal(row.blockReasons[0].label, 'unklar – mehrere Zahlungsdatensätze');
  // Gleicher Zeitstempel: die Einfügereihenfolge (rowid) entscheidet
  const b = delivered(d.uid, 3000, 'none');
  addPayment(b, { status: 'released', test: 0, provider: 'testbank', at: t }); addPayment(b, { status: 'captured', test: 0, provider: 'testbank', at: t });
  assert.equal(paymentBasis(b).basis, 'echt');
  const c = delivered(d.uid, 3000, 'none');
  addPayment(c, { status: 'captured', test: 0, provider: 'testbank', at: t }); addPayment(c, { status: 'released', test: 0, provider: 'testbank', at: t });
  assert.equal(paymentBasis(c).basis, 'unklar');
});

/* ================= Unverändertes Plan-A-Ergebnis ================= */

test('28 Für echte Fahrten sind Nettoverdienst, Zurückhaltung und Rückforderung mit und ohne Schutz identisch', async () => {
  const d = await newDriver();
  const a = delivered(d.uid, 10000, 'real'), b = delivered(d.uid, 8000, 'real'), c = delivered(d.uid, 6000, 'real'), e = delivered(d.uid, 4000, 'real');
  await refund(a, { amount: 30, reason: 'Teil', liability: 'unclear' });
  await refund(b, { amount: 20, reason: 'Kratzer', liability: 'driver', liabilityNote: 'Fotos belegen Kratzer' });
  await refund(c, { reason: 'Kulanz', liability: 'goodwill', liabilityNote: 'Kundenbindung' });
  const pay = one('SELECT id FROM payments WHERE order_id = ?', e)!.id;
  run(`INSERT INTO order_refunds (id, order_id, payment_id, amount_cents, liability, fee_reversal_cents, earning_reversal_cents, reason, created_at, updated_at) VALUES (?,?,?, 1000, 'legacy', 0, 1000, 'Altfall', ?, ?)`, id('rf'), e, pay, now(), now());
  const { on, off } = await bothWays(d.token);
  const pick = (x: any) => ({ available: x.available, held: x.held, inReview: x.inReview, totalEarned: x.totalEarned, claims: x.claims,
    items: x.items.map((i: any) => ({ orderId: i.orderId, earning: i.earning, inReview: i.inReview, held: i.held, refunds: i.refunds })) });
  assert.deepEqual(pick(on), pick(off));
});

/* ================= SEPA-Verrechnung und Vorzeichen ================= */

test('29 Echte Fahrt 60 €, zugestimmte Rückforderung 20 €: 40 € Betrag, 60 € Verdienst, 20 € Verrechnung, Datei 40,00 €', async () => {
  guard(true);
  const d = await newDriver();
  const { claimId } = await consentedClaim(d, 2000);
  const b = delivered(d.uid, 6667, 'real');
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 40);
  const it = items(po.id);
  assert.deepEqual(it.filter(i => i.kind === 'earning').map(i => [i.order_id, i.amount_cents]), [[b, 6000]]);
  assert.deepEqual(it.filter(i => i.kind === 'claim_offset').map(i => i.amount_cents), [2000]);
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claimId)!.status, 'settled_offset');
  const c = await createExport();
  assert.equal(c.status, 200);
  assert.match((await fetchExport(c.body.id)).raw, /<InstdAmt Ccy="EUR">40\.00<\/InstdAmt>/);
});

test('30 Wie 29, danach Erstattung „Fahrer“ mit Anpassung: Posten und Betrag sinken gleich, Export mit angepasstem Betrag', async () => {
  guard(true);
  const d = await newDriver();
  await consentedClaim(d, 2000);
  const b = delivered(d.uid, 6667, 'real');
  const po = (await requestPayout(d.token)).body;
  assert.equal((await refund(b, { amount: 10, reason: 'Kratzer', liability: 'driver', liabilityNote: 'Fotos belegen Kratzer', adjustPayout: true })).status, 200);
  const p = payout(po.id), it = items(po.id);
  const sumE = it.filter(i => i.kind === 'earning').reduce((s, i) => s + i.amount_cents, 0), sumO = it.filter(i => i.kind === 'claim_offset').reduce((s, i) => s + i.amount_cents, 0);
  assert.ok(p.amount_cents < 4000 && p.amount_cents > 0, String(p.amount_cents));
  assert.equal(4000 - p.amount_cents, 6000 - sumE, 'gleich gesunken');
  assert.equal(sumE, p.amount_cents + sumO);
  const c = await createExport();
  assert.equal(c.status, 200);
  assert.ok((await fetchExport(c.body.id)).raw.includes(`<InstdAmt Ccy="EUR">${(p.amount_cents / 100).toFixed(2)}</InstdAmt>`));
});

test('31 Negativer Verrechnungsposten (direkt geschrieben): blockiert („unklar“), keine Datei, kein Status', async () => {
  const d = await newDriver();
  delivered(d.uid, 3000, 'real');
  const po = (await requestPayout(d.token)).body;
  run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'claim_offset', -500, ?)`, po.id, now());
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409); assert.ok(codes(r.body.details.blocked[0]).includes('unklar'));
  assert.equal(exportCount(), before); assert.equal(statusOf(po.id), 'requested');
});

test('32 Direkt geschriebene Fehler: negativer Verdienstposten, Verrechnung 0 €, Betrag 0 € – jeweils blockiert', async () => {
  const ids: string[] = [];
  for (const variant of ['negEarning', 'zeroOffset', 'zeroAmount']) {
    const d = await newDriver();
    const o = delivered(d.uid, 3000, 'real');
    const po = (await requestPayout(d.token)).body; ids.push(po.id);
    if (variant === 'negEarning') run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, ?, 'earning', -100, ?)`, po.id, o, now());
    if (variant === 'zeroOffset') run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'claim_offset', 0, ?)`, po.id, now());
    if (variant === 'zeroAmount') run('UPDATE payouts SET amount_cents = 0 WHERE id = ?', po.id);
    assert.ok(codes(P.payoutCheck(payout(po.id))).includes('unklar'), variant);
  }
  const r = await createExport();
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.details.blocked.map((b: any) => b.payoutId).sort(), [...ids].sort());
  for (const pid of ids) assert.equal(statusOf(pid), 'requested');
});

test('33 Verdienstposten 0 € zu einer Testfahrt, sonst echt: nicht beanstandet', async () => {
  const d = await newDriver();
  delivered(d.uid, 3000, 'real');
  const fake = delivered(d.uid, 3000, 'test');
  guard(true);
  const po = (await requestPayout(d.token)).body;
  run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, ?, 'earning', 0, ?)`, po.id, fake, now());
  assert.deepEqual(P.payoutCheck(payout(po.id)), { ok: true, reasons: [] });
  assert.equal((await createExport()).status, 200);
});

/* ================= Parallele Anträge ================= */

test('34 Zwei gleichzeitige Anträge: genau einer gelingt, der andere 409 payout_running, nichts doppelt zugeordnet', async () => {
  guard(true);
  const d = await newDriver();
  const rides = [delivered(d.uid, 3000, 'real'), delivered(d.uid, 4000, 'real')];
  const rs = await Promise.all([requestPayout(d.token), requestPayout(d.token)]);
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 409]);
  assert.equal(rs.find(r => r.status === 409)!.body.error, 'payout_running');
  const pos = all('SELECT * FROM payouts WHERE user_id = ?', d.uid);
  assert.equal(pos.length, 1);
  assert.equal(items(pos[0].id).reduce((s, i) => s + i.amount_cents, 0), pos[0].amount_cents);
  for (const o of rides) {
    const net = one('SELECT driver_earning_cents e FROM orders WHERE id = ?', o)!.e;
    assert.ok(one(`SELECT COALESCE(SUM(amount_cents),0) s FROM payout_items WHERE order_id = ? AND kind = 'earning'`, o)!.s <= net);
  }
});

test('35 Zweite Datenbankverbindung (eigene Datei): während eine Schreib-Transaktion offen ist, kann keine zweite beginnen', () => {
  const { dir, file } = snapshot();
  const a = new DatabaseSync(file), b = new DatabaseSync(file);
  try {
    a.exec('BEGIN IMMEDIATE');
    a.prepare(`INSERT INTO payouts (id, user_id, amount_cents, status, iban_masked, holder, iban_enc, reference, created_at) VALUES (?, ?, 100, 'requested', 'x', 'x', 'x', 'x', ?)`).run(id('po'), testAccountId(1), now());
    assert.throws(() => b.exec('BEGIN IMMEDIATE'), /locked|busy/i);
    a.exec('ROLLBACK');
    b.exec('BEGIN IMMEDIATE'); b.exec('ROLLBACK');
  } finally { a.close(); b.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('36 Fehler mitten in der Zuordnung: vollständige Rücknahme – keine Auszahlung, kein Posten, keine verrechnete Rückforderung', async () => {
  guard(true);
  const d = await newDriver();
  const { claimId } = await consentedClaim(d, 2000);
  delivered(d.uid, 6667, 'real');
  const before = one('SELECT COUNT(*) n FROM payouts WHERE user_id = ?', d.uid)!.n;
  run(`CREATE TRIGGER t36_fault BEFORE INSERT ON payout_items WHEN NEW.kind = 'claim_offset' BEGIN SELECT RAISE(ABORT, 'Test: Fehler in der Zuordnung'); END`);
  try {
    const r = await requestPayout(d.token);
    assert.equal(r.status, 500);
  } finally { run('DROP TRIGGER t36_fault'); }
  assert.equal(one('SELECT COUNT(*) n FROM payouts WHERE user_id = ?', d.uid)!.n, before);
  assert.equal(one(`SELECT COUNT(*) n FROM payout_items i JOIN payouts p ON p.id = i.payout_id WHERE p.user_id = ? AND p.status = 'requested'`, d.uid)!.n, 0);
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claimId)!.status, 'confirmed');
  assert.equal((await requestPayout(d.token)).status, 200, 'danach normal möglich');
});

test('37 Export mit genauer Statusänderung; abweichende Zeilenzahl (künstlich) → Rücknahme', async () => {
  const d1 = await newDriver(), d2 = await newDriver();
  delivered(d1.uid, 3000, 'real'); delivered(d2.uid, 3000, 'real');
  const p1 = (await requestPayout(d1.token)).body;
  assert.equal((await setStatus(p1.id, 'paid')).status, 200);
  const p2 = (await requestPayout(d2.token)).body;
  P.sepaFaults.statusRows = nRows => nRows - 1;
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 500);
  assert.equal(exportCount(), before); assert.equal(statusOf(p2.id), 'requested');
  P.sepaFaults.statusRows = undefined;
  assert.equal((await createExport()).status, 200);
  assert.equal(statusOf(p2.id), 'processing'); assert.equal(statusOf(p1.id), 'paid', 'nur die geprüften Auszahlungen');
});

/* ================= Konsole und Protokoll ================= */

test('38 listPayouts: blocked nur bei beantragten Auszahlungen mit Sperrgrund', async () => {
  const dA = await newDriver(), dP = await newDriver(), dF = await newDriver(), dR = await newDriver(), dT = await newDriver();
  delivered(dA.uid, 3000, 'real'); const pA = (await requestPayout(dA.token)).body;
  assert.equal((await createExport()).status, 200);
  delivered(dP.uid, 3000, 'test'); const pP = (await requestPayout(dP.token)).body;
  assert.equal((await setStatus(pP.id, 'paid')).status, 409, 'R-17: blockiert'); run(`UPDATE payouts SET status = 'paid', paid_at = ? WHERE id = ?`, now(), pP.id); // Altbestand nachstellen
  delivered(dF.uid, 3000, 'test'); const pF = (await requestPayout(dF.token)).body; await setStatus(pF.id, 'failed', 'KEY', { reason: 'Testzahlung' });
  delivered(dR.uid, 3000, 'real'); const pR = (await requestPayout(dR.token)).body;
  delivered(dT.uid, 3000, 'test'); const pT = (await requestPayout(dT.token)).body;
  const list = await listPayouts();
  const b = (pid: string) => list.find(p => p.id === pid).blocked;
  assert.equal(statusOf(pA.id), 'processing'); assert.equal(b(pA.id), false);
  assert.equal(b(pP.id), false); assert.equal(b(pF.id), false); assert.equal(b(pR.id), false);
  assert.equal(b(pT.id), true);
});

test('39 „Fehlgeschlagen“ bei blockierter beantragter Auszahlung: Grund, Verrechnung wieder offen, genau ein Protokolleintrag, zweiter Versuch 409', async () => {
  const d = await newDriver();
  const { claimId } = await consentedClaim(d, 2000);
  delivered(d.uid, 6667, 'test');
  const po = (await requestPayout(d.token)).body;
  assert.equal(po.amount, 40);
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claimId)!.status, 'settled_offset');
  const r = await setStatus(po.id, 'failed', OWNER, { reason: 'Testzahlung – keine Auszahlung' });
  assert.equal(r.status, 200);
  const p = payout(po.id);
  assert.equal(p.status, 'failed'); assert.equal(p.fail_reason, 'Testzahlung – keine Auszahlung');
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claimId)!.status, 'confirmed', 'Verrechnung wieder offen');
  const logs = all(`SELECT * FROM audit_log WHERE action = 'Auszahlung als fehlgeschlagen markiert (blockiert)' AND target = ?`, po.id);
  assert.equal(logs.length, 1);
  assert.ok(logs[0].actor_id, 'Person');
  for (const s of ['40,00 €', 'beantragt → fehlgeschlagen', 'Grund: Testzahlung – keine Auszahlung', 'Sperrgründe: Testzahlung', d.uid]) assert.ok(logs[0].detail.includes(s), s);
  const again = await setStatus(po.id, 'failed', OWNER, { reason: 'nochmal' });
  assert.equal(again.status, 409); assert.equal(again.body.error, 'state');
});

test('40 Export erfolgreich und abgebrochen: je ein eigener Protokolleintrag; der Abbruch bleibt trotz Rücknahme erhalten', async () => {
  const d1 = await newDriver();
  delivered(d1.uid, 3000, 'real'); await requestPayout(d1.token);
  const okBefore = auditCount('SEPA-Export erstellt');
  const c = await createExport(OWNER);
  assert.equal(c.status, 200);
  assert.equal(auditCount('SEPA-Export erstellt'), okBefore + 1);
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'SEPA-Export erstellt' AND target = ? AND actor_id IS NOT NULL`, c.body.id));
  const d2 = await newDriver();
  delivered(d2.uid, 3000, 'test'); await requestPayout(d2.token);
  const abBefore = auditCount('SEPA-Export abgebrochen');
  assert.equal((await createExport(OWNER)).status, 409);
  assert.equal(auditCount('SEPA-Export abgebrochen'), abBefore + 1);
  assert.match(one(`SELECT detail FROM audit_log WHERE action = 'SEPA-Export abgebrochen' ORDER BY id DESC`)!.detail, /^test_payout/);
});

/* ================= Prüfpriorität ================= */

function ordersWith(rows: { status: string; test: number; provider?: string; captured?: boolean }[]) {
  const o = delivered(testAccountId(1), 3000, 'none'), t = now();
  rows.forEach((r, i) => addPayment(o, { status: r.status, test: r.test, provider: r.provider ?? (r.test ? 'test' : 'testbank'), at: t - (rows.length - i) * 1000, captured: r.captured }));
  return o;
}

test('41 älterer captured (echt), neuester captured mit test = 1 → unklar, nicht test', () => {
  assert.equal(paymentBasis(ordersWith([{ status: 'captured', test: 0 }, { status: 'captured', test: 1 }])).basis, 'unklar');
});

test('42 älterer authorized, neuester echt → unklar, nicht auszahlbar, SEPA blockiert', async () => {
  const d = await newDriver();
  const o = delivered(d.uid, 3000, 'none'), t = now();
  addPayment(o, { status: 'authorized', test: 0, provider: 'testbank', at: t - 1000, captured: false });
  addPayment(o, { status: 'captured', test: 0, provider: 'testbank', at: t });
  assert.equal(paymentBasis(o).basis, 'unklar');
  assert.equal((await bothWays(d.token)).on.available, 0);
  await requestPayout(d.token);
  const r = await createExport();
  assert.equal(r.status, 409); assert.deepEqual(codes(r.body.details.blocked[0]), ['unklar']);
});

test('43 älterer refunded, neuester authorized → unklar, nicht offen', () => {
  assert.equal(paymentBasis(ordersWith([{ status: 'refunded', test: 0 }, { status: 'authorized', test: 0, captured: false }])).basis, 'unklar');
});

test('44 drei Datensätze, nur der mittlere ist nicht released → unklar', () => {
  assert.equal(paymentBasis(ordersWith([{ status: 'released', test: 0 }, { status: 'captured', test: 0 }, { status: 'captured', test: 0 }])).basis, 'unklar');
});

test('45 alle älteren released: neuester echt, test oder offen ergibt genau dieses Ergebnis', () => {
  assert.equal(paymentBasis(ordersWith([{ status: 'released', test: 0 }, { status: 'released', test: 1 }, { status: 'captured', test: 0 }])).basis, 'echt');
  assert.equal(paymentBasis(ordersWith([{ status: 'released', test: 0 }, { status: 'captured', test: 1 }])).basis, 'test');
  assert.equal(paymentBasis(ordersWith([{ status: 'released', test: 0 }, { status: 'authorized', test: 0, captured: false }])).basis, 'offen');
});

test('46 unbekannter Status am neuesten Datensatz (direkt geschrieben) → unklar (Stufe 6)', () => {
  const o = delivered(testAccountId(1), 3000, 'none');
  D.db.exec('PRAGMA ignore_check_constraints = ON');
  try { addPayment(o, { status: 'unbekannt', test: 0, provider: 'testbank' }); } finally { D.db.exec('PRAGMA ignore_check_constraints = OFF'); }
  assert.deepEqual(paymentBasis(o), { basis: 'unklar', reason: 'unbekannter Zahlungsstatus' });
});

/* ================= SEPA-Datei und Transaktion ================= */

async function realRequested(count = 1) {
  const out: { d: { uid: string; token: string }; pid: string; order: string }[] = [];
  for (let i = 0; i < count; i++) {
    const d = await newDriver(); const order = delivered(d.uid, 3000 + i * 1000, 'real');
    out.push({ d, pid: (await requestPayout(d.token)).body.id, order });
  }
  return out;
}

test('47 Erfolgreicher Export: ausgelieferte Datei = gespeicherter Prüfwert, Status in Überweisung, Export festgeschrieben', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  assert.equal(c.status, 200);
  const f = await fetchExport(c.body.id);
  assert.equal(f.status, 200); assert.match(f.headers['content-type'], /xml/);
  const ex = one('SELECT * FROM sepa_exports WHERE id = ?', c.body.id)!;
  assert.equal(sha(f.raw), ex.xml_sha256); assert.equal(ex.msg_id, msgIdOf(f.raw));
  assert.equal(statusOf(a.pid), 'processing');
});

test('48 Scheiternder Commit (künstlich): keine Datei, kein Export-Datensatz, alle beantragt', async () => {
  const ps = await realRequested(2);
  P.sepaFaults.beforeCommit = () => { throw new Error('Test: Commit scheitert'); };
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 500); assert.ok(!r.raw.includes('<?xml'));
  assert.equal(exportCount(), before);
  for (const p of ps) assert.equal(statusOf(p.pid), 'requested');
  assert.equal(one('SELECT COUNT(*) n FROM sepa_export_items WHERE payout_id IN (?, ?)', ps[0].pid, ps[1].pid)!.n, 0);
});

test('49 Beschädigte IBAN (direkt geschrieben): Rücknahme, keine Datei, keine Statusänderung', async () => {
  const [a, b] = await realRequested(2);
  run(`UPDATE payouts SET iban_enc = 'AAAA.BBBB.CCCC' WHERE id = ?`, a.pid);
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'test_payout');
  assert.deepEqual(codes(r.body.details.blocked[0]), ['iban_unreadable']);
  assert.equal(exportCount(), before);
  assert.equal(statusOf(a.pid), 'requested'); assert.equal(statusOf(b.pid), 'requested');
  assert.equal(payout(a.pid).iban_enc, 'AAAA.BBBB.CCCC');
});

test('50 „Absturz“ nach dem Commit: Antwort verworfen, späterer Abruf liefert dieselbe Datei, Status unverändert, Abruf protokolliert', async () => {
  const [a] = await realRequested();
  const c = await createExport(); // Antwort wird nicht weiter verwendet
  const eid = one('SELECT export_id FROM sepa_export_items WHERE payout_id = ?', a.pid)!.export_id;
  assert.equal(eid, c.body.id);
  const f = await fetchExport(eid);
  assert.equal(sha(f.raw), one('SELECT xml_sha256 FROM sepa_exports WHERE id = ?', eid)!.xml_sha256);
  assert.equal(statusOf(a.pid), 'processing');
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'SEPA-Datei abgerufen' AND target = ?`, eid));
});

test('51 Mehrfacher Abruf: identische Bytes und MsgId, Zähler steigt', async () => {
  await realRequested();
  const c = await createExport();
  const f1 = await fetchExport(c.body.id), f2 = await fetchExport(c.body.id);
  assert.equal(f1.raw, f2.raw); assert.equal(msgIdOf(f1.raw), msgIdOf(f2.raw));
  assert.equal(f1.headers['x-sepa-fetch-count'], '1'); assert.equal(f2.headers['x-sepa-fetch-count'], '2');
  const row = (await listExports()).exports.find((e: any) => e.id === c.body.id);
  assert.equal(row.fetchCount, 2);
});

test('52 Nachträgliche Änderungen: gespeicherte Datei bleibt unverändert abrufbar, Abweichung sichtbar, nichts ändert sich', async () => {
  const [a, b, x] = await realRequested(3);
  const c = await createExport(); const eid = c.body.id;
  const original = (await fetchExport(eid)).raw;
  const exRow = () => one('SELECT xml_enc, xml_sha256 FROM sepa_exports WHERE id = ?', eid)!;
  const stored = exRow();
  const devs = async () => (await listExports()).exports.find((e: any) => e.id === eid).deviations as any[];
  assert.deepEqual(await devs(), []);
  // Betrag
  run('UPDATE payouts SET amount_cents = 2500 WHERE id = ?', a.pid);
  let dv = await devs();
  assert.deepEqual(dv, [{ payoutId: a.pid, field: 'Betrag', atExport: '27,00 €', current: '25,00 €' }]);
  const f = await fetchExport(eid);
  assert.equal(f.raw, original, 'dieselben Bytes'); assert.equal(f.headers['x-sepa-deviations'], '1');
  assert.match(one(`SELECT detail FROM audit_log WHERE action = 'SEPA-Datei abgerufen' AND target = ? ORDER BY id DESC`, eid)!.detail, /Abweichung: Betrag/);
  run('UPDATE payouts SET amount_cents = 2700 WHERE id = ?', a.pid);
  // Status auf „beantragt“ (zusätzlich Exportkonflikt)
  run(`UPDATE payouts SET status = 'requested' WHERE id = ?`, a.pid);
  dv = await devs();
  assert.deepEqual(dv.map(d => d.field), ['Status']);
  assert.equal((await listPayouts()).find(p => p.id === a.pid).exportConflict, c.body.msgId);
  run(`UPDATE payouts SET status = 'processing' WHERE id = ?`, a.pid);
  // Verwendungszweck, Fahrer, Kontoinhaber, IBAN-Wert
  const pa = payout(a.pid);
  run('UPDATE payouts SET reference = ?, user_id = ?, holder = ?, iban_enc = ? WHERE id = ?', pa.reference + 'X', b.d.uid, 'Jemand Anders', P.encrypt('DE02500105170137075030'), a.pid);
  dv = await devs();
  assert.deepEqual(dv.map(d => d.field).sort(), ['Empfänger/IBAN', 'Fahrer', 'Verwendungszweck'].sort());
  assert.equal(dv.find(d => d.field === 'Fahrer').current, 'geändert'); assert.equal(dv.find(d => d.field === 'Empfänger/IBAN').current, 'geändert');
  const listRaw = (await call('GET', '/admin/sepa-exports', 'KEY')).raw;
  assert.ok(!listRaw.includes('DE02500105170137075030') && !listRaw.includes(IBAN), 'keine IBAN in der Antwort');
  await fetchExport(eid);
  const detail = one(`SELECT detail FROM audit_log WHERE action = 'SEPA-Datei abgerufen' AND target = ? ORDER BY id DESC`, eid)!.detail;
  assert.ok(!detail.includes('DE02500105170137075030') && !detail.includes(IBAN));
  run('UPDATE payouts SET reference = ?, user_id = ?, holder = ?, iban_enc = ? WHERE id = ?', pa.reference, pa.user_id, pa.holder, pa.iban_enc, a.pid);
  assert.deepEqual(await devs(), []);
  // Auszahlung gelöscht (nachgestellt)
  const saved = payout(b.pid), savedItems = items(b.pid);
  D.db.exec('PRAGMA foreign_keys = OFF');
  run('DELETE FROM payout_items WHERE payout_id = ?', b.pid); run('DELETE FROM payouts WHERE id = ?', b.pid);
  dv = await devs();
  assert.deepEqual(dv, [{ payoutId: b.pid, field: 'Auszahlung', atExport: 'vorhanden', current: 'fehlt' }]);
  run(`INSERT INTO payouts (${Object.keys(saved).join(',')}) VALUES (${Object.keys(saved).map(() => '?').join(',')})`, ...Object.values(saved));
  for (const it of savedItems) run(`INSERT INTO payout_items (${Object.keys(it).join(',')}) VALUES (${Object.keys(it).map(() => '?').join(',')})`, ...Object.values(it));
  D.db.exec('PRAGMA foreign_keys = ON');
  assert.deepEqual(await devs(), []);
  // Exportposten direkt geändert: Summe bzw. Anzahl weicht von der Datei ab
  run('UPDATE sepa_export_items SET amount_cents = amount_cents + 100 WHERE payout_id = ?', x.pid);
  dv = await devs();
  assert.ok(dv.some(d => d.field === 'Summe')); assert.ok(dv.some(d => d.field === 'Betrag' && d.payoutId === x.pid));
  run('UPDATE sepa_export_items SET amount_cents = amount_cents - 100 WHERE payout_id = ?', x.pid);
  const xi = one('SELECT * FROM sepa_export_items WHERE payout_id = ?', x.pid)!;
  run('DELETE FROM sepa_export_items WHERE id = ?', xi.id);
  dv = await devs();
  assert.ok(dv.some(d => d.field === 'Anzahl')); assert.ok(dv.some(d => d.field === 'Summe'));
  run(`INSERT INTO sepa_export_items (${Object.keys(xi).join(',')}) VALUES (${Object.keys(xi).map(() => '?').join(',')})`, ...Object.values(xi));
  // Gegenprobe: ausgezahlt / fehlgeschlagen sind keine Abweichung
  await setStatus(a.pid, 'paid'); await setStatus(b.pid, 'failed', 'KEY', { reason: 'Bank lehnt ab' });
  assert.deepEqual(await devs(), []);
  // Datei, Prüfwert und Bestandsdaten unverändert
  assert.deepEqual(exRow(), stored);
  assert.equal((await fetchExport(eid)).raw, original);
});

test('53 Beim Export entsteht keine Datei auf dem Server', async () => {
  await realRequested();
  const snap = () => [UPLOAD_DIR, join(BACKEND, 'data'), BACKEND].map(d => existsSync(d) ? readdirSync(d).sort().join('|') : '-');
  const before = snap();
  const c = await createExport();
  await fetchExport(c.body.id);
  assert.deepEqual(snap(), before);
});

test('54 Bestehender Pfad payouts.sepa.xml = erstellen + abrufen; ohne beantragte Auszahlungen 404 empty', async () => {
  const [a] = await realRequested();
  const r = await call('GET', '/admin/payouts.sepa.xml', 'KEY');
  assert.equal(r.status, 200); assert.match(r.headers['content-type'], /xml/);
  const eid = one('SELECT export_id FROM sepa_export_items WHERE payout_id = ?', a.pid)!.export_id;
  assert.equal((await fetchExport(eid)).raw, r.raw);
  assert.equal(statusOf(a.pid), 'processing');
  const e = await call('GET', '/admin/payouts.sepa.xml', 'KEY');
  assert.equal(e.status, 404); assert.equal(e.body.error, 'empty');
});

test('55 Zwei Exporte nacheinander: getrennte Auszahlungen, keine doppelt', async () => {
  const [a] = await realRequested();
  const c1 = await createExport();
  const [b] = await realRequested();
  const c2 = await createExport();
  assert.notEqual(c1.body.msgId, c2.body.msgId);
  assert.deepEqual(all('SELECT payout_id FROM sepa_export_items WHERE export_id = ?', c1.body.id).map(r => r.payout_id), [a.pid]);
  assert.deepEqual(all('SELECT payout_id FROM sepa_export_items WHERE export_id = ?', c2.body.id).map(r => r.payout_id), [b.pid]);
  assert.equal(one('SELECT COUNT(*) n FROM (SELECT payout_id FROM sepa_export_items GROUP BY payout_id HAVING COUNT(*) > 1)')!.n, 0);
});

/* ================= Serverseitige Statusregeln (Admin-Schlüssel und Konsolen-Anmeldung) ================= */

for (const [who, tok] of [['Admin-Schlüssel', 'KEY'], ['Inhaber', 'OWNER']] as const) {
  const T = () => (tok === 'OWNER' ? OWNER : 'KEY');

  test(`56 beantragt, nicht blockiert → fehlgeschlagen: 409 not_blocked, nichts ändert sich (${who})`, async () => {
    const d = await newDriver();
    await consentedClaim(d, 2000);
    delivered(d.uid, 6667, 'real');
    const po = (await requestPayout(d.token)).body;
    const claim = one(`SELECT claim_id FROM payout_items WHERE payout_id = ? AND kind = 'claim_offset'`, po.id)!.claim_id;
    const notes = one('SELECT COUNT(*) n FROM notifications WHERE user_id = ?', d.uid)!.n;
    const r = await setStatus(po.id, 'failed', T(), { reason: 'Test' });
    assert.equal(r.status, 409); assert.equal(r.body.error, 'not_blocked');
    assert.equal(statusOf(po.id), 'requested');
    assert.equal(one('SELECT COUNT(*) n FROM notifications WHERE user_id = ?', d.uid)!.n, notes);
    assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claim)!.status, 'settled_offset');
    assert.equal((await setStatus(po.id, 'failed', SUPPORT, { reason: 'Test' })).status, 403, 'Support-Rolle weiter 403');
  });

  test(`57 beantragt, blockiert → fehlgeschlagen: 200, Grund, Protokoll mit Sperrgründen (${who})`, async () => {
    const d = await newDriver();
    delivered(d.uid, 3000, 'test');
    const po = (await requestPayout(d.token)).body;
    const r = await setStatus(po.id, 'failed', T(), { reason: 'Testzahlung – keine Auszahlung' });
    assert.equal(r.status, 200); assert.equal(payout(po.id).fail_reason, 'Testzahlung – keine Auszahlung');
    assert.match(one(`SELECT detail FROM audit_log WHERE action = 'Auszahlung als fehlgeschlagen markiert (blockiert)' AND target = ?`, po.id)!.detail, /Sperrgründe: Testzahlung/);
  });

  test(`58 beantragt → in Überweisung direkt: 409 export_only (${who})`, async () => {
    const [a] = await realRequested();
    const r = await setStatus(a.pid, 'processing', T());
    assert.equal(r.status, 409); assert.equal(r.body.error, 'export_only');
    assert.equal(statusOf(a.pid), 'requested');
  });

  test(`59 in Überweisung → fehlgeschlagen (Bankrückläufer), echte und Testgrundlage: 200, Verrechnung offen, Fahrer benachrichtigt (${who})`, async () => {
    const d = await newDriver();
    const { claimId } = await consentedClaim(d, 2000);
    const b = delivered(d.uid, 6667, 'real');
    const po = (await requestPayout(d.token)).body;
    assert.equal((await createExport()).status, 200);
    const r = await setStatus(po.id, 'failed', T(), { reason: 'Bank lehnt ab' });
    assert.equal(r.status, 200);
    assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claimId)!.status, 'confirmed');
    assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'payout_failed'`, d.uid));
    // Testgrundlage (Zahlung nach dem Export nachträglich als Test gekennzeichnet): Bankrückläufer weiter wie bisher
    const d2 = await newDriver();
    const o2 = delivered(d2.uid, 3000, 'real');
    const p2 = (await requestPayout(d2.token)).body;
    assert.equal((await createExport()).status, 200);
    run('UPDATE payments SET test = 1, provider = ? WHERE order_id = ?', 'test', o2);
    assert.equal((await setStatus(p2.id, 'failed', T(), { reason: 'Bank lehnt ab' })).status, 200);
    void b;
  });

  test(`60 in Überweisung → ausgezahlt: 200 wie bisher (${who})`, async () => {
    const [a] = await realRequested();
    await createExport();
    assert.equal((await setStatus(a.pid, 'paid', T())).status, 200);
    assert.equal(statusOf(a.pid), 'paid');
  });

  test(`61 beantragt → ausgezahlt: 409 blocked für blockierte (auch Entwicklung, R-17), 200 für echte (${who})`, async () => {
    guard(true);
    const dT = await newDriver(); delivered(dT.uid, 3000, 'test');
    guard(false); const pT = (await requestPayout(dT.token)).body; guard(true);
    const r = await setStatus(pT.id, 'paid', T());
    assert.equal(r.status, 409); assert.equal(r.body.error, 'blocked'); assert.equal(statusOf(pT.id), 'requested');
    const [a] = await realRequested();
    assert.equal((await setStatus(a.pid, 'paid', T())).status, 200);
    guard(false);
    const r2 = await setStatus(pT.id, 'paid', T());
    assert.equal(r2.status, 409, 'R-17: auch in der Entwicklung blockiert'); assert.equal(r2.body.error, 'blocked'); assert.equal(statusOf(pT.id), 'requested');
  });

  test(`62 abgeschlossene Auszahlung → jeder Status 409 state; unbekannter Status 400 (${who})`, async () => {
    const [a] = await realRequested();
    await setStatus(a.pid, 'paid', T());
    for (const s of ['processing', 'paid', 'failed']) assert.equal((await setStatus(a.pid, s, T(), { reason: 'x' })).body.error, 'state', s);
    const u = await setStatus(a.pid, 'irgendwas', T());
    assert.equal(u.status, 400); assert.equal(u.body.error, 'status');
  });

  test(`63 Zustand ändert sich zwischen Anzeige und Aktion: 409 state, nichts ändert sich (${who})`, async () => {
    const d = await newDriver();
    delivered(d.uid, 3000, 'real');
    const po = (await requestPayout(d.token)).body;
    await createExport();
    const r = await setStatus(po.id, 'failed', T(), { reason: 'veraltete Anzeige', expected: 'requested' });
    assert.equal(r.status, 409); assert.equal(r.body.error, 'state');
    assert.equal(statusOf(po.id), 'processing');
  });
}

/* ================= Schlüssel und gestörte Exporte ================= */

test('64 Keine Klartext-IBAN aus dem Export in der Datenbank; xml_enc ist verschlüsselt', async () => {
  await realRequested();
  const c = await createExport();
  const tables = all(`SELECT name FROM sqlite_master WHERE type = 'table'`).map(t => t.name as string);
  for (const t of tables) assert.ok(!JSON.stringify(all(`SELECT * FROM "${t}"`)).includes(IBAN), `Tabelle ${t}`);
  const ex = one('SELECT xml_enc FROM sepa_exports WHERE id = ?', c.body.id)!;
  assert.ok(!ex.xml_enc.includes('<?xml') && !ex.xml_enc.includes('Document'));
});

test('65 Wechsel S1 → S2 mit früherem Schlüssel: Startprüfung bestanden, gleiche Bytes, neuer Export mit S2', async () => {
  const [a] = await realRequested();
  const c1 = await createExport();
  assert.equal(c1.body.keyId, idOf(rawS1));
  const xml1 = (await fetchExport(c1.body.id)).raw;
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1];
  assert.deepEqual(P.checkOpenSepaExports(), []);
  assert.equal((await fetchExport(c1.body.id)).raw, xml1);
  await realRequested();
  const c2 = await createExport();
  assert.equal(c2.status, 200); assert.equal(c2.body.keyId, idOf(rawS2));
  assert.ok((await fetchExport(c2.body.id)).raw.includes(`<IBAN>${IBAN}</IBAN>`), 'IBAN wie bisher mit dem IBAN-Schlüssel gelesen');
  void a;
});

test('66 Wechsel ohne früheren Schlüssel bei offenem Export: Startprüfung scheitert mit Export, Nachrichtenkennung, Schlüsselkennung; kein Teilzustand', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [];
  const before = JSON.stringify([all('SELECT * FROM sepa_exports'), all('SELECT id, status FROM payouts')]);
  const f = P.checkOpenSepaExports();
  assert.deepEqual(f.map(x => [x.id, x.msgId, x.keyId]), [[c.body.id, c.body.msgId, idOf(rawS1)]]);
  assert.equal(JSON.stringify([all('SELECT * FROM sepa_exports'), all('SELECT id, status FROM payouts')]), before);
  assert.equal(statusOf(a.pid), 'processing');
});

test('67 Abgeschlossener Export: Startprüfung besteht ohne alten Schlüssel', async () => {
  const [a] = await realRequested();
  await createExport();
  await setStatus(a.pid, 'paid');
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [];
  assert.deepEqual(P.checkOpenSepaExports(), []);
});

test('68 Live-Betrieb ohne SEPA_EXPORT_KEY: 409 key_config, nichts ändert sich (auch mit PAYOUT_ENCRYPTION_KEY); Entwicklung erlaubt', async () => {
  const [a] = await realRequested();
  config.dev = false; config.sepaExportKey = '';
  process.env.PAYOUT_ENCRYPTION_KEY = 'gesetzt-aber-kein-rueckgriff';
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'key_config');
  assert.equal(exportCount(), before); assert.equal(statusOf(a.pid), 'requested');
  config.dev = true; delete process.env.PAYOUT_ENCRYPTION_KEY;
  const ok = await createExport();
  assert.equal(ok.status, 200);
  assert.equal(K.sepaKeyStatus().dev, true);
});

test('69 Schlüsselkennung: gleich für denselben Schlüssel, verschieden für verschiedene; Wert nicht ablesbar', () => {
  assert.equal(idOf(rawS1), idOf(Buffer.from(rawS1)));
  assert.notEqual(idOf(rawS1), idOf(rawS2));
  assert.match(idOf(rawS1), /^[0-9a-f]{16}$/);
  for (const form of KEY_FORMS) assert.ok(!form.includes(idOf(rawS1)) && !idOf(rawS1).includes(form.slice(0, 16)));
  assert.notEqual(K.sepaEncKey(rawS1).toString('hex').slice(0, 16), idOf(rawS1), 'andere Ableitung als der Verschlüsselungsschlüssel');
});

test('70 Gestörter Export: Abruf 409 export_unavailable, Protokoll, Liste „gestört“, Auszahlungen bleiben, neuer Export erfasst sie nicht', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  run(`UPDATE sepa_exports SET xml_sha256 = ? WHERE id = ?`, '0'.repeat(64), c.body.id);
  const r = await fetchExport(c.body.id);
  assert.equal(r.status, 409); assert.equal(r.body.error, 'export_unavailable'); assert.ok(!r.raw.includes('<?xml'));
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'SEPA-Datei nicht verfügbar (gestört)' AND target = ?`, c.body.id));
  const row = (await listExports()).exports.find((e: any) => e.id === c.body.id);
  assert.equal(row.state, 'gestört'); assert.equal(row.readable, false);
  assert.equal(statusOf(a.pid), 'processing');
  const again = await createExport();
  assert.equal(again.status, 404, 'neuer Export erfasst „in Überweisung“ nicht');
  // auch eine veränderte Datei wird verweigert
  run(`UPDATE sepa_exports SET xml_enc = ? WHERE id = ?`, P.encrypt('<x/>'), c.body.id);
  assert.equal((await fetchExport(c.body.id)).body.error, 'export_unavailable');
});

test('71 Gestörter Export, nie abgerufen: „fehlgeschlagen“ möglich, Verdienst wieder verfügbar, neuer Export mit neuer MsgId', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  run(`UPDATE sepa_exports SET xml_sha256 = ? WHERE id = ?`, '0'.repeat(64), c.body.id);
  assert.equal((await listExports()).exports.find((e: any) => e.id === c.body.id).fetchCount, 0);
  assert.equal((await setStatus(a.pid, 'failed', 'KEY', { reason: 'SEPA-Datei nicht verfügbar – nicht eingereicht' })).status, 200);
  assert.equal((await earnings(a.d.token)).available, 27);
  const p2 = (await requestPayout(a.d.token)).body;
  const c2 = await createExport();
  assert.equal(c2.status, 200); assert.notEqual(c2.body.msgId, c.body.msgId);
  assert.deepEqual(all('SELECT payout_id FROM sepa_export_items WHERE export_id = ?', c2.body.id).map(r => r.payout_id), [p2.id]);
});

test('72 Gestörter Export, abgerufen und ausgeführt: „ausgezahlt“ möglich, keine neue Datei für diese Auszahlungen', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  await fetchExport(c.body.id);
  run(`UPDATE sepa_exports SET xml_sha256 = ? WHERE id = ?`, '0'.repeat(64), c.body.id);
  assert.equal((await setStatus(a.pid, 'paid')).status, 200);
  assert.equal((await createExport()).status, 404);
  assert.equal(one('SELECT COUNT(*) n FROM sepa_export_items WHERE payout_id = ?', a.pid)!.n, 1);
});

test('73/81/88 Startprüfung als Teilprozess: lesbar → läuft; unlesbar → Fehlercode und Meldung; Bestandsdaten ohne Einfluss; ungültiger früherer Eintrag', async () => {
  const [a] = await realRequested();
  const c = await createExport();
  const s1 = snapshot();
  try {
    const ok = await startServer(s1.file, { key: S1 });
    assert.equal(ok.result, 'started', ok.out);
    assert.match(ok.out, new RegExp(`SEPA-Exportschlüssel: Kennung ${idOf(rawS1)}`));
    const bad = await startServer(s1.file, { key: S2 });
    assert.equal(bad.result, 1, bad.out);
    for (const s of [c.body.msgId, c.body.id, idOf(rawS1), 'SEPA_EXPORT_KEY_PREVIOUS']) assert.ok(bad.out.includes(s), s);
    // 87: mit früherem Schlüssel startet er wieder
    assert.equal((await startServer(s1.file, { key: S2, previous: S1 })).result, 'started');
  } finally { rmSync(s1.dir, { recursive: true, force: true }); }
  // 81: kein offener Export, aber unlesbare IBAN und unlesbares Zwei-Faktor-Geheimnis → normaler Start
  await setStatus(a.pid, 'paid');
  const s2 = snapshot();
  try {
    const db2 = new DatabaseSync(s2.file);
    db2.prepare(`UPDATE payout_accounts SET iban_enc = 'AAAA.BBBB.CCCC' WHERE user_id = ?`).run(a.d.uid);
    db2.prepare(`UPDATE users SET totp_secret = 'AAAA.BBBB.CCCC', totp_enabled_at = 1 WHERE email = 'support@pg.de'`).run();
    db2.close();
    const r = await startServer(s2.file, { key: S2 });
    assert.equal(r.result, 'started', r.out);
    // 88: ungültiger Eintrag in SEPA_EXPORT_KEY_PREVIOUS – nur mit Position und Grund gemeldet, Start normal
    const r2 = await startServer(s2.file, { key: S2, previous: `${S1},passwort123` });
    assert.equal(r2.result, 'started', r2.out);
    assert.match(r2.out, /SEPA_EXPORT_KEY_PREVIOUS, Eintrag 2: falsches Format/);
    assert.ok(!r2.out.includes('passwort123'));
  } finally { rmSync(s2.dir, { recursive: true, force: true }); }
});

/* ================= Bestandsdaten und Trennung der Schlüssel ================= */

async function keyRotationRun(label: string) {
  const d = await newDriver();
  delivered(d.uid, 3000, 'real');
  const po = (await requestPayout(d.token)).body;
  const accBefore = one('SELECT iban_enc FROM payout_accounts WHERE user_id = ?', d.uid)!.iban_enc, poBefore = payout(po.id).iban_enc;
  config.sepaExportKey = S1;
  const c = await createExport();
  assert.equal(c.status, 200, label);
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1];
  assert.deepEqual(P.checkOpenSepaExports(), []);
  const xml = (await fetchExport(c.body.id)).raw;
  assert.ok(xml.includes(`<IBAN>${IBAN}</IBAN>`), label);
  assert.equal(one('SELECT iban_enc FROM payout_accounts WHERE user_id = ?', d.uid)!.iban_enc, accBefore);
  assert.equal(payout(po.id).iban_enc, poBefore);
  assert.equal(P.decrypt(accBefore), IBAN);
}

test('74 IBAN mit abgeleitetem Schlüssel (aus JWT_SECRET) bleibt lesbar, Werte Byte für Byte unverändert', async () => {
  assert.equal(config.payoutKey, 'payout:' + config.jwtSecret);
  await keyRotationRun('abgeleitet');
});

test('75 IBAN mit ausdrücklichem PAYOUT_ENCRYPTION_KEY bleibt lesbar', async () => {
  config.payoutKey = 'ausdruecklicher-iban-schluessel-nur-test-' + randomBytes(8).toString('hex');
  await keyRotationRun('ausdrücklich');
});

test('76 Zwei-Faktor-Anmeldung bleibt nutzbar vor/nach Setzen und Wechsel des SEPA-Schlüssels, Export und Startprüfung', async () => {
  createStaff({ email: 'zweifaktor@pg.de', password: TEST_PASSWORD, firstName: 'Zwei', lastName: 'Faktor', role: 'owner' });
  const t0 = (await staffLogin('zweifaktor@pg.de')).body.token;
  const setup = (await call('POST', '/staff/me/2fa/setup', t0, { password: TEST_PASSWORD })).body;
  assert.equal((await call('POST', '/staff/me/2fa/enable', t0, { code: codeFor(setup.secret, stepAt()) })).status, 200);
  const secret = () => one(`SELECT totp_secret FROM users WHERE email = 'zweifaktor@pg.de'`)!.totp_secret;
  const stored = secret();
  const loginWithCode = async (step: string) => {
    run(`UPDATE users SET totp_last_step = ? WHERE email = 'zweifaktor@pg.de'`, stepAt() - 2);
    const r = await staffLogin('zweifaktor@pg.de', codeFor(setup.secret, stepAt()));
    assert.equal(r.status, 200, step); assert.equal(secret(), stored, step);
    return r.body.token as string;
  };
  config.sepaExportKey = ''; await loginWithCode('vor dem Setzen');
  config.sepaExportKey = S1; await loginWithCode('nach dem Setzen');
  await realRequested();
  const c = await createExport(); assert.equal(c.status, 200); await loginWithCode('nach dem Export');
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1]; await loginWithCode('nach dem Wechsel');
  assert.deepEqual(P.checkOpenSepaExports(), []);
  const tok = await loginWithCode('nach der Startprüfung');
  run(`UPDATE users SET totp_last_step = ? WHERE email = 'zweifaktor@pg.de'`, stepAt() - 2);
  assert.equal((await call('POST', '/staff/me/2fa/disable', tok, { password: TEST_PASSWORD, code: codeFor(setup.secret, stepAt()) })).status, 200, 'Ausschalten mit Code');
});

test('77 Keine Datenänderung an Bestandsdaten bei Export, Abruf, Startprüfung, Schlüsselwechsel und Abbruch', async () => {
  const [a] = await realRequested();
  let sum = stockSum();
  const same = (step: string) => { assert.equal(stockSum(), sum, step); };
  const c = await createExport(); same('Export erstellt');
  await fetchExport(c.body.id); same('Export abgerufen');
  P.checkOpenSepaExports(); same('Startprüfung');
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1]; P.checkOpenSepaExports(); same('Wechsel');
  const d = await newDriver(); delivered(d.uid, 3000, 'test'); await requestPayout(d.token);
  sum = stockSum();
  assert.equal((await createExport()).status, 409); same('abgebrochener Export');
  void a;
});

test('78 Trennung in beide Richtungen; SEPA_EXPORT_KEY = PAYOUT_ENCRYPTION_KEY ist ungültig; andere Ableitung', async () => {
  const blob = P.encrypt(IBAN);
  assert.throws(() => K.openSepaExport(blob, idOf(rawS1)), 'IBAN-Wert nicht mit dem SEPA-Schlüssel lesbar');
  await realRequested();
  const c = await createExport();
  const xmlEnc = one('SELECT xml_enc FROM sepa_exports WHERE id = ?', c.body.id)!.xml_enc;
  assert.throws(() => P.decrypt(xmlEnc), 'xml_enc nicht mit dem IBAN-Schlüssel lesbar');
  process.env.PAYOUT_ENCRYPTION_KEY = S3; config.sepaExportKey = S3;
  await realRequested();
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'key_config'); assert.match(r.body.message, /gleich einem anderen Geheimnis/);
  delete process.env.PAYOUT_ENCRYPTION_KEY;
  // gleiche Bytes: SEPA-Ableitung ≠ IBAN-Schlüsselableitung (sha256 des Werts)
  assert.notDeepEqual(K.sepaEncKey(rawS3), createHash('sha256').update(S3).digest());
  assert.notDeepEqual(K.sepaEncKey(rawS3), createHash('sha256').update(rawS3).digest());
});

test('79 Bestehende Schlüsselableitung unverändert (Regression)', () => {
  assert.equal(configIn({ JWT_SECRET: 'regressions-jwt-nur-fuer-tests', NODE_ENV: 'development' }).payoutKey, 'payout:regressions-jwt-nur-fuer-tests');
  assert.equal(configIn({ JWT_SECRET: 'regressions-jwt-nur-fuer-tests', NODE_ENV: 'development', PAYOUT_ENCRYPTION_KEY: 'eigener-wert' }).payoutKey, 'eigener-wert');
  // Fester, vor der Änderung erzeugter Wert (Schlüssel 'payout:regressions-jwt-nur-fuer-tests', Inhalt: Test-IBAN)
  config.payoutKey = 'payout:regressions-jwt-nur-fuer-tests';
  assert.equal(P.decrypt('Q-Q5em6vEuN0EAi-.ohPEPqWjgVDLWxRuLaPdzA.rzXJtllEFOpWyP1I0BrnzM1ap0uKSA'), IBAN);
  assert.equal(P.decrypt(P.encrypt('Hallo')), 'Hallo');
});

test('80 IBAN mit dem aktuellen IBAN-Schlüssel nicht lesbar: iban_unreadable, Export 409 ohne Datei, „Fehlgeschlagen“ erlaubt, Werte unverändert', async () => {
  const [a] = await realRequested();
  const prev = config.payoutKey;
  config.payoutKey = 'anderer-schluessel-nur-test'; const foreign = P.encrypt(IBAN); config.payoutKey = prev;
  run('UPDATE payouts SET iban_enc = ? WHERE id = ?', foreign, a.pid);
  assert.deepEqual(codes(P.payoutCheck(payout(a.pid))), ['iban_unreadable']);
  const row = (await listPayouts()).find(p => p.id === a.pid);
  assert.equal(row.blocked, true); assert.equal(row.blockReasons[0].label, 'IBAN mit dem aktuellen Schlüssel nicht lesbar');
  const before = exportCount();
  const r = await createExport();
  assert.equal(r.status, 409); assert.equal(r.body.error, 'test_payout'); assert.deepEqual(codes(r.body.details.blocked[0]), ['iban_unreadable']);
  assert.equal(exportCount(), before); assert.equal(statusOf(a.pid), 'requested');
  assert.equal(payout(a.pid).iban_enc, foreign);
  assert.equal((await setStatus(a.pid, 'failed', 'KEY', { reason: 'IBAN nicht lesbar' })).status, 200);
  assert.equal(payout(a.pid).iban_enc, foreign);
});

test('82 Live-Betrieb ohne PAYOUT_ENCRYPTION_KEY, mit SEPA_EXPORT_KEY: Export funktioniert, IBAN aus abgeleitetem Schlüssel', async () => {
  const [a] = await realRequested();
  config.dev = false; config.sepaExportKey = S1;
  assert.equal(process.env.PAYOUT_ENCRYPTION_KEY, undefined);
  const c = await createExport();
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.ok(!JSON.stringify(c.body).includes('PAYOUT_ENCRYPTION_KEY'));
  assert.ok((await fetchExport(c.body.id)).raw.includes(`<IBAN>${IBAN}</IBAN>`));
  void a;
});

/* ================= Schlüsselformat, früherer Schlüssel, Geheimhaltung ================= */

test('83 Gültige Formate angenommen; falsche Längen, Text, Nullbytes, gleiche Bytes und leer (Live) abgelehnt', async () => {
  for (const good of [S1, S2, S3, rawS2.toString('base64').replace(/=+$/, '')]) {
    config.sepaExportKey = good;
    await realRequested();
    assert.equal((await createExport()).status, 200, 'gültig');
  }
  const bad: [string, RegExp][] = [
    [randomBytes(31).toString('hex'), /falsches Format/], [randomBytes(33).toString('hex'), /falsches Format/],
    [randomBytes(31).toString('base64'), /falsches Format/], [randomBytes(33).toString('base64'), /falsches Format/],
    ['passwort123', /falsches Format/], ['00'.repeat(32), /wiederholten Byte/], [Buffer.alloc(32, 0xaa).toString('hex'), /wiederholten Byte/],
  ];
  const [a] = await realRequested();
  for (const [value, why] of bad) {
    config.sepaExportKey = value;
    const before = exportCount();
    const r = await createExport();
    assert.equal(r.status, 409); assert.equal(r.body.error, 'key_config'); assert.match(r.body.message, why);
    assert.equal(exportCount(), before); assert.equal(statusOf(a.pid), 'requested');
  }
  config.dev = false; config.sepaExportKey = '';
  const r = await createExport();
  assert.equal(r.body.error, 'key_config'); assert.match(r.body.message, /nicht gesetzt/);
});

test('84 Verwechselte Geheimnisse: gleich JWT_SECRET oder ADMIN_KEY (Text oder gleiche Bytes) → key_config', async () => {
  await realRequested();
  const jwt = config.jwtSecret, admin = config.adminKey;
  try {
    for (const [field, value, sepa] of [['jwtSecret', S3, S3], ['jwtSecret', S3, rawS3.toString('base64')], ['adminKey', S3, S3], ['adminKey', rawS3.toString('base64url'), S3]] as const) {
      (config as any)[field] = value; config.sepaExportKey = sepa;
      let code = '';
      try { P.createSepaExport(null); } catch (e) { code = (e as any).code; }
      assert.equal(code, 'key_config', `${field}`);
      config.jwtSecret = jwt; config.adminKey = admin;
    }
  } finally { config.jwtSecret = jwt; config.adminKey = admin; }
  assert.equal(one(`SELECT COUNT(*) n FROM payouts WHERE status = 'requested'`)!.n, 1);
});

test('85 Ungültiger Wert auch in der Entwicklung abgelehnt; nur ein fehlender Wert ergibt den Entwicklungsschlüssel', async () => {
  await realRequested();
  config.dev = true; config.sepaExportKey = 'passwort123';
  assert.equal(K.sepaKeyStatus().status, 'invalid');
  assert.equal((await createExport()).body.error, 'key_config');
  config.sepaExportKey = '';
  const st = K.sepaKeyStatus();
  assert.equal(st.status, 'ok'); assert.equal(st.dev, true);
  assert.equal((await createExport()).status, 200);
});

test('86 Früherer Schlüssel nur zum Entschlüsseln', async () => {
  config.sepaExportKey = S1;
  await realRequested();
  const old = await createExport();
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1];
  await realRequested();
  const c = await createExport();
  assert.equal(c.body.keyId, idOf(rawS2));
  for (const v of ['', 'passwort123']) {
    config.sepaExportKey = v; config.dev = false;
    await realRequested();
    const r = await createExport();
    assert.equal(r.status, 409); assert.equal(r.body.error, 'key_config', 'früherer Schlüssel springt nicht ein');
    config.dev = true;
  }
  assert.equal((await fetchExport(old.body.id)).status, 200, 'ältere Exporte mit S1 bleiben abrufbar');
});

test('87 Früheren Schlüssel erst ohne offene Exporte entfernen: Anzeige der Zahl, Start scheitert bei > 0, gelingt bei 0', async () => {
  const [a, b] = await realRequested(2);
  const c = await createExport();
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1];
  let key = (await listExports()).key;
  assert.deepEqual(key.previous, [{ keyId: idOf(rawS1), openExports: 1 }]);
  config.sepaExportKeyPrevious = [];
  assert.equal(P.checkOpenSepaExports().length, 1, 'ohne S1 kein Start');
  config.sepaExportKeyPrevious = [S1];
  await setStatus(a.pid, 'paid');
  assert.equal((await listExports()).key.previous[0].openExports, 1, 'noch eine Auszahlung in Überweisung');
  await setStatus(b.pid, 'failed', 'KEY', { reason: 'Bank lehnt ab' });
  key = (await listExports()).key;
  assert.equal(key.previous[0].openExports, 0);
  config.sepaExportKeyPrevious = [];
  assert.deepEqual(P.checkOpenSepaExports(), [], 'bei 0 Start ohne S1');
  void c;
});

test('88 Ungültiger Eintrag in SEPA_EXPORT_KEY_PREVIOUS: nicht verwendet, ohne Wert gemeldet', async () => {
  config.sepaExportKeyPrevious = ['passwort123', S2, '00'.repeat(32)];
  const st = K.sepaKeyStatus();
  assert.deepEqual(st.previous, [{ keyId: idOf(rawS2) }]);
  assert.deepEqual(st.invalidPrevious.map(x => x.position), [1, 3]);
  assert.ok(!JSON.stringify(st).includes('passwort123') && !JSON.stringify(st).includes('00'.repeat(32)));
  const list = await call('GET', '/admin/sepa-exports', 'KEY');
  assert.deepEqual(list.body.key.invalidPrevious.map((x: any) => x.position), [1, 3]);
  assert.ok(!list.raw.includes('passwort123'));
  assert.deepEqual(P.checkOpenSepaExports(), []);
});

test('89 Kein Schlüsselwert in API-Antworten, Protokoll, Fehlermeldungen oder Startausgabe', async () => {
  // Diese Datei hat Export, Abruf, abgelehnte Exporte, Startprüfung mit Fehler und Konsolenanzeige bereits ausgelöst
  config.sepaExportKey = S2; config.sepaExportKeyPrevious = [S1, S3];
  await listExports();
  config.sepaExportKey = 'f'.repeat(63) + 'e';
  await realRequested(); await createExport();
  const haystacks = [...seen, JSON.stringify(all('SELECT * FROM audit_log')), ...startOutputs];
  for (const form of KEY_FORMS) for (const h of haystacks) assert.ok(!h.includes(form), 'Schlüsselwert gefunden');
  assert.ok(seen.some(s => s.includes(idOf(rawS1))), 'Kennung ist sichtbar');
});

/* ================= Verwendungszweck und Exportkonflikt ================= */

test('90 Exportkonflikt bricht den Export ab (neuer und bestehender Pfad), Vorrang vor test_payout, key_config vor beiden', async () => {
  const [a, b] = await realRequested(2);
  const c = await createExport();
  run(`UPDATE payouts SET status = 'requested' WHERE id = ?`, a.pid);
  const [x] = await realRequested();
  for (const path of ['new', 'old']) {
    const before = exportCount(), logs = auditCount('SEPA-Export abgebrochen');
    const r = path === 'new' ? await createExport() : await call('GET', '/admin/payouts.sepa.xml', 'KEY');
    assert.equal(r.status, 409); assert.equal(r.body.error, 'export_conflict');
    assert.deepEqual(r.body.details.conflicts, [{ payoutId: a.pid, msgId: c.body.msgId }]);
    assert.equal(exportCount(), before); assert.equal(statusOf(x.pid), 'requested'); assert.equal(statusOf(a.pid), 'requested');
    assert.equal(auditCount('SEPA-Export abgebrochen'), logs + 1, 'genau ein Protokolleintrag');
  }
  const d = await newDriver(); delivered(d.uid, 3000, 'test'); await requestPayout(d.token);
  assert.equal((await createExport()).body.error, 'export_conflict', 'Vorrang vor test_payout');
  config.sepaExportKey = 'passwort123';
  assert.equal((await createExport()).body.error, 'key_config', 'Schlüsselfehler geht vor');
  void b;
});

test('91 Kein manueller Statuswechsel bei Exportkonflikt; nach Rückstellung auf „in Überweisung“ normal weiter', async () => {
  const d = await newDriver();
  await consentedClaim(d, 2000);
  delivered(d.uid, 6667, 'real');
  const po = (await requestPayout(d.token)).body;
  const claim = one(`SELECT claim_id FROM payout_items WHERE payout_id = ? AND kind = 'claim_offset'`, po.id)!.claim_id;
  const c = await createExport();
  run(`UPDATE payouts SET status = 'requested' WHERE id = ?`, po.id);
  const notes = one('SELECT COUNT(*) n FROM notifications WHERE user_id = ?', d.uid)!.n;
  for (const live of [false, true]) {
    guard(live);
    for (const tok of ['KEY', OWNER]) for (const s of ['failed', 'paid', 'processing']) {
      const r = await setStatus(po.id, s, tok, { reason: 'Test' });
      assert.equal(r.status, 409, `${s} ${live}`); assert.equal(r.body.error, 'export_conflict');
    }
  }
  guard(false);
  assert.equal(statusOf(po.id), 'requested');
  assert.equal(one('SELECT COUNT(*) n FROM notifications WHERE user_id = ?', d.uid)!.n, notes);
  assert.equal(one('SELECT status FROM driver_claims WHERE id = ?', claim)!.status, 'settled_offset');
  assert.equal((await listPayouts()).find(p => p.id === po.id).exportConflict, c.body.msgId);
  // Verfahren: Rückstellung außerhalb der Anwendung (hier direkt in der Test-Datenbank)
  run(`UPDATE payouts SET status = 'processing' WHERE id = ?`, po.id);
  await realRequested();
  assert.equal((await createExport()).status, 200, 'nächster Export ohne Konflikt');
  assert.equal((await setStatus(po.id, 'paid')).status, 200, 'bestehende Wege funktionieren wieder');
});

test('92 Ursprünglicher Verwendungszweck gespeichert und exakt verglichen (auch mit Sonderzeichen)', async () => {
  const [a] = await realRequested();
  run('UPDATE payouts SET reference = ? WHERE id = ?', 'BringMove A&B <Test> "1"', a.pid);
  const c = await createExport();
  const xml = (await fetchExport(c.body.id)).raw;
  const item = one('SELECT reference FROM sepa_export_items WHERE payout_id = ?', a.pid)!.reference;
  assert.equal(item, 'BringMove A&B <Test> "1"'); assert.equal(item, payout(a.pid).reference);
  assert.ok(xml.includes('<Ustrd>BringMove A&amp;B &lt;Test&gt; &quot;1&quot;</Ustrd>'));
  const devs = async () => (await listExports()).exports.find((e: any) => e.id === c.body.id).deviations as any[];
  assert.deepEqual(await devs(), []);
  run('UPDATE payouts SET reference = ? WHERE id = ?', 'BringMove A&B <Test> "1" ', a.pid);
  assert.deepEqual(await devs(), [{ payoutId: a.pid, field: 'Verwendungszweck', atExport: 'BringMove A&B <Test> "1"', current: 'BringMove A&B <Test> "1" ' }]);
  assert.equal((await fetchExport(c.body.id)).raw, xml);
  run('UPDATE payouts SET reference = ? WHERE id = ?', 'BringMove A&B <Test> "1"', a.pid);
  run('UPDATE sepa_export_items SET reference = ? WHERE payout_id = ?', 'BringMove A&B <Test> "2"', a.pid);
  const dv = await devs();
  assert.ok(dv.some(d => d.field === 'Verwendungszweck (Datei)' && d.atExport === 'BringMove A&B <Test> "1"' && d.current === 'BringMove A&B <Test> "2"'));
  assert.equal((await fetchExport(c.body.id)).raw, xml);
});
