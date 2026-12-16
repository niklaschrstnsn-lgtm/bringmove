/* Empfehlungsprogramm „Freunde werben Freunde“ (referrals.ts) – Plan Stand 3 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'k';
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD, testAccountId } = await import('./fixtures.ts');
const { one, all, run } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const R = await import('../src/referrals.ts');
const app = await buildApp();
createTestAccounts();

const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token === 'KEY' ? { 'x-admin-key': 'k' } : token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.json() };
};
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  return (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string;
}
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const K = await login(0), F = await login(1);
const kId = testAccountId(0), fId = testAccountId(1);
await call('POST', '/driver/online', F, { online: true });
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const DAY = 86400_000;

let n = 0;
/** Neues Kundenkonto mit bestätigter Handynummer (optional mit Empfehlungscode) */
async function customer(opts: { ref?: string; phone?: string; role?: string } = {}) {
  n++;
  const phone = opts.phone ?? `0151 77${String(n).padStart(6, '0')}`;
  const r = await call('POST', '/auth/register', undefined, { role: opts.role ?? 'customer', firstName: `Freund${n}`, lastName: 'Test', email: `freund${n}@example.org`, phone, password: 'Sicheres-Passwort-1', acceptTerms: true, referralCode: opts.ref });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const t = r.body.token as string;
  const c = await call('POST', '/me/phone/send-code', t, {});
  const v = await call('POST', '/me/phone/verify', t, { code: c.body.devCode });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return { token: t, id: r.body.user.id as string };
}
/** Auftrag bis „bestätigt“ (Fahrerpreis in €) */
let dropN = 100;
async function confirmed(token: string, driverPrice: number, drop = `Luisenplatz ${++dropN}`) {
  const o = (await call('POST', '/orders', token, { title: 'Kommode', category: 'Möbel', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Verkäufer', sellerPhone: '0151 23456789', dropStreet: drop, dropZip: '64283', date: day, slot: meta.slots[3] })).body;
  assert.ok(o.id, JSON.stringify(o));
  const of = await call('POST', `/orders/${o.id}/offer`, F, { price: driverPrice });
  assert.equal(of.status, 200, JSON.stringify(of.body));
  const offer = (await call('GET', `/orders/${o.id}/offers`, token)).body[0];
  const acc = await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, token);
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  // realistischer Ablauf (nicht „unter 30 Minuten“)
  run('UPDATE orders SET created_at = created_at - ? WHERE id = ?', 2 * 3600_000, o.id);
  return acc.body;
}
async function deliver(token: string, oid: string) {
  await call('POST', `/orders/${oid}/arrive-pickup`, F);
  const code = one('SELECT pickup_code, delivery_code FROM orders WHERE id = ?', oid)!;
  const pk = await call('POST', `/orders/${oid}/confirm-pickup`, F, { code: code.pickup_code, photoIds: [await upload(F), await upload(F)] });
  assert.equal(pk.status, 200, JSON.stringify(pk.body));
  await call('POST', `/orders/${oid}/arrive-dropoff`, F);
  await call('POST', `/orders/${oid}/reveal-code`, token);
  const r = await call('POST', `/orders/${oid}/confirm-delivery`, F, { code: code.delivery_code, photoIds: [await upload(F), await upload(F)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
async function delivered(token: string, driverPrice: number, drop?: string) { const o = await confirmed(token, driverPrice, drop); await deliver(token, o.id); return o.id as string; }
const refOf = (uid: string) => one('SELECT * FROM referrals WHERE referee_id = ?', uid);
const dueNow = (uid: string) => run('UPDATE referrals SET due_at = ? WHERE referee_id = ?', Date.now() - 1, uid);
const ledger = (uid: string) => all('SELECT kind, amount_cents, budget_cents, lot_id FROM credit_ledger WHERE user_id = ? ORDER BY created_at, rowid', uid);
const balance = (uid: string) => R.balanceOf(uid);
const earning = (oid: string) => one('SELECT driver_earning_cents FROM orders WHERE id = ?', oid)!.driver_earning_cents as number;
const paid = (oid: string) => one('SELECT amount_cents FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', oid)!.amount_cents as number;
/** Alles zurücksetzen, damit jeder Test mit leerem Guthabenbuch beginnt */
function resetProgram(budget = 15000) {
  for (const t of ['credit_ledger', 'referrals', 'referral_blocks', 'referral_phone_hashes', 'credit_reminders', 'rate_hits']) run(`DELETE FROM ${t}`); // rate_hits: Foto-Limit des Testfahrers
  run('UPDATE referral_settings SET enabled = 1, referrer_cents = 500, referee_cents = 500, budget_cents = ? WHERE id = 1', budget);
  run('UPDATE orders SET credit_cents = 0');
}
async function kCode() { return (await call('GET', '/referrals', K)).body.code as string; }
/** Geworbener Kunde mit erledigtem ersten Auftrag und abgelaufener Wartefrist → Gutschrift */
async function grantedPair(price = 28) {
  const b = await customer({ ref: await kCode() });
  const oid = await delivered(b.token, price);
  dueNow(b.id); R.referralTick();
  assert.equal(refOf(b.id)!.status, 'granted');
  return { b, oid };
}

test('Standard: Programm ist vollständig aus (kein Code, keine Zuordnung, kein Guthaben)', async () => {
  assert.equal(R.programUnlocked(), false);
  assert.equal(one('SELECT enabled FROM referral_settings')!.enabled, 0, 'in der Datenbank aus');
  assert.equal((await call('GET', '/referrals', K)).status, 404);
  assert.equal((await call('GET', '/me', K)).body.referral, null);
  const b = await customer({ ref: 'ABCDEF' });
  assert.equal(refOf(b.id), undefined, 'ohne Programm wird nichts gespeichert');
  assert.equal(R.creditFor(kId, 2300, 200), 0);
  // Hauptschalter an, aber nur Testzahlungen → weiter gesperrt (Testzahlungen zählen nicht)
  config.referralsEnv = true;
  assert.equal(R.programUnlocked(), false);
  const r = await call('PUT', '/staff/referrals/settings', 'KEY', { enabled: true });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'referrals_locked');
  config.referralsEnv = false;
});

test('Testschalter: in Produktion gesperrt, Start verweigert, Testbuchungen abgelehnt', () => {
  const env = process.env;
  for (const [k, v] of [['NODE_ENV', 'production'], ['LAUNCH_MODE', 'waitlist'], ['PUBLIC_URL', 'https://bringmove.de']] as const) {
    const old = env[k]; env[k] = v;
    assert.equal(R.isProductionEnv(), true, k);
    assert.throws(() => R.enableReferralTestMode(), /Produktion gesperrt/);
    if (old === undefined) delete env[k]; else env[k] = old;
  }
  // Echter Anbieter = Produktion
  config.paymentProvider = 'stripe'; assert.throws(() => R.enableReferralTestMode(), /Produktion/); config.paymentProvider = 'test';
  // Schalter gesetzt, danach Produktion → Start abgebrochen, keine Freischaltung
  R.enableReferralTestMode();
  env.NODE_ENV = 'production';
  assert.throws(() => R.assertReferralStartup(), /Start abgebrochen/);
  assert.equal(R.programUnlocked(), false, 'Testschalter wirkt in Produktion nicht');
  delete env.NODE_ENV;
  R.disableReferralTestMode();
});

test('Erfolgreiche Empfehlung: Zuordnung, Wartefrist 14 Tage, Gutschrift für beide, Benachrichtigung', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const me = (await call('GET', '/me', K)).body;
  assert.deepEqual(me.referral, { active: true, credit: 0, perOrderMax: 2 });
  const info = (await call('GET', '/referrals', K)).body;
  assert.match(info.code, /^[A-Z2-9]{6}$/); assert.ok(info.link.endsWith(`/app/register?ref=${info.code}`));
  assert.equal(info.rules.minOrder, 25); assert.equal(info.rules.waitDays, 14); assert.equal(info.rules.signupDays, 90); assert.equal(info.rules.expiryMonths, 24);
  const b = await customer({ ref: info.code.toLowerCase() });
  assert.equal(refOf(b.id)!.status, 'pending');
  const oid = await delivered(b.token, 28);
  const r = refOf(b.id)!;
  assert.equal(r.status, 'waiting'); assert.equal(r.order_id, oid);
  assert.equal(r.due_at - r.delivered_at, 14 * DAY, 'Wartefrist beginnt mit der Zustellung');
  R.referralTick(); assert.equal(refOf(b.id)!.status, 'waiting', 'vor Ablauf keine Gutschrift');
  dueNow(b.id); assert.equal(R.referralTick().granted, 1);
  assert.equal(refOf(b.id)!.status, 'granted');
  assert.equal(balance(kId), 500); assert.equal(balance(b.id), 500);
  assert.equal(R.budgetUsed(), 1000);
  const lot = one(`SELECT expires_at, created_at FROM credit_ledger WHERE user_id = ? AND kind = 'bonus'`, b.id)!;
  const exp = new Date(lot.created_at); exp.setMonth(exp.getMonth() + 24);
  assert.ok(Math.abs(lot.expires_at - exp.getTime()) < 1000, 'gültig 24 Monate');
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'referral_credit'`, kId));
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'referral_credit'`, b.id));
  const view = (await call('GET', '/referrals', K)).body;
  assert.equal(view.stats.successful, 1); assert.equal(view.referrals[0].firstName.startsWith('Freund'), true);
  assert.equal(view.credit.balance, 5);
});

test('Doppelte Ereignisse und wiederholte Aufrufe buchen nur einmal', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b, oid } = await grantedPair();
  const o = one('SELECT * FROM orders WHERE id = ?', oid)!;
  R.onDelivered(o); R.onDelivered(o);
  for (let i = 0; i < 5; i++) { R.grant(refOf(b.id)!.id); R.referralTick(); }
  assert.equal(all(`SELECT 1 FROM credit_ledger WHERE kind = 'bonus'`).length, 2);
  assert.equal(R.budgetUsed(), 1000);
  // Auch zurückgesetzter Status mit gleichem Auftrag: eindeutiger Schlüssel verhindert eine zweite Gutschrift
  run(`UPDATE referrals SET status = 'waiting' WHERE id = ?`, refOf(b.id)!.id);
  R.grant(refOf(b.id)!.id);
  assert.equal(all(`SELECT 1 FROM credit_ledger WHERE kind = 'bonus'`).length, 2);
});

