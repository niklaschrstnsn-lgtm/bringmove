/* Auszahlung an Verkäufer: Auszahlungskonto, Auszahlung bei Abschluss, wartende Beträge, Erstattung,
 * Konto löschen nur ohne offene Erlöse; Merkliste wird bei verkauft/gelöscht benachrichtigt */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD } = await import('./fixtures.ts');
const { run, one, id, now } = await import('../src/db.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
let n = 0;
async function user(first: string, last: string) {
  const k = ++n;
  const r = await call('POST', '/auth/register', undefined, { role: 'customer', email: `sp${k}@test.de`, password: TEST_PASSWORD, acceptTerms: true, firstName: first, lastName: last });
  const token = r.body.token as string;
  const c = await call('POST', '/me/phone/send-code', token, { phone: `0151 77${String(k).padStart(5, '0')}` }); await call('POST', '/me/phone/verify', token, { code: c.body.devCode });
  return { token, id: r.body.user.id as string };
}
const up = (uid: string) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, uid, `${u}.jpg`, 'image/jpeg', now()); return u; };
const sell = async (s: { token: string; id: string }, title: string, price: number) => (await call('POST', '/market/items', s.token, {
  title, description: 'Guter Zustand.', category: 'moebel', condition: 'good', priceType: 'fixed', price, zip: '64285', size: 'M', pickup: true, bringmove: true, imageIds: [up(s.id)] })).body;
/** Kauf über BringMove bezahlen und beidseitig abschließen */
async function buyAndComplete(s: { token: string }, b: { token: string }, itemId: string) {
  const p = (await call('POST', `/market/items/${itemId}/buy`, b.token, { handover: 'pickup', paymentMode: 'platform' })).body;
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  assert.equal((await call('POST', `/market/purchases/${p.id}/pay`, b.token, { confirm: true })).status, 200);
  await call('POST', `/market/purchases/${p.id}/complete`, s.token);
  assert.equal((await call('POST', `/market/purchases/${p.id}/received`, b.token)).body.status, 'completed');
  return p.id as string;
}
const notes = async (t: string) => (await call('GET', '/notifications', t)).body as any[];

const s = await user('Sina', 'Müller'), b = await user('Bert', 'Kauf'), w = await user('Wanda', 'Merk');

test('Auszahlungskonto: Passwort, gültige IBAN, Konto auf eigenen Namen; nur maskiert gespeichert', async () => {
  const acc = (x: any) => call('PUT', '/market/payouts/account', s.token, { holder: 'Sina Mueller', iban: 'DE89 3704 0044 0532 0130 00', password: TEST_PASSWORD, ...x });
  assert.equal((await acc({ password: 'falsch' })).body.error, 'wrong_password');
  assert.equal((await acc({ iban: 'DE89 3704 0044 0532 0130 01' })).body.error, 'iban');
  assert.equal((await acc({ holder: 'Max Fremd' })).body.error, 'holder');
  assert.equal((await call('GET', '/market/payouts', s.token)).body.account, null);
  // noch kein Konto: erst verkaufen, dann einrichten
});

test('Verkauf ohne Konto: Betrag wartet, nach dem Einrichten wird ausgezahlt; Merkliste erfährt „verkauft“', async () => {
  const it = await sell(s, 'Sessel grün', 60);
  assert.equal((await call('PUT', `/market/favorites/${it.id}`, w.token)).status, 200);
  assert.equal((await call('PUT', `/market/favorites/${it.id}`, b.token)).status, 200);
  const pid = await buyAndComplete(s, b, it.id);

  let e = (await call('GET', '/market/payouts', s.token)).body;
  assert.equal(e.totals.waiting, 60); assert.equal(e.totals.paid, 0); assert.equal(e.sales[0].state, 'waiting');
  assert.ok((await notes(s.token)).some(x => x.title === 'Auszahlungskonto einrichten' && /60,00 €/.test(x.body)));
  assert.ok((await notes(w.token)).some(x => x.title === 'Gemerkter Artikel verkauft' && /Sessel grün/.test(x.body)), 'Merkliste benachrichtigt');
  assert.ok(!(await notes(b.token)).some(x => x.title === 'Gemerkter Artikel verkauft'), 'Käufer nicht');

  // Konto löschen geht nicht, solange Geld offen ist
  assert.equal((await call('DELETE', '/me', s.token)).body.error, 'open_sales');

  const r = (await call('PUT', '/market/payouts/account', s.token, { holder: 'Sina Müller', iban: 'DE89 3704 0044 0532 0130 00', password: TEST_PASSWORD })).body;
  assert.equal(r.account.status, 'active'); assert.equal(r.account.iban, 'DE89 •••• •••• 3000'); assert.equal(r.paidOut, 1);
  assert.equal(JSON.stringify(one('SELECT * FROM payee_accounts WHERE user_id = ?', s.id)).includes('370400440532013000'), false, 'volle IBAN nicht gespeichert');
  e = (await call('GET', '/market/payouts', s.token)).body;
  assert.equal(e.totals.waiting, 0); assert.equal(e.totals.paid, 60); assert.equal(e.sales[0].state, 'paid'); assert.ok(e.sales[0].paidOutAt);
  const pv = (await call('GET', `/market/purchases/${pid}`, s.token)).body;
  assert.equal(pv.payment.payout.status, 'paid'); assert.equal(pv.payment.payout.account, 'DE89 •••• •••• 3000');
  assert.ok(pv.history.some((h: any) => /An den Verkäufer ausgezahlt: 60,00 €/.test(h.text)));
  assert.ok((await notes(s.token)).some(x => x.title === 'Geld ist unterwegs'));
  // nicht doppelt
  assert.equal((await call('PUT', '/market/payouts/account', s.token, { holder: 'Sina Müller', iban: 'DE89 3704 0044 0532 0130 00', password: TEST_PASSWORD })).body.paidOut, 0);
});

