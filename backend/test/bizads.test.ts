/* Anzeigen von Geschäften (bizads.ts): bestellen, freigeben, bezahlen, laufen, wechseln, zählen, Rechnungsnummern, Rechte, Löschung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-')); process.env.PUBLIC_URL = 'https://test.example'; process.env.PAYMENT_MODE = 'direct';
Object.assign(process.env, { INVOICE_NAME: 'Test Inhaber', INVOICE_ADDRESS: 'Musterstraße 1, 64283 Darmstadt', INVOICE_IBAN: 'DE89370400440532013000', INVOICE_TAX_ID: '00 000 00000', INVOICE_VAT: 'klein' });
const { buildApp } = await import('../src/app.ts');
const { all, one, run, now } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { createStaff } = await import('../src/staff.ts');
const { adsTick, currentAd, AD_DAYS } = await import('../src/bizads.ts');
const { exportUserData } = await import('../src/privacy.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp(), DAY = 86400_000, PW = 'Sicher!Passwort1';
async function call(method: string, url: string, token?: string, payload?: any) { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; }
let n = 0;
async function account(role: 'shop' | 'customer') {
  const r = await call('POST', '/auth/register', undefined, { role, email: `ad${++n}@test.de`, password: PW, acceptTerms: true, firstName: 'Lena', lastName: 'Test', phone: `0151 ${6000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); confirmContact(r.body.user.id); run('UPDATE users SET phone_verified = 1 WHERE id = ?', r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
for (const [email, role] of [['ad-admin', 'admin'], ['ad-support', 'support']] as const) createStaff({ email: `${email}@test.de`, password: PW, firstName: 'Ada', lastName: 'Test', role });
const login = async (e: string) => (await call('POST', '/staff/login', undefined, { email: `${e}@test.de`, password: PW })).body.token as string, admin = await login('ad-admin'), support = await login('ad-support');
/** Geschäft mit freigegebener Webseite */
async function shop(name: string) {
  const o = await account('shop'), d = (await call('POST', '/local/mine', o.token, { branch: 'flowers', name, zip: '64283' })).body.site.draft;
  const doc = { ...d, name, about: { text: 'Wir sind ein Geschäft für den Test und schreiben hier genug, damit die Seite etwas erzählt. Komm gern vorbei.', image: null }, contact: { ...d.contact, street: 'Musterweg 1', phone: '06151 1234567', email: 'laden@test.de', website: '' },
    hours: { mo: [['09:00', '18:00']] }, imprint: { company: name + ' e. K.', legalForm: 'Einzelunternehmen', representative: 'Berta Test', registerCourt: '', registerNo: '', vatId: '' } };
  assert.equal((await call('PUT', '/local/mine', o.token, { doc })).status, 200); assert.equal((await call('POST', '/local/mine/publish', o.token, { confirm: true })).status, 200);
  assert.equal((await call('POST', `/staff/local/${one('SELECT id FROM local_sites WHERE owner_id = ?', o.id)!.id}/review`, admin, { ok: true })).status, 200); return o;
}
const AD = { place: 'home', title: 'Tulpen im Angebot', text: 'Diese Woche zehn Stück für fünf Euro.', amount: 19.9, confirm: true };
const book = (t: string, x: any = {}) => call('POST', '/biz-ads', t, { ...AD, ...x }), staff = (id: string, action: string, b: any = {}, t = admin) => call('POST', `/staff/biz-ads/${id}/${action}`, t, b);
const last = (uid: string) => one('SELECT * FROM business_ads WHERE owner_id = ? ORDER BY created_at DESC, rowid DESC', uid)!;
const noteOf = (uid: string) => one('SELECT title FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC', uid)!.title;
const blumen = await shop('Blumen Test'), kunde = await account('customer');

test('bestellen: nur mit geprüfter Webseite, bestätigtem Preis und erlaubtem Inhalt', async () => {
  const neu = await account('shop'); assert.equal((await book(neu.token)).body.error, 'no_site'); assert.equal((await book(kunde.token)).body.error, 'no_site'); assert.equal((await call('POST', '/biz-ads', undefined, AD)).status, 401);
  for (const x of [{ confirm: false }, { amount: 1 }]) assert.equal((await book(blumen.token, x)).body.error, 'confirm');
  assert.equal((await book(blumen.token, { place: 'egal' })).status, 400); assert.equal((await book(blumen.token, { title: 'Pistole günstig' })).body.error, 'prohibited'); assert.equal((await book(blumen.token, { title: 'x'.repeat(51) })).status, 400);
  assert.equal((await book(blumen.token, { imageId: 'fremd' })).status, 400);
  assert.equal((await book(blumen.token, { size: 'riesig' })).status, 400); assert.equal((await book(blumen.token, { size: 'large' })).body.error, 'photo'); assert.equal((await book(blumen.token, { size: 'small' })).body.error, 'confirm'); // eigener Preis je Größe
  assert.equal((await book(blumen.token, { size: 'small', amount: 9.9, text: 'x'.repeat(46) })).status, 400); // klein: wenig Text
  const r = await book(blumen.token); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.ads[0].status, 'review'); assert.equal(r.body.ads[0].pay, null); // Bankdaten erst nach der Freigabe
  assert.equal((await book(blumen.token)).body.error, 'running');
});

