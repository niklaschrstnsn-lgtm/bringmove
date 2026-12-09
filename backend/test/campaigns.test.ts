/* Werbe-Auswertung: Einträge je Quelle, Werbeausgaben, Kosten pro Eintrag, Rechte, anonyme Zählung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { one } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { createToken } = await import('../src/email.ts');
const { resetThrottle } = await import('../src/waitlist.ts');
const { normalizeSource } = await import('../src/utm.ts');
const { berlinDate, addDays } = await import('../src/domain.ts');
const app = await buildApp();
const PW = 'Sicher!Passwort1';
createStaff({ email: 'chefin@test.de', password: PW, firstName: 'Che', lastName: 'Fin', role: 'owner' });
createStaff({ email: 'sup@test.de', password: PW, firstName: 'Su', lastName: 'Port', role: 'support' });
const staff = async (email: string) => (await app.inject({ method: 'POST', url: '/api/staff/login', payload: { email, password: PW } })).json().token as string;
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload });
  return { status: r.statusCode, body: r.json() };
};
const signup = async (email: string, utm: any, role = 'customer') => {
  resetThrottle();
  const r = await call('POST', '/waitlist', undefined, { role, email, zip: '64283', firstName: 'Testperson', consent: true, page: '/', utm });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return one('SELECT id FROM waitlist WHERE email = ?', email)!.id as string;
};

test('Quellen werden vereinheitlicht', () => {
  assert.equal(normalizeSource('Instagram'), 'instagram');
  assert.equal(normalizeSource('IG'), 'instagram');
  assert.equal(normalizeSource('https://www.tiktok.com/foo'), 'tiktok');
  assert.equal(normalizeSource(''), 'direkt');
  assert.equal(normalizeSource(undefined), 'direkt');
});

test('Einträge je Quelle, Ausgaben, Kosten pro Eintrag und Einschätzung', async () => {
  const owner = await staff('chefin@test.de'), sup = await staff('sup@test.de');
  assert.equal((await call('GET', '/staff/campaigns')).status, 401);
  assert.equal((await call('GET', '/staff/campaigns', sup)).status, 403);
  assert.equal((await call('POST', '/staff/campaigns/spend', sup, { source: 'instagram', day: berlinDate(), euros: 5 })).status, 403);

  const a = await signup('a@example.de', { source: 'instagram', medium: 'paid', campaign: 'start' });
  await signup('b@example.de', { source: 'IG', medium: 'paid', campaign: 'Start' });
  await signup('c@example.de', { source: 'tiktok', campaign: 'start' }, 'driver');
  await signup('d@example.de', {});
  await signup('a@example.de', { source: 'tiktok' }); // doppelt: zählt nicht noch einmal
  const tk = createToken('waitlist_confirm', { ref: a });
  assert.equal((await call('POST', '/waitlist/confirm', undefined, { token: tk })).status, 200);

  assert.equal((await call('POST', '/staff/campaigns/spend', owner, { source: 'instagram', campaign: 'start', day: berlinDate(), euros: '5,00' })).status, 200);
  assert.equal((await call('POST', '/staff/campaigns/spend', owner, { source: 'tiktok', day: berlinDate(), euros: 12 })).status, 200);
  assert.equal((await call('POST', '/staff/campaigns/spend', owner, { source: 'tiktok', day: addDays(berlinDate(), 1), euros: 1 })).body.error, 'day');
  assert.equal((await call('POST', '/staff/campaigns/spend', owner, { source: 'tiktok', day: berlinDate(), euros: 0 })).body.error, 'euros');
  assert.equal((await call('POST', '/staff/campaigns/spend', owner, { source: '', day: berlinDate(), euros: 2 })).status, 400);

  const c = (await call('GET', '/staff/campaigns?days=7', owner)).body;
  assert.equal(c.total.signups, 4); assert.equal(c.total.confirmed, 1); assert.equal(c.total.spendCents, 1700);
  const ig = c.sources.find((s: any) => s.source === 'instagram'), tt = c.sources.find((s: any) => s.source === 'tiktok');
  assert.equal(ig.signups, 2); assert.equal(ig.confirmed, 1); assert.equal(ig.costPerSignupCents, 250); assert.equal(ig.costPerConfirmedCents, 500);
  assert.equal(ig.verdict.tone, 'green');
  assert.equal(tt.signups, 1); assert.equal(tt.drivers, 1); assert.equal(tt.costPerSignupCents, 1200); assert.equal(tt.verdict.tone, 'red');
  assert.ok(c.sources.some((s: any) => s.direct && s.signups === 1 && s.verdict === null));
  assert.ok(c.campaigns.some((x: any) => x.source === 'instagram' && x.campaign === 'start' && x.signups === 2 && x.spendCents === 500));
  assert.equal(c.daily.length, 7); assert.equal(c.daily[6].total, 4); assert.equal(c.daily[6].bySource.instagram, 2);
  assert.equal(c.spend.length, 2);
  assert.ok(one("SELECT 1 FROM audit_log WHERE action = 'Werbeausgabe eingetragen'"));

  // Löschung auf Wunsch entfernt die Person – die anonyme Zählung bleibt
  assert.equal((await call('DELETE', '/admin/waitlist', owner, { email: 'b@example.de' })).body.deleted, 1);
  assert.equal((await call('GET', '/staff/campaigns?days=7', owner)).body.total.signups, 4);
  assert.equal(one('SELECT COUNT(*) n FROM waitlist_signups WHERE source = ?', 'instagram')!.n, 2);
  assert.equal(Object.keys(one('SELECT * FROM waitlist_signups LIMIT 1')!).some(k => /email|name|zip/.test(k)), false);

  // Ausgabe löschen
  const del = await call('DELETE', '/staff/campaigns/spend/' + c.spend.find((s: any) => s.source === 'tiktok').id, owner);
  assert.equal(del.status, 200);
  assert.equal((await call('GET', '/staff/campaigns?days=0', owner)).body.total.spendCents, 500);
});
