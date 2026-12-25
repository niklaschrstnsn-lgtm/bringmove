import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* Code-Sperre aufheben (Support-Konsole): Recht orders.manage, nur bei echter Sperre und passendem Status,
 * Fehlversuche zurücksetzen oder neuen Code (crypto.randomInt) erzeugen, Audit ohne Code. */
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'test-admin-key';
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { all, one } = await import('../src/db.ts');
const { createTestAccounts, TEST_PASSWORD, leaks } = await import('./fixtures.ts');

const app = await buildApp();
type R = { status: number; body: any };
test('Prüfhilfe findet echte Codes, aber keine zufälligen Ziffern', () => {
  for (const v of ['1234', 1234, 'Neuer Code: 1234.', { a: [{ b: 'code=1234' }] }, 'BM-2026-AB12CD34 Code 1234']) assert.ok(leaks(v, '1234'), JSON.stringify(v));
  for (const v of [1791234567890, 'BM-2026-1234ABCD', '7f1234-ab', null, { at: 1712345678901 }]) assert.ok(!leaks(v, '1234'), JSON.stringify(v));
});
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const headers: Record<string, string> = token === 'KEY' ? { 'x-admin-key': 'test-admin-key' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const login = async (email: string) => { const r = await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token as string; };
const staffLogin = async (email: string) => { const r = await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token as string; };

createTestAccounts();
const c = await login('kunde@test.de'), d = await login('fahrer@test.de');
assert.equal((await call('POST', '/driver/online', d, { online: true })).status, 200);
createStaff({ email: 'support@bringmove.de', password: TEST_PASSWORD, firstName: 'Sam', lastName: 'Support', role: 'support' });
createStaff({ email: 'lesen@bringmove.de', password: TEST_PASSWORD, firstName: 'Vera', lastName: 'Viewer', role: 'viewer' });
const sam = await staffLogin('support@bringmove.de'), vera = await staffLogin('lesen@bringmove.de');
const samId = one(`SELECT id FROM users WHERE email = 'support@bringmove.de'`)!.id;

let day = 0;
/** Auftrag bis zum Abholort (at_pickup); liefert Auftrags-ID und Abholcode (sieht nur der Kunde) */
async function atPickup() {
  const r0 = await call('POST', '/orders', c, { title: 'Grauer Sessel', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1 + day++), slot: '10:00–12:00' });
  assert.equal(r0.status, 200, JSON.stringify(r0.body)); const oid = r0.body.id;
  assert.equal((await call('POST', `/orders/${oid}/offer`, d, { price: 30 })).status, 200);
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  const r1 = await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true }); assert.equal(r1.body.status, 'confirmed');
  assert.equal((await call('POST', `/orders/${oid}/arrive-pickup`, d, { early: true })).body.status, 'at_pickup');
  return { oid, pickupCode: r1.body.pickupCode as string };
}
const wrong = (code: string) => (code === '111111' ? '222222' : '111111');
async function lock(oid: string, kind: 'pickup' | 'delivery', code: string) {
  const path = kind === 'pickup' ? 'confirm-pickup' : 'confirm-delivery';
  const photos = [await upload(d), await upload(d)];
  for (let i = 0; i < 3; i++) assert.equal((await call('POST', `/orders/${oid}/${path}`, d, { code: wrong(code), photoIds: photos })).body.error, 'wrong_code');
  return photos;
}
const unlock = (oid: string, token: string, payload: any) => call('POST', `/staff/orders/${oid}/unlock-code`, token, payload);
const auditRows = (oid: string) => all(`SELECT * FROM audit_log WHERE action = 'order.code_unlock' AND target = ?`, oid);

