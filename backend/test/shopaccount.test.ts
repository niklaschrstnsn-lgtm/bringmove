/* Laden-Zugang (shopaccount.ts): eigenes Konto nur für ein Geschäft, getrennt vom Kundenkonto */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { one, run, now } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { createStaff } = await import('../src/staff.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
const signup = (role: string, phone?: string, email = `zugang${++n}@test.de`) => call('POST', '/auth/register', undefined, { role, email, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Berta', lastName: 'Test', ...(phone ? { phone } : {}) });
async function account(role: string, phone = `0151 ${6000000 + ++n}`) {
  const r = await signup(role, phone); assert.equal(r.status, 200, JSON.stringify(r.body)); confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string, me: r.body.user };
}
async function confirmPhone(token: string) {
  const c = await call('POST', '/me/phone/send-code', token, {}); if (c.status !== 200) return c.body.error;
  const v = await call('POST', '/me/phone/verify', token, { code: c.body.devCode }); return v.status === 200 ? 'ok' : v.body.error;
}
const profile = { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true };
const base = { name: 'Blumen Test', category: 'flowers', about: 'Frische Sträuße.', hours: { mo: [['09:00', '18:00']] }, delivery: true };
async function shop(phone?: string) {
  const o = await account('shop', phone); await call('PUT', '/market/business', o.token, profile);
  const r = await call('PUT', '/shop/mine', o.token, base); assert.equal(r.status, 200, JSON.stringify(r.body));
  run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, o.id); return { ...o, sid: r.body.shop.id as string };
}

test('Registrieren als Geschäft: eigenes Konto mit eigenem Bereich, Handynummer ist Pflicht', async () => {
  assert.equal((await signup('shop')).body.error, 'phone');
  const o = await account('shop'), k = await account('customer');
  assert.deepEqual([o.me.role, o.me.shopAccount, o.me.hasShop, o.me.hasSite], ['customer', true, false, false]);
  assert.deepEqual([k.me.shopAccount, k.me.hasShop], [false, false]);
  const again = await signup('shop', '0151 7000001', one('SELECT email FROM users WHERE id = ?', k.id)!.email); assert.equal(again.status, 409); assert.match(again.body.message, /andere E-Mail-Adresse/);
  assert.equal((await call('GET', '/meta')).body.shopSignup, true);
});

test('Neuer Laden und neue Webseite nur mit Laden-Konto, vorhandene bleiben nutzbar', async () => {
  const k = await account('customer'); await call('PUT', '/market/business', k.token, profile);
  assert.equal((await call('PUT', '/shop/mine', k.token, base)).body.error, 'shop_account_required');
  assert.equal((await call('POST', '/local/mine', k.token, { branch: 'bike', name: 'Rad Test', zip: '64283' })).body.error, 'shop_account_required');
  // Laden aus der Zeit vor dem eigenen Zugang
  run(`INSERT INTO shops (id, owner_id, name, category, description, street, zip, city, hours, delivery, status, created_at, updated_at) VALUES ('sh_alt', ?, 'Alter Laden', 'other', '', 'Musterweg 1', '64283', 'Darmstadt', '{}', 0, 'active', ?, ?)`, k.id, now(), now());
  const r = await call('PUT', '/shop/mine', k.token, { ...base, name: 'Alter Laden neu' }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.shop.id, 'sh_alt');
  assert.deepEqual((({ shopAccount, hasShop }) => ({ shopAccount, hasShop }))((await call('GET', '/me', k.token)).body), { shopAccount: false, hasShop: true });
});

test('Handynummer: einmal privat und einmal für ein Geschäft, gesperrte Nummern gar nicht', async () => {
  const nr = '0151 7100001', k = await account('customer', nr); assert.equal(await confirmPhone(k.token), 'ok');
  const o = await account('shop', nr); assert.equal(await confirmPhone(o.token), 'ok');
  const m = (await call('GET', '/me', o.token)).body; assert.deepEqual([m.phoneVerified, !!m.phone], [true, true]);
  assert.equal(await confirmPhone((await account('shop', nr)).token), 'phone_taken'); assert.equal(await confirmPhone((await account('customer', nr)).token), 'phone_taken');
  assert.equal(await confirmPhone((await signup('driver', nr)).body.token), 'phone_taken');
  const nr2 = '0151 7100002', bad = await account('customer', nr2); assert.equal(await confirmPhone(bad.token), 'ok'); run('UPDATE users SET blocked_at = ? WHERE id = ?', now(), bad.id);
  assert.equal(await confirmPhone((await account('shop', nr2)).token), 'phone_taken', 'gesperrte Person');
  // Nummer ändern: die alte wird frei, die neue muss bestätigt werden
  await call('PATCH', '/me', o.token, { phone: '0151 7100009' }); assert.equal((await call('GET', '/me', o.token)).body.phoneVerified, false);
  assert.equal(await confirmPhone((await account('shop', nr)).token), 'ok');
  // Zwei Konten fordern den Code gleichzeitig an: Beim Bestätigen gewinnt nur eines
  const nr3 = '0151 7100003', a = await account('shop', nr3), b = await account('shop', nr3);
  const ca = (await call('POST', '/me/phone/send-code', a.token, {})).body.devCode, cb = (await call('POST', '/me/phone/send-code', b.token, {})).body.devCode;
  assert.equal((await call('POST', '/me/phone/verify', a.token, { code: ca })).status, 200); assert.equal((await call('POST', '/me/phone/verify', b.token, { code: cb })).body.error, 'phone_taken');
});

test('Kundenfunktionen gibt es im Laden-Konto nicht, der eigene Laden lässt sich nicht selbst bewerten', async () => {
  const nr = '0151 7200001', o = await shop(nr), other = await shop(), priv = await account('customer', nr), k = await account('customer');
  assert.equal(await confirmPhone(o.token), 'ok'); assert.equal(await confirmPhone(priv.token), 'ok'); run('UPDATE users SET phone_verified = 1 WHERE id = ?', k.id);
  const aid = (await call('POST', '/shop/articles', other.token, { name: 'Rosen', price: 9 })).body.shop.articles[0].id;
  for (const [m, u, b] of [['POST', '/orders', {}], ['POST', `/shops/${other.sid}/follow`, { follow: true }], ['PUT', `/shops/${other.sid}/review`, { stars: 1 }], ['POST', `/shops/${other.sid}/reserve`, { articleId: aid }], ['POST', '/market/items/x/buy', {}]] as const)
    assert.equal((await call(m, u, o.token, b)).body.error, 'shop_account', u);
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, priv.token, { stars: 5 })).body.error, 'own_shop', 'gleiche Handynummer');
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 5 })).status, 200);
  assert.equal((await call('POST', '/shop/join', (await account('shop')).token, { code: 'ABCDEFGH' })).status, 404);
  const topics = (await call('POST', '/support/assistant', o.token, {})); assert.equal(topics.status, 200); assert.doesNotMatch(JSON.stringify(topics.body), /Kurier|Auftrag/);
});

