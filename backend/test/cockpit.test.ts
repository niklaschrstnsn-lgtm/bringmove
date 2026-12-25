/* Cockpit (Handy-Dashboard für den Inhaber): Kennzahlen heute/7 Tage, Live-Lage, Aufgaben, Ereignisse, Rechte */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, testAccountId } = await import('./fixtures.ts');
const { insertDeliveredOrder } = await import('./fixtures.ts');
const { run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { berlinMidnight } = await import('../src/cockpit.ts');
const app = await buildApp();
createTestAccounts();
const PW = 'Sicher!Passwort1';
const call = async (method: string, url: string, token?: string) => { const r = await app.inject({ method: method as any, url: '/api' + url, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const staff = async (email: string) => (await app.inject({ method: 'POST', url: '/api/staff/login', payload: { email, password: PW } })).json().token as string;
createStaff({ email: 'chefin@test.de', password: PW, firstName: 'Che', lastName: 'Fin', role: 'owner' });
createStaff({ email: 'sup@test.de', password: PW, firstName: 'Su', lastName: 'Port', role: 'support' });

test('Cockpit: Kennzahlen, Aufgaben und Ereignisse; nur mit Statistik-Recht', async () => {
  const owner = await staff('chefin@test.de'), sup = await staff('sup@test.de');
  assert.equal((await call('GET', '/staff/cockpit')).status, 401);
  assert.equal((await call('GET', '/staff/cockpit', sup)).status, 403);
  const oid = insertDeliveredOrder(testAccountId(0), testAccountId(1), { title: 'Kommode', priceCents: 3000, stars: 5, daysAgo: 2 });
  run('UPDATE orders SET fee_cents = 300, service_cents = 200 WHERE id = ?', oid);
  run(`UPDATE drivers SET verification = 'pending' WHERE user_id = ?`, testAccountId(2));
  run(`INSERT INTO business_sellers (user_id, company_name, legal_form, street, zip, city, email, phone, representative, withdrawal, status, submitted_at, created_at)
    VALUES (?, 'Laden Test', 'Einzelunternehmen', 'Weg 1', '64283', 'Darmstadt', 'laden@test.de', '06151 123456', 'Kim Test', 'Widerruf', 'pending', 1, 1)`, testAccountId(0));
  const c = (await call('GET', '/staff/cockpit', owner)).body;
  assert.equal(c.week.delivered, 1); assert.equal(c.week.gmvCents, 3200); assert.equal(c.week.earningsCents, 500);
  assert.equal(c.today.delivered, 0);
  assert.equal(c.week.newCustomers, 1);
  assert.ok(c.todo.some((x: any) => x.label === 'Kuriere warten auf Prüfung' && x.n === 1 && x.href === '#/verify'));
  assert.ok(c.todo.some((x: any) => x.label === 'Händler in Prüfung' && x.n === 1 && x.href === '#/market/business'));
  assert.ok(c.todo.some((x: any) => x.href === '#/konto' && x.hint), 'Hinweis: Zwei-Faktor-Anmeldung einschalten');
  assert.ok(c.feed.some((e: any) => e.text.startsWith('Zugestellt: Kommode')));
  assert.ok(c.feed.some((e: any) => e.text.startsWith('Neuer Kunde:')));
  assert.equal(c.areas[0].id, 'darmstadt'); assert.equal(c.areas[0].active, true);
  assert.ok(typeof c.live.driversOnline === 'number');
});

test('Mitternacht in Berlin', () => {
  const m = berlinMidnight(Date.parse('2026-07-01T10:00:00Z'));
  assert.equal(new Date(m).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.equal(new Date(berlinMidnight(Date.parse('2026-12-07T10:00:00Z'))).toISOString(), '2026-12-06T23:00:00.000Z');
});