test('Abholcode: Sperre nach 3 Fehlversuchen, Support setzt zurück, Ablauf geht weiter', async () => {
  const { oid, pickupCode } = await atPickup();
  // 6. Nicht gesperrt → abgewiesen
  assert.equal((await unlock(oid, sam, { field: 'pickup' })).body.error, 'not_locked');
  // 1. Gesperrt nach drei Fehlversuchen – auch der richtige Code geht dann nicht
  const photos = await lock(oid, 'pickup', pickupCode);
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: photos })).body.error, 'code_locked');
  assert.equal((await call('GET', `/staff/orders/${oid}`, sam)).body.codeLock.pickup, true);
  // 7. Falscher Status: Übergabe-Code lässt sich am Abholort nicht entsperren
  assert.equal((await unlock(oid, sam, { field: 'delivery' })).body.error, 'state');
  // Ungültige Eingaben
  assert.equal((await unlock(oid, sam, {})).body.error, 'validation');
  assert.equal((await unlock(oid, sam, { field: 'pickup', newCode: 'ja' })).body.error, 'validation');
  // 2. Support (Recht orders.manage) hebt die Sperre auf – der Code steht nicht in der Antwort
  const r = await unlock(oid, sam, { field: 'pickup' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.newCode, false); assert.equal(r.body.order.codeLock.pickup, false);
  assert.ok(!leaks(r.body, pickupCode), 'Antwort enthält keinen Code');
  // Doppelter Versuch → abgewiesen
  assert.equal((await unlock(oid, sam, { field: 'pickup' })).body.error, 'not_locked');
  // Beteiligte erfahren es, ohne Code
  for (const t of [c, d]) { const n = (await call('GET', '/notifications', t)).body.find((x: any) => x.type === 'code_unlocked'); assert.ok(n); assert.ok(!n.body.includes(pickupCode)); }
  assert.ok((await call('GET', `/orders/${oid}`, c)).body.events.some((e: any) => /Abholcode-Sperre vom Support aufgehoben/.test(e.text)));
  // 3. Regulärer Ablauf wieder möglich (alter Code gilt weiter, weil kein neuer erzeugt wurde)
  const after = await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: photos });
  assert.equal(after.body.status, 'in_transit');
  // 7. Nach der Abholung ist der Abholcode nicht mehr entsperrbar
  assert.equal((await unlock(oid, sam, { field: 'pickup' })).body.error, 'state');
});

test('Neuer Übergabe-Code: alter Code gilt nicht mehr, neuer funktioniert', async () => {
  const { oid, pickupCode } = await atPickup();
  await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: [await upload(d), await upload(d)] });
  await call('POST', `/orders/${oid}/arrive-dropoff`, d);
  const oldCode = (await call('POST', `/orders/${oid}/reveal-code`, c)).body.deliveryCode as string;
  assert.match(oldCode, /^\d{4}$/);
  const photos = await lock(oid, 'delivery', oldCode);
  const r = await unlock(oid, sam, { field: 'delivery', newCode: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.newCode, true);
  const newCode = (await call('GET', `/orders/${oid}`, c)).body.deliveryCode as string;
  assert.match(newCode, /^\d{4}$/); assert.notEqual(newCode, oldCode);
  // 4 Ziffern kommen auch in Zeitstempeln vor – geprüft wird, dass kein Textwert der Antwort ein Code ist
  assert.ok(!new RegExp(`"(${newCode}|${oldCode})"`).test(JSON.stringify(r.body)), 'Antwort an den Support enthält keinen Code');
  // Der Fahrer sieht den Code nie
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.deliveryCode, undefined);
  // 4. Alter Code gilt nicht mehr, neuer schon
  assert.equal((await call('POST', `/orders/${oid}/confirm-delivery`, d, { code: oldCode, photoIds: photos })).body.error, 'wrong_code');
  assert.equal((await call('POST', `/orders/${oid}/confirm-delivery`, d, { code: newCode, photoIds: photos })).body.status, 'delivered');
  // Kein Code per SMS, im Postausgang oder in einer Benachrichtigung
  assert.ok(!all('SELECT body FROM sms_outbox').some(s => s.body.includes(newCode)));
  assert.ok(!all('SELECT body FROM notifications').some(n => n.body.includes(newCode) || n.body.includes(oldCode)));
  // 8. Audit: Aktion mit Mitarbeiter, Zeit, Auftrag und Ergebnis – aber nie ein Code
  const rows = auditRows(oid); const ok = rows.find(a => /Ergebnis: erfolgreich/.test(a.detail));
  assert.ok(ok); assert.equal(ok.actor_id, samId); assert.equal(ok.actor_label, 'Sam Support'); assert.ok(ok.created_at > 0);
  assert.match(ok.detail, /Übergabe-Code; Art: neuer Code/);
  for (const a of all('SELECT * FROM audit_log')) for (const code of [oldCode, newCode]) assert.ok(!leaks(a, code), 'Audit enthält nie einen Code');
});