test('Solange Läden nicht offen sind, nur mit freigeschalteter Adresse', async () => {
  const old = { shops: config.shops, local: config.local, s: config.shopsPreviewEmails, l: config.localPreviewEmails };
  Object.assign(config, { shops: false, local: false, shopsPreviewEmails: ['frei@test.de'], localPreviewEmails: [] });
  try {
    assert.equal((await call('GET', '/meta')).body.shopSignup, false);
    const no = await signup('shop', '0151 7300001'); assert.deepEqual([no.status, no.body.error], [403, 'shops_closed']); assert.match(no.body.message, /geschaeft-eintragen/);
    const yes = await signup('shop', '0151 7300002', 'Frei@test.de'); assert.equal(yes.status, 200, JSON.stringify(yes.body));
    assert.equal(yes.body.user.shops, false, 'erst nach bestätigter E-Mail'); run('UPDATE users SET email_verified = 1 WHERE id = ?', yes.body.user.id);
    assert.equal((await call('GET', '/me', yes.body.token)).body.shops, true); assert.equal((await signup('customer', '0151 7300003')).status, 200);
  } finally { Object.assign(config, { shops: old.shops, local: old.local, shopsPreviewEmails: old.s, localPreviewEmails: old.l }); }
});

test('Konsole, Datenauskunft und Kontolöschung kennen das Laden-Konto', async () => {
  createStaff({ email: 'zugang-mod@test.de', password: 'Moderation!Test1', firstName: 'Mod', lastName: 'Test', role: 'support' });
  const staff = (await call('POST', '/staff/login', undefined, { email: 'zugang-mod@test.de', password: 'Moderation!Test1' })).body.token, o = await shop(), k = await account('customer');
  const ids = async (role: string) => (await call('GET', `/staff/users?role=${role}`, staff)).body.map((u: any) => u.id) as string[];
  assert.ok((await ids('shop')).includes(o.id)); assert.ok(!(await ids('shop')).includes(k.id)); assert.ok((await ids('customer')).includes(k.id)); assert.ok(!(await ids('customer')).includes(o.id));
  assert.equal((await call('GET', `/staff/users/${o.id}`, staff)).body.shopAccount, true);
  assert.equal((await call('GET', '/me/export', o.token)).body.kontoFuerGeschaeft, true);
  assert.equal((await call('DELETE', '/me', o.token)).status, 200); assert.equal(one('SELECT 1 FROM shop_accounts WHERE user_id = ?', o.id), undefined);
});