test('Neukunde ohne Auftrag, Auftrag unter 25 €, Auftrag nach 90 Tagen, Ablauf der Empfehlung', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const code = await kCode();
  // Registriert, bucht aber nichts → nach 90 Tagen abgelaufen
  const idle = await customer({ ref: code });
  run('UPDATE users SET created_at = ? WHERE id = ?', Date.now() - 91 * DAY, idle.id);
  R.referralTick(); assert.equal(refOf(idle.id)!.status, 'expired');
  // Unter 25 € (22 + 2 = 24 €) zählt nicht, danach genau 25 € (23 + 2)
  const b = await customer({ ref: code });
  await delivered(b.token, 22);
  assert.equal(refOf(b.id)!.status, 'pending');
  await delivered(b.token, 23);
  assert.equal(refOf(b.id)!.status, 'waiting', '25 € zählen');
  // Auftrag erst nach 90 Tagen erstellt → zählt nicht
  const late = await customer({ ref: code });
  run('UPDATE users SET created_at = ? WHERE id = ?', Date.now() - 95 * DAY, late.id);
  await delivered(late.token, 30);
  assert.equal(refOf(late.id)!.status, 'pending');
  // Auftrag am 89. Tag erstellt, aber erst später zugestellt → zählt
  const edge = await customer({ ref: code });
  run('UPDATE users SET created_at = ? WHERE id = ?', Date.now() - 89 * DAY, edge.id);
  const o = await confirmed(edge.token, 30);
  run('UPDATE users SET created_at = ? WHERE id = ?', Date.now() - 92 * DAY, edge.id);
  run('UPDATE orders SET created_at = ? WHERE id = ?', Date.now() - 2 * DAY, o.id);
  R.referralTick(); assert.equal(refOf(edge.id)!.status, 'pending', 'läuft noch → nicht abgelaufen');
  await deliver(edge.token, o.id);
  assert.equal(refOf(edge.id)!.status, 'waiting');
});