test('Neuer Abholcode geht nicht per SMS, Kunde sieht ihn in der App und gibt ihn weiter', async () => {
  // Verkäufer mit Handynummer: die erste SMS geht wie bisher raus, der neue Code nicht
  const r0 = await call('POST', '/orders', c, { title: 'Kommode', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1 + day++), slot: '12:00–14:00' });
  const oid = r0.body.id;
  await call('POST', `/orders/${oid}/offer`, d, { price: 30 });
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  const oldCode = (await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true })).body.pickupCode;
  await call('POST', `/orders/${oid}/arrive-pickup`, d, { early: true });
  // Vor dem neuen Code: Kunde und Fahrer sehen „per SMS an den Verkäufer“
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.pickup.codeVia, 'sms');
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.pickup.codeVia, 'sms');
  const photos = await lock(oid, 'pickup', oldCode);
  // Nur Fehlversuche zurücksetzen: Der Verkäufer hat den gültigen Code per SMS – bleibt bei „sms“
  assert.equal((await unlock(oid, sam, { field: 'pickup' })).status, 200);
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.pickup.codeVia, 'sms');
  await lock(oid, 'pickup', oldCode);
  const smsBefore = one('SELECT COUNT(*) n FROM sms_outbox')!.n;
  assert.equal((await unlock(oid, sam, { field: 'pickup', newCode: true })).status, 200);
  assert.equal(one('SELECT COUNT(*) n FROM sms_outbox')!.n, smsBefore, 'keine SMS mit dem neuen Code');
  const newCode = (await call('GET', `/orders/${oid}`, c)).body.pickupCode;
  assert.notEqual(newCode, oldCode);
  // Der Verkäufer hat nur den alten Code: Die App zeigt dem Kunden „Code an Verkäufer schicken“ statt „per SMS gesendet“
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.pickup.codeVia, 'customer');
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.pickup.codeVia, 'customer', 'Fahrer weiß, dass der Kunde den Code weitergibt');
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.pickupCode, undefined, 'Fahrer sieht den Abholcode nicht');
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: oldCode, photoIds: photos })).body.error, 'wrong_code');
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: newCode, photoIds: photos })).body.status, 'in_transit');
});

test('Ohne Recht orders.manage oder mit Admin-Schlüssel: abgewiesen und protokolliert', async () => {
  const { oid, pickupCode } = await atPickup();
  await lock(oid, 'pickup', pickupCode);
  // 5. „Nur lesen“ hat kein orders.manage
  let r = await unlock(oid, vera, { field: 'pickup' }); assert.equal(r.status, 403); assert.equal(r.body.error, 'forbidden');
  // Admin-Schlüssel: keine persönliche Kennung → abgewiesen
  r = await unlock(oid, 'KEY', { field: 'pickup' }); assert.equal(r.status, 403); assert.equal(r.body.error, 'personal_account_required');
  // Kunden, Fahrer und Gäste kommen gar nicht in die Konsole
  assert.equal((await unlock(oid, c, { field: 'pickup' })).status, 403);
  assert.equal((await unlock(oid, d, { field: 'pickup' })).status, 403);
  assert.equal((await unlock(oid, undefined as any, { field: 'pickup' })).status, 401);
  // Sperre besteht weiter
  assert.equal((await call('GET', `/staff/orders/${oid}`, vera)).body.codeLock.pickup, true);
  // Abgelehnte Versuche stehen im Audit, mit Grund, ohne Code
  const rows = auditRows(oid);
  assert.ok(rows.some(a => a.actor_label === 'Vera Viewer' && /Ergebnis: abgelehnt \(forbidden\)/.test(a.detail)));
  assert.ok(rows.some(a => a.actor_label === 'Admin-Schlüssel' && /abgelehnt \(personal_account_required\)/.test(a.detail)));
  assert.ok(rows.every(a => !String(a.detail).includes(pickupCode)));
  // Unbekannter Auftrag
  assert.equal((await unlock('o_gibtesnicht', sam, { field: 'pickup' })).status, 404);
});