test('Mit Konto: Auszahlung sofort bei Abschluss, vorher zurückgehalten; Storno wird erstattet statt ausgezahlt', async () => {
  const it = await sell(s, 'Stehlampe', 25);
  const pid = await buyAndComplete(s, b, it.id);
  const pv = (await call('GET', `/market/purchases/${pid}`, s.token)).body;
  assert.equal(pv.payment.payout.status, 'paid');

  const it2 = await sell(s, 'Beistelltisch', 30);
  const p = (await call('POST', `/market/items/${it2.id}/buy`, b.token, { handover: 'pickup', paymentMode: 'platform' })).body;
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  await call('POST', `/market/purchases/${p.id}/pay`, b.token, { confirm: true });
  let e = (await call('GET', '/market/payouts', s.token)).body;
  assert.equal(e.sales.find((x: any) => x.purchaseId === p.id).state, 'held'); assert.equal(e.totals.held, 30);
  assert.equal((await call('DELETE', '/me', s.token)).body.error, 'open_sales', 'zurückgehaltenes Geld blockiert die Löschung');
  assert.equal((await call('POST', `/market/purchases/${p.id}/cancel`, b.token, { reason: 'Doch nicht' })).status, 200);
  e = (await call('GET', '/market/payouts', s.token)).body;
  assert.equal(e.sales.find((x: any) => x.purchaseId === p.id).state, 'refunded'); assert.equal(e.totals.held, 0);
  assert.equal(e.totals.paid, 85);
});

test('Gelöschtes Inserat: Merkliste erfährt „nicht mehr verfügbar“', async () => {
  const it = await sell(s, 'Regal weiß', 15);
  await call('PUT', `/market/favorites/${it.id}`, w.token);
  assert.equal((await call('DELETE', `/market/items/${it.id}`, s.token)).status, 200);
  assert.ok((await notes(w.token)).some(x => x.title === 'Gemerkter Artikel nicht mehr verfügbar' && /Regal weiß/.test(x.body)));
  // ohne offene Erlöse darf das Konto gelöscht werden; Auszahlungskonto wird entfernt
  assert.equal((await call('DELETE', '/me', s.token)).status, 200);
  assert.equal(one('SELECT 1 FROM payee_accounts WHERE user_id = ?', s.id), undefined);
});

test('Preis gesenkt: Merkliste wird benachrichtigt (einmal am Tag), Preiserhöhung nicht', async () => {
  const v = await user('Vera', 'Senk');
  const it = await sell(v, 'Wandregal Buche', 50);
  await call('PUT', `/market/favorites/${it.id}`, w.token);
  const drops = async () => (await notes(w.token)).filter(x => x.title === 'Preis gesenkt' && /Wandregal Buche/.test(x.body));
  assert.equal((await call('PATCH', `/market/items/${it.id}`, v.token, { price: 60 })).status, 200);
  assert.equal((await drops()).length, 0, 'Erhöhung meldet nichts');
  assert.equal((await call('PATCH', `/market/items/${it.id}`, v.token, { price: 45 })).status, 200);
  const d = await drops();
  assert.equal(d.length, 1); assert.match(d[0].body, /jetzt 45,00 € statt 60,00 €/);
  await call('PATCH', `/market/items/${it.id}`, v.token, { price: 40 });
  assert.equal((await drops()).length, 1, 'höchstens einmal am Tag');
});