test('Selbstwerbung, Bestandskunden, Fahrer, ungültige Codes, gesperrte Werber', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const code = await kCode();
  // Bestandskunde kann nicht nachträglich zugeordnet werden (nur bei der Registrierung)
  assert.equal(R.attachReferral(kId, 'customer', code), null, 'eigener Code / Bestandskonto');
  assert.equal(one('SELECT COUNT(*) n FROM referrals')!.n, 0);
  // Fahrer-Registrierung mit Code wird ignoriert
  const d = await call('POST', '/auth/register', undefined, { role: 'driver', firstName: 'Fahr', lastName: 'Er', email: 'fahrer-ref@example.org', phone: '0151 66000001', password: 'Sicheres-Passwort-1', acceptTerms: true, referralCode: code });
  assert.equal(d.status, 200); assert.equal(refOf(d.body.user.id), undefined);
  // Ungültiger Code: Registrierung klappt, keine Zuordnung
  const x = await customer({ ref: 'ZZZZZ9' }); assert.equal(refOf(x.id), undefined);
  // Fahrerkonto als Werber geht nicht (Code gehört keinem Kunden)
  run(`UPDATE users SET referral_code = 'FAHRR2' WHERE id = ?`, fId);
  const y = await customer({ ref: 'FAHRR2' }); assert.equal(refOf(y.id), undefined);
  // Gesperrter Werber
  run(`INSERT INTO referral_blocks (user_id, reason, created_at) VALUES (?, 'Test', ?)`, kId, Date.now());
  const z = await customer({ ref: code }); assert.equal(refOf(z.id), undefined);
  run('DELETE FROM referral_blocks');
  // Zweites Konto mit derselben Handynummer: geht schon bei der Bestätigung nicht (phone_taken)
  const w = await customer({ ref: code });
  const dup = await call('POST', '/auth/register', undefined, { role: 'customer', firstName: 'Dup', lastName: 'Test', email: 'dup@example.org', phone: one('SELECT phone FROM users WHERE id = ?', w.id)!.phone, password: 'Sicheres-Passwort-1', acceptTerms: true, referralCode: code });
  assert.equal((await call('POST', '/me/phone/send-code', dup.body.token, {})).status, 409);
});