test('Audit-Fehler bei Erfolg: alles wird zurückgerollt, Sperre bleibt, keine Benachrichtigung', async () => {
  const { run } = await import('../src/db.ts');
  const { oid, pickupCode } = await atPickup();
  const photos = await lock(oid, 'pickup', pickupCode);
  const before = one('SELECT pickup_code, pickup_attempts FROM orders WHERE id = ?', oid)!;
  const count = (sql: string, ...p: any[]) => one(sql, ...p)!.n as number;
  const notesBefore = count(`SELECT COUNT(*) n FROM notifications WHERE type = 'code_unlocked'`);
  const eventsBefore = count('SELECT COUNT(*) n FROM order_events WHERE order_id = ?', oid);
  // Simulierter Fehler: nur der erfolgreiche Audit-Eintrag scheitert
  run(`CREATE TRIGGER test_audit_kaputt BEFORE INSERT ON audit_log WHEN NEW.detail LIKE '%Ergebnis: erfolgreich%' BEGIN SELECT RAISE(ABORT, 'Audit simuliert kaputt'); END`);
  try {
    for (const newCode of [false, true]) {
      const r = await unlock(oid, sam, { field: 'pickup', newCode });
      assert.equal(r.status, 500, JSON.stringify(r.body));
      assert.ok(!leaks(r.body, pickupCode));
    }
  } finally { run('DROP TRIGGER test_audit_kaputt'); }
  // Sperre besteht unverändert: gleicher Code, weiter 3 Fehlversuche
  assert.deepEqual({ ...one('SELECT pickup_code, pickup_attempts FROM orders WHERE id = ?', oid)! }, { ...before });
  assert.equal((await call('GET', `/staff/orders/${oid}`, sam)).body.codeLock.pickup, true);
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: photos })).body.error, 'code_locked');
  // Kein Verlaufseintrag, keine Benachrichtigung, kein Erfolgs-Audit
  assert.equal(count('SELECT COUNT(*) n FROM order_events WHERE order_id = ?', oid), eventsBefore);
  assert.equal(count(`SELECT COUNT(*) n FROM notifications WHERE type = 'code_unlocked'`), notesBefore);
  assert.ok(!auditRows(oid).some(a => /Ergebnis: erfolgreich/.test(a.detail)));
  // Danach (Audit wieder in Ordnung) klappt es – und erst jetzt gibt es Audit und Benachrichtigungen
  assert.equal((await unlock(oid, sam, { field: 'pickup' })).status, 200);
  assert.equal(auditRows(oid).filter(a => /Ergebnis: erfolgreich/.test(a.detail)).length, 1);
  assert.equal(count(`SELECT COUNT(*) n FROM notifications WHERE type = 'code_unlocked'`), notesBefore + 2);
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: photos })).body.status, 'in_transit');
});

test('Abgelehnte Versuche ändern den Auftrag nicht', async () => {
  const { oid, pickupCode } = await atPickup();
  await lock(oid, 'pickup', pickupCode);
  const snap = () => ({ ...one('SELECT status, pickup_code, pickup_attempts, delivery_code, delivery_attempts FROM orders WHERE id = ?', oid)!, events: one('SELECT COUNT(*) n FROM order_events WHERE order_id = ?', oid)!.n });
  const before = snap();
  for (const [token, payload] of [[vera, { field: 'pickup', newCode: true }], ['KEY', { field: 'pickup', newCode: true }], [sam, { field: 'delivery', newCode: true }], [sam, { field: 'pickup', newCode: 'ja' }], [sam, {}]] as const)
    assert.notEqual((await unlock(oid, token, payload)).status, 200);
  assert.deepEqual(snap(), before);
  assert.ok(auditRows(oid).filter(a => /abgelehnt/.test(a.detail)).length >= 5, 'jeder abgelehnte Versuch steht im Audit');
});