test('Freigabe → Zahlung → läuft: erst dann für Kunden sichtbar, mit Rechnung und ehrlicher Zählung', async () => {
  const a = last(blumen.id), show = async (t = kunde.token) => (await call('GET', '/ads/home', t)).body.ad;
  assert.equal((await staff(a.id, 'accept', {}, support)).status, 403); assert.equal((await staff(a.id, 'paid')).status, 409); // nie ohne Freigabe
  assert.equal((await staff(a.id, 'accept')).status, 200); assert.equal(noteOf(blumen.id), 'Deine Anzeige ist freigegeben'); assert.equal(await show(), null);
  const mine = (await call('GET', '/biz-ads', blumen.token)).body.ads[0]; assert.match(mine.pay.iban, /^DE89/); assert.match(mine.pay.code, /^ANZ-/);
  assert.equal((await staff(a.id, 'paid')).status, 200); assert.equal((await staff(a.id, 'paid')).status, 409); // nicht doppelt
  const ad = await show(); assert.equal(ad.title, AD.title); assert.equal(ad.name, 'Blumen Test'); assert.ok(ad.slug);
  await show(); await show(blumen.token); for (let i = 0; i < 3; i++) await call('POST', `/ads/${a.id}/tap`, kunde.token);
  const r = last(blumen.id); assert.deepEqual([r.seen, r.taps, r.status], [1, 1, 'running']); assert.equal(r.ends_at - r.starts_at, AD_DAYS * DAY); assert.equal((await call('GET', '/ads/community', kunde.token)).body.ad, null);
  const inv = (await call('GET', `/biz-ads/invoices/${a.id}`, blumen.token)).body; assert.match(inv.number, /^RE-\d{4}-0001$/); assert.equal(inv.amount, 19.9); assert.equal(inv.label, 'Anzeige „Startseite“ (mittel), 7 Tage'); assert.equal(inv.buyer.name, 'Blumen Test e. K.'); assert.match(inv.buyer.address, /Musterweg 1, 64283/);
  assert.equal((await call('GET', `/biz-ads/invoices/${a.id}`, kunde.token)).status, 404);
  // Seite ausgeblendet → Anzeige verschwindet mit
  run('UPDATE local_sites SET hidden_at = ? WHERE owner_id = ?', now(), blumen.id); assert.equal(await show(), null); run('UPDATE local_sites SET hidden_at = NULL WHERE owner_id = ?', blumen.id);
  config.ads = false; assert.equal(await show(), null); assert.equal((await book(blumen.token)).status, 404); config.ads = true;
});

test('höchstens vier je Platz, stündlicher Wechsel, danach ausgebucht', async () => {
  const shops = []; for (let i = 0; i < 3; i++) { const s = await shop(`Laden ${i}`); shops.push(s); assert.equal((await book(s.token)).status, 200); const a = last(s.id); await staff(a.id, 'accept'); assert.equal((await staff(a.id, 'paid')).status, 200); }
  const five = await shop('Laden 5'), r = await book(five.token); assert.equal(r.body.error, 'full'); assert.ok((await call('GET', '/biz-ads', five.token)).body.places[0].fullUntil > now());
  assert.equal((await book(five.token, { place: 'community', size: 'small', amount: 7.9, text: 'Zehn Stück für fünf Euro.' })).status, 200);
  const t = now(), seen = [0, 1, 2, 3].map(h => currentAd('home', t + h * 3600_000)!.owner_id); assert.equal(new Set(seen).size, 4);
  const nos = all('SELECT invoice_no FROM business_ads WHERE invoice_no IS NOT NULL ORDER BY invoice_no').map(x => Number(x.invoice_no.slice(-4))); assert.deepEqual(nos, [1, 2, 3, 4]); // lückenlos
  // ablehnen, zurückziehen, Zahlungsfrist
  const a = last(five.id); assert.equal((await staff(a.id, 'reject', { reason: 'x' })).status, 400); assert.equal((await staff(a.id, 'reject', { reason: 'Bitte ein anderes Bild' })).status, 200); assert.equal(last(five.id).status, 'rejected');
  await book(five.token, { place: 'community', amount: 14.9 }); const b = last(five.id); assert.equal((await call('POST', `/biz-ads/${b.id}/cancel`, kunde.token)).status, 404); assert.equal((await call('POST', `/biz-ads/${b.id}/cancel`, five.token)).status, 200);
  await book(five.token, { place: 'community', amount: 14.9 }); const c = last(five.id); await staff(c.id, 'accept'); adsTick(now() + 8 * DAY); assert.equal(one('SELECT status FROM business_ads WHERE id = ?', c.id)!.status, 'cancelled');
  assert.equal(last(blumen.id).status, 'ended'); assert.equal((await call('POST', `/biz-ads/${last(blumen.id).id}/cancel`, blumen.token)).status, 409);
  assert.equal((await book(five.token, { place: 'market', amount: 14.9 })).status, 200); // dritter Platz: Marktplatz
});

test('Abo und Anzeige teilen sich die Rechnungsnummern; Auskunft und Löschung', async () => {
  const { writeInvoice } = await import('../src/planorders.ts'), { berlinDate } = await import('../src/domain.ts'); run(`INSERT INTO shop_plan_orders (id, code, shop_id, user_id, plan, interval, kind, amount_cents, status, created_at, due_at, invoice_no) VALUES ('x','ABO-X','s','u','plus','month','new',100,'paid',1,1,?)`, `RE-${berlinDate().slice(0, 4)}-0009`);
  assert.match(writeInvoice({ code: 'c', label: 'l', amount: 100, credit: 0, from: 1, to: 2, buyer: { name: '', address: '' } }).number, /-0010$/);
  assert.equal(JSON.parse(JSON.stringify(exportUserData(blumen.id))).anzeigen.length, 1);
  assert.equal((await call('DELETE', '/me', blumen.token)).status, 200);
  const r = last(blumen.id); assert.equal(r.title, ''); assert.equal(r.hidden, 1); assert.ok(r.invoice); // Rechnung bleibt, Text nicht
});