test('Mehrfachregistrierung: Handynummer mit Prämie zählt kein zweites Mal (auch nach Kontolöschung)', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  const phone = one('SELECT phone FROM users WHERE id = ?', b.id)!.phone;
  assert.ok(one('SELECT 1 FROM referral_phone_hashes'), 'nur ein Hash gespeichert');
  assert.equal(one('SELECT COUNT(*) n FROM referral_phone_hashes WHERE hash LIKE ?', `%${phone.replace('+', '')}%`)!.n, 0, 'keine Klartext-Nummer');
  // Konto „gelöscht“, neue Registrierung mit derselben Nummer
  run(`UPDATE users SET deleted_at = ?, phone_verified = 0, phone = NULL, email = 'weg@example.org' WHERE id = ?`, Date.now(), b.id);
  const again = await customer({ ref: await kCode(), phone });
  await delivered(again.token, 30);
  assert.equal(refOf(again.id)!.status, 'pending', 'Nummer hat schon eine Prämie erhalten');
});

test('Geldfluss: Fahrerverdienst mit und ohne Guthaben gleich, Zahlungseingang nie unter dem Fahrerverdienst', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  assert.equal(balance(b.id), 500);
  const plain = await customer(); // ohne Guthaben
  for (const price of [23, 8, 40]) {
    const withCredit = await delivered(b.token, price);
    const without = await delivered(plain.token, price);
    assert.equal(earning(withCredit), earning(without), `Fahrerverdienst gleich bei ${price} €`);
    assert.equal(earning(withCredit), price * 100 - Math.round(price * 10), '10 % Provision vom Fahrerpreis');
    assert.equal(one('SELECT price_cents FROM orders WHERE id = ?', withCredit)!.price_cents, price * 100, 'Fahrerpreis unverändert');
    assert.ok(paid(withCredit) >= earning(withCredit), `Zahlungseingang ≥ Fahrerverdienst bei ${price} €`);
    const credit = one('SELECT credit_cents FROM orders WHERE id = ?', withCredit)!.credit_cents;
    assert.ok(credit <= 200, 'höchstens die Servicepauschale');
    assert.equal(paid(withCredit), price * 100 + 200 - credit);
    assert.equal(paid(without), price * 100 + 200);
  }
  // 5 € = 2 + 2 + 1 (älteste Posten zuerst), danach nichts mehr
  assert.deepEqual(all(`SELECT credit_cents FROM orders WHERE customer_id = ? AND credit_cents > 0 ORDER BY confirmed_at`, b.id).map(r => r.credit_cents), [200, 200, 100]);
  assert.equal(balance(b.id), 0);
  // Kundenansicht und Beleg zeigen das Guthaben
  const o = all(`SELECT id FROM orders WHERE customer_id = ? AND credit_cents = 200 ORDER BY confirmed_at`, b.id)[0].id;
  const view = (await call('GET', `/orders/${o}`, b.token)).body;
  assert.equal(view.credit, 2); assert.equal(view.payment.amount, view.price - 2);
  const rc = (await call('GET', `/orders/${o}/receipt`, b.token)).body;
  assert.equal(rc.credit, 2); assert.equal(rc.paid, rc.price - 2);
  const drv = (await call('GET', `/orders/${o}/receipt`, F)).body;
  assert.equal(drv.net, 20.7, 'Fahrerbeleg unverändert: 23 € − 2,30 €');
});

test('Margen-Sicherung: bei sehr kleinen Aufträgen wird weniger angerechnet', () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  run(`INSERT INTO credit_ledger (id, user_id, kind, amount_cents, budget_cents, lot_id, expires_at, uniq, test, created_at) VALUES ('cl_x', ?, 'bonus', 500, 0, 'cl_x', ?, 'x', 1, ?)`, kId, Date.now() + DAY, Date.now());
  assert.equal(R.creditFor(kId, 2300, 200), 200);
  // 1 € Fahrerpreis: Provision 0,10 € + Rest-Pauschale muss die Gebühr (0,30 € + 1,5 %) decken
  const c = R.creditFor(kId, 100, 200);
  assert.ok(c < 200 && c >= 0);
  assert.ok(200 - c + 10 >= 30 + Math.round((100 + 200 - c) * 1.5 / 100));
  resetProgram();
});

test('Storno gibt eingelöstes Guthaben zurück (gleicher Posten, altes Ablaufdatum)', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  const o = await confirmed(b.token, 30);
  assert.equal(balance(b.id), 300);
  await call('POST', `/orders/${o.id}/cancel`, b.token);
  assert.equal(balance(b.id), 500);
  assert.equal(one('SELECT credit_cents FROM orders WHERE id = ?', o.id)!.credit_cents, 0);
  const rows = ledger(b.id);
  assert.deepEqual(rows.map(r => r.kind), ['bonus', 'redeem', 'return']);
  assert.ok(rows.every(r => r.lot_id === rows[0].lot_id));
  // Fahrer storniert → Anfrage wieder offen, Guthaben zurück; neue Annahme löst erneut ein
  const o2 = await confirmed(b.token, 30);
  await call('POST', `/orders/${o2.id}/driver-cancel`, F, { reason: 'Panne' });
  assert.equal(balance(b.id), 500);
  const offer = (await call('GET', `/orders/${o2.id}/offers`, b.token)).body;
  assert.equal(offer.length, 0);
  // Keine stillen Änderungen: vorhandene Zeilen bleiben, es kommen nur neue dazu
  assert.ok(ledger(b.id).length >= 5);
});

test('Vollerstattung nach Gutschrift (berechtigte Reklamation): nur nicht eingelöstes Guthaben, kein Minus, keine Sperre', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b, oid } = await grantedPair();
  await delivered(b.token, 30); // 2 € eingelöst
  assert.equal(balance(b.id), 300);
  const r = await call('POST', `/staff/payments/${oid}/refund`, 'KEY', { reason: 'Schaden beim Transport' });
  assert.equal(r.status, 200);
  assert.equal(balance(b.id), 0, 'Rest 3 € zurückgebucht, eingelöste 2 € bleiben');
  assert.equal(balance(kId), 0, 'Werber: nicht eingelöste 5 € zurückgebucht');
  assert.equal(R.budgetUsed(), 1000 - 300 - 500, 'nicht eingelöster Teil geht ins Budget zurück');
  assert.equal(one('SELECT COUNT(*) n FROM referral_blocks')!.n, 0);
  assert.equal(refOf(b.id)!.status, 'pending', 'innerhalb der 90 Tage kann ein neuer Auftrag zählen');
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action LIKE 'Empfehlung: Rückbuchung%'`));
  // Nächster Auftrag qualifiziert neu → neue Gutschrift (neuer Schlüssel)
  await delivered(b.token, 30);
  assert.equal(refOf(b.id)!.status, 'waiting');
});

test('Erstattung in der Wartefrist: keine Gutschrift', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const b = await customer({ ref: await kCode() });
  const oid = await delivered(b.token, 28);
  assert.equal(refOf(b.id)!.status, 'waiting');
  await call('POST', `/staff/payments/${oid}/refund`, 'KEY', { reason: 'Kunde reklamiert' });
  assert.equal(refOf(b.id)!.status, 'pending');
  dueNow(b.id); R.referralTick();
  assert.equal(balance(b.id), 0); assert.equal(R.budgetUsed(), 0);
});

test('Nachgewiesener Missbrauch: volle Rückbuchung (Minus möglich) und Sperre', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b, oid } = await grantedPair();
  await delivered(b.token, 30); // 2 € eingelöst
  await delivered(K, 30, 'Werberweg 1'); // Werber löst 2 € ein
  assert.equal(balance(kId), 300);
  const r = await call('POST', `/staff/payments/${oid}/refund`, 'KEY', { reason: 'Scheinauftrag festgestellt', referralCase: 'abuse' });
  assert.equal(r.status, 200);
  assert.equal(balance(b.id), -200, 'eingelöste 2 € → Minus');
  assert.equal(balance(kId), -200, 'Werber-Prämie ebenfalls voll zurückgebucht');
  assert.equal(R.budgetUsed(), 1000 - 300 - 300, 'nur nicht eingelöste Teile ins Budget');
  assert.equal(refOf(b.id)!.status, 'reversed');
  assert.ok(one('SELECT 1 FROM referral_blocks WHERE user_id = ?', b.id));
  assert.equal(one('SELECT 1 FROM referral_blocks WHERE user_id = ?', kId), undefined, 'Werber nur gesperrt, wenn beteiligt');
  assert.equal(R.creditFor(b.id, 3000, 200), 0, 'bei Minus nichts einlösbar');
  // Minus wird mit künftigem Guthaben verrechnet (z. B. Rückgabe)
  run(`INSERT INTO credit_ledger (id, user_id, kind, amount_cents, budget_cents, lot_id, uniq, created_at) VALUES ('cl_y', ?, 'return', 300, 0, 'cl_y', 'y', ?)`, b.id, Date.now());
  assert.equal(R.redeemableOf(b.id), 100);
});

test('Teilerstattung: bleibt qualifiziert ab 25 € Rest, sonst wie Reklamation', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b, oid } = await grantedPair(40); // 42 € Kundenpreis
  assert.deepEqual(R.onOrderRefund(oid, { refundedCents: 1000 }), { status: 'granted', reversed: 0 }, 'Rest 32 € ≥ 25 €');
  assert.equal(balance(b.id), 500);
  R.onOrderRefund(oid, { refundedCents: 2000 }); // Rest 22 €
  assert.equal(balance(b.id), 0); assert.equal(balance(kId), 0);
  assert.equal(refOf(b.id)!.status, 'pending');
});

test('Budget: harte Obergrenze, keine halbe Gutschrift, Freigabe nach Erhöhung, max. 150 €', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram(1500); // 15 €: reicht für eine Empfehlung (10 €)
  const code = await kCode();
  const a = await customer({ ref: code }), b = await customer({ ref: code });
  await delivered(a.token, 28, 'Luisenplatz 2'); await delivered(b.token, 28, 'Luisenplatz 3');
  dueNow(a.id); dueNow(b.id);
  assert.equal(R.referralTick().granted, 1);
  assert.equal(R.budgetUsed(), 1000);
  const waiting = [a, b].find(x => refOf(x.id)!.status === 'budget')!;
  assert.ok(waiting, 'zweite wartet auf Budget');
  assert.equal(balance(waiting.id), 0, 'keine halbe Gutschrift');
  // Konsole: über 150 € nicht möglich
  const tooMuch = await call('PUT', '/staff/referrals/settings', 'KEY', { budget: 151 });
  assert.equal(tooMuch.status, 400);
  assert.equal((await call('PUT', '/staff/referrals/settings', 'KEY', { budget: 20 })).status, 200);
  R.referralTick();
  assert.equal(refOf(waiting.id)!.status, 'granted'); assert.equal(R.budgetUsed(), 2000);
  // Verfall gibt kein Budget zurück
  run(`UPDATE credit_ledger SET expires_at = ? WHERE kind = 'bonus'`, Date.now() - 1);
  R.referralTick();
  assert.equal(R.budgetUsed(), 2000);
});

test('Parallele Vergaben: nie mehr als das Budget, jede Empfehlung höchstens einmal', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram(1000); // genau eine Empfehlung
  const code = await kCode();
  const xs = [await customer({ ref: code }), await customer({ ref: code }), await customer({ ref: code })];
  for (const [i, x] of xs.entries()) await delivered(x.token, 28, `Luisenplatz ${10 + i}`);
  // Alle in Prüfung, dann gleichzeitig freigeben
  run(`UPDATE referrals SET status = 'review', flag = 'Test', due_at = ?`, Date.now() - 1);
  const ids = xs.map(x => refOf(x.id)!.id);
  const res = await Promise.all([...ids, ...ids].map(rid => call('POST', `/staff/referrals/${rid}/approve`, 'KEY', {})));
  assert.equal(res.filter(r => r.status === 200).length >= 1, true);
  assert.equal(all(`SELECT 1 FROM referrals WHERE status = 'granted'`).length, 1);
  assert.equal(all(`SELECT 1 FROM credit_ledger WHERE kind = 'bonus'`).length, 2);
  assert.ok(R.budgetUsed() <= 1000);
  // gleichzeitige Job-Läufe
  run(`UPDATE referrals SET status = 'waiting', flag = NULL WHERE status = 'review'`);
  await Promise.all([1, 2, 3, 4].map(async () => R.referralTick()));
  assert.ok(R.budgetUsed() <= 1000);
  assert.equal(all(`SELECT 1 FROM credit_ledger WHERE kind = 'bonus'`).length, 2);
});

test('Ablauf nach 24 Monaten, Erinnerung 30 Tage vorher', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  await delivered(b.token, 30); // 2 € eingelöst → Rest 3 €
  run(`UPDATE credit_ledger SET expires_at = ? WHERE kind = 'bonus' AND user_id = ?`, Date.now() + 20 * DAY, b.id);
  R.referralTick(); R.referralTick();
  assert.equal(all(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'credit_expiring'`, b.id).length, 1, 'einmal erinnert');
  run(`UPDATE credit_ledger SET expires_at = ? WHERE kind = 'bonus'`, Date.now() - 1);
  assert.equal(R.referralTick().lapsed, 2, 'beide Posten (Werber + Neukunde)');
  assert.equal(balance(b.id), 0); assert.equal(balance(kId), 0);
  assert.equal(ledger(b.id).at(-1)!.amount_cents, -300, 'nur der Rest verfällt');
  R.referralTick();
  assert.equal(all(`SELECT 1 FROM credit_ledger WHERE kind = 'expire'`).length, 2, 'Verfall wird nur einmal gebucht');
});

test('Prüfung: auffällige Fälle warten auf das Team (schneller Ablauf, gleiche Adresse)', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const code = await kCode();
  await delivered(K, 30, 'Gleiche Straße 1'); // Werber hatte diese Lieferadresse
  const b = await customer({ ref: code });
  await delivered(b.token, 30, 'Gleiche Straße 1');
  assert.match(refOf(b.id)!.flag, /Gleiche Lieferadresse/);
  dueNow(b.id); R.referralTick();
  assert.equal(refOf(b.id)!.status, 'review'); assert.equal(balance(b.id), 0);
  const ov = (await call('GET', '/staff/referrals', 'KEY')).body;
  assert.ok(ov.referrals.some((r: any) => r.status === 'review'));
  // Konsole: Cockpit meldet die Prüfung, Zahlungsliste markiert den Auftrag (Rückfrage Reklamation/Missbrauch beim Erstatten)
  const cp = (await call('GET', '/staff/cockpit', 'KEY')).body;
  assert.ok(cp.todo.some((t: any) => t.label === 'Empfehlungen in Prüfung' && t.n >= 1 && t.href === '#/referrals'));
  const pays = (await call('GET', '/staff/payments', 'KEY')).body;
  assert.equal(pays.find((p: any) => p.orderId === refOf(b.id)!.order_id).referral, true);
  assert.equal((await call('POST', `/staff/referrals/${refOf(b.id)!.id}/approve`, 'KEY', {})).status, 200);
  assert.equal(refOf(b.id)!.status, 'granted');
  // Ablehnen braucht einen Grund
  const c = await customer({ ref: code });
  assert.equal((await call('POST', `/staff/referrals/${refOf(c.id)!.id}/reject`, 'KEY', {})).status, 400);
  assert.equal((await call('POST', `/staff/referrals/${refOf(c.id)!.id}/reject`, 'KEY', { reason: 'Kein echter Neukunde' })).status, 200);
  assert.equal(refOf(c.id)!.status, 'rejected');
});

test('Ausgeschaltetes Programm: keine neuen Empfehlungen, keine Gutschriften; vorhandenes Guthaben bleibt einlösbar', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  const c = await customer({ ref: await kCode() });
  await delivered(c.token, 30, 'Luisenplatz 40');
  assert.equal((await call('PUT', '/staff/referrals/settings', 'KEY', { enabled: false })).status, 200);
  dueNow(c.id); R.referralTick();
  assert.equal(refOf(c.id)!.status, 'waiting', 'keine Gutschrift bei ausgeschaltetem Programm');
  const d = await customer({ ref: await kCode() });
  assert.equal(refOf(d.id), undefined, 'keine neue Zuordnung');
  assert.equal(R.creditFor(b.id, 2300, 200), 200, 'vorhandenes Guthaben bleibt einlösbar');
  // Hauptschalter (Testschalter) aus → alles aus, auch Einlösung
  R.disableReferralTestMode();
  assert.equal(R.creditFor(b.id, 2300, 200), 0);
  assert.equal((await call('GET', '/referrals', b.token)).status, 404);
  assert.equal((await call('GET', '/me', b.token)).body.referral, null);
});

test('Nur Kunden: Fahrer sehen keinen Bereich; Einschalten nur durch den Inhaber', async () => {
  R.enableReferralTestMode({ activate: true }); resetProgram();
  assert.equal((await call('GET', '/referrals', F)).status, 403);
  assert.equal((await call('GET', '/me', F)).body.referral, null);
  run('UPDATE referral_settings SET enabled = 0');
  const admin = { userId: null, role: 'admin' as const, label: 'Admin' };
  assert.throws(() => R.saveSettings(admin, { enabled: true }), /Inhaber/);
  R.disableReferralTestMode();
});

test('Integration mit refunds.ts: Teil- und Vollerstattung eines Auftrags mit eingelöstem Guthaben – Abrechnung stimmt, Guthaben zurück', async () => {
  const { orderMoney } = await import('../src/refunds.ts');
  R.enableReferralTestMode({ activate: true }); resetProgram();
  const { b } = await grantedPair();
  const oid = await delivered(b.token, 30); // 30 € Fahrerpreis, 2 € Guthaben auf die Pauschale → Kunde zahlt 30 €
  const o = () => one('SELECT * FROM orders WHERE id = ?', oid)!;
  assert.equal(o().credit_cents, 200);
  const check = () => { const m = orderMoney(o()); assert.equal(m.earningNetCents + m.feeNetCents + m.serviceNetCents - m.borneCents, m.paidCents! - m.refundedCents, JSON.stringify(m)); return m; };
  check();
  assert.equal((await call('POST', `/staff/orders/${oid}/refunds`, 'KEY', { amount: 10, reason: 'Teilerstattung Kratzer', liability: 'unclear' })).status, 200);
  check();
  const before = balance(b.id);
  assert.equal((await call('POST', `/staff/orders/${oid}/refunds`, 'KEY', { reason: 'Rest erstattet', liability: 'platform', liabilityNote: 'Kulanz nach Prüfung' })).status, 200);
  const m = check();
  assert.equal(m.refundedCents, 3000, 'nie mehr als bezahlt (Guthaben wird nicht ausgezahlt)');
  assert.equal(balance(b.id) - before, 200, 'eingelöstes Guthaben kommt bei Vollerstattung zurück');
});
