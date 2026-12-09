/* Kaufablauf nach dem Verkauf: Zahlungsfrist (Erinnerung, Storno), Erinnerung vor dem automatischen Abschluss,
 * Teilerstattung im Streitfall, Kaufbeleg für Käufer und Verkäufer */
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
const { marketTick, PAY_HOURS, CONFIRM_DAYS } = await import('../src/market.ts');
const { createStaff } = await import('../src/staff.ts');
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




createStaff({ email: 'mod@pf.de', password: TEST_PASSWORD, firstName: 'Mo', lastName: 'Derator', role: 'support' });
const staff = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const H = 3600_000, D = 24 * H;
const s = await user('Sina', 'Verk'), b = await user('Bert', 'Kauf');
const request = async (itemId: string, mode = 'platform') => {
  const p = (await call('POST', `/market/items/${itemId}/buy`, b.token, { handover: 'pickup', paymentMode: mode, acceptPrivate: true })).body;
  assert.equal((await call('POST', `/market/purchases/${p.id}/accept`, s.token)).status, 200);
  return p.id as string;
};

test('Zahlungsfrist: Erinnerung nach der Hälfte, danach Storno ohne Abbuchung, Artikel wieder frei', async () => {
  const it = await sell(s, 'Kommode', 40);
  const pid = await request(it.id);
  let pv = (await call('GET', `/market/purchases/${pid}`, b.token)).body;
  assert.equal(pv.mustPay, true); assert.ok(pv.payUntil > now() + (PAY_HOURS - 1) * H);
  run('UPDATE purchases SET accepted_at = ? WHERE id = ?', now() - (PAY_HOURS / 2 + 1) * H, pid); marketTick(true);
  assert.ok((await notes(b.token)).some(x => x.title === 'Bitte bezahle deinen Kauf' && /Kommode/.test(x.body)));
  marketTick(true);
  assert.equal((await notes(b.token)).filter(x => x.title === 'Bitte bezahle deinen Kauf').length, 1, 'nur einmal erinnern');
  run('UPDATE purchases SET accepted_at = ? WHERE id = ?', now() - (PAY_HOURS + 1) * H, pid); marketTick(true);
  pv = (await call('GET', `/market/purchases/${pid}`, b.token)).body;
  assert.equal(pv.status, 'cancelled'); assert.equal(pv.cancelReason, 'Nicht rechtzeitig bezahlt'); assert.equal(pv.payment.status, null);
  assert.equal(one('SELECT status FROM items WHERE id = ?', it.id)!.status, 'active');
  assert.ok((await notes(s.token)).some(x => x.title === 'Käufer hat nicht bezahlt'));
  // private Zahlung hat keine Zahlungsfrist
  const pid2 = await request(it.id, 'private');
  run('UPDATE purchases SET accepted_at = ? WHERE id = ?', now() - (PAY_HOURS + 1) * H, pid2); marketTick(true);
  assert.equal((await call('GET', `/market/purchases/${pid2}`, b.token)).body.status, 'accepted');
  await call('POST', `/market/purchases/${pid2}/cancel`, b.token, {});
});

test('Bezahlt, Verkäufer bestätigt: Käufer wird einen Tag vor dem automatischen Abschluss erinnert', async () => {
  const it = await sell(s, 'Spiegel', 30);
  const pid = await request(it.id);
  await call('POST', `/market/purchases/${pid}/pay`, b.token, { confirm: true });
  await call('POST', `/market/purchases/${pid}/complete`, s.token);
  run('UPDATE purchases SET seller_confirmed_at = ? WHERE id = ?', now() - (CONFIRM_DAYS - 1) * D - H, pid); marketTick(true);
  const r = (await notes(b.token)).filter(x => x.title === 'Hast du den Artikel erhalten?' && /Spiegel/.test(x.body));
  assert.ok(r.some(x => /melde jetzt ein Problem/.test(x.body) && /Geld geht an den Verkäufer/.test(x.body)), 'Erinnerung vor Ablauf');
  marketTick(true);
  assert.equal((await notes(b.token)).filter(x => /melde jetzt ein Problem/.test(x.body) && /Spiegel/.test(x.body)).length, 1, 'nur einmal');
  assert.equal((await call('GET', `/market/purchases/${pid}`, b.token)).body.status, 'accepted');
  run('UPDATE purchases SET seller_confirmed_at = ? WHERE id = ?', now() - CONFIRM_DAYS * D - H, pid); marketTick(true);
  assert.equal((await call('GET', `/market/purchases/${pid}`, b.token)).body.status, 'completed');
});

test('Streitfall: Teilerstattung – Käufer bekommt einen Teil zurück, Verkäufer den Rest; Kaufbeleg für beide', async () => {
  const it = await sell(s, 'Regal mit Kratzer', 80);
  const pid = await request(it.id);
  assert.equal((await call('GET', `/market/purchases/${pid}/receipt`, b.token)).status, 404, 'vor der Zahlung kein Beleg');
  await call('POST', `/market/purchases/${pid}/pay`, b.token, { confirm: true });
  await call('POST', `/market/purchases/${pid}/problem`, b.token, { reason: 'Größerer Kratzer als beschrieben.' });
  const mod = await staff('mod@pf.de');
  const resolve = (x: any) => call('POST', `/staff/market/purchases/${pid}/resolve`, mod, { outcome: 'partial', note: 'Kratzer nicht erwähnt.', ...x });
  assert.equal((await resolve({ refund: '80' })).status, 400, 'nicht alles – dafür gibt es Stornieren');
  assert.equal((await resolve({ refund: '0' })).status, 400);
  assert.equal((await resolve({ refund: '15,50' })).status, 200);
  const pb = (await call('GET', `/market/purchases/${pid}`, b.token)).body;
  assert.equal(pb.status, 'completed');
  assert.ok(pb.payment.lines.some((l: any) => l.kind === 'partial_refund' && l.amount === -15.5));
  assert.ok(Math.abs(pb.payment.total - (80 + 4 - 15.5)) < 0.001, `Summe ${pb.payment.total}`);
  const ps = (await call('GET', `/market/purchases/${pid}`, s.token)).body;
  assert.equal(ps.payment.payout.amount, 64.5);
  assert.ok(ps.history.some((h: any) => /Teilerstattung an den Käufer: 15,50 €/.test(h.text)));
  assert.ok(ps.history.some((h: any) => /Auszahlung an den Verkäufer freigegeben: 64,50 €/.test(h.text)));
  // Auszahlungskonto einrichten → genau 64,50 € werden überwiesen
  await call('PUT', '/market/payouts/account', s.token, { holder: 'Sina Verk', iban: 'DE89 3704 0044 0532 0130 00', password: TEST_PASSWORD });
  const e = (await call('GET', '/market/payouts', s.token)).body;
  assert.equal(e.sales.find((x: any) => x.purchaseId === pid).amount, 64.5);
  assert.ok((await notes(b.token)).some(x => x.title === 'Teilerstattung vom Team' && /15,50 €/.test(x.body)));

  const rb = (await call('GET', `/market/purchases/${pid}/receipt`, b.token)).body;
  assert.match(rb.number, /^BM-K-\d{4}-/); assert.equal(rb.role, 'buyer'); assert.equal(rb.seller, 'Sina Verk'); assert.equal(rb.buyer, 'Bert Kauf');
  assert.deepEqual(rb.lines.map((l: any) => l.label), ['Artikel', 'Servicegebühr BringMove', 'Teilerstattung']);
  assert.ok(Math.abs(rb.total - 68.5) < 0.001); assert.equal(rb.test, true);
  const rs = (await call('GET', `/market/purchases/${pid}/receipt`, s.token)).body;
  assert.deepEqual(rs.lines.map((l: any) => l.label), ['Artikel', 'Teilerstattung'], 'Verkäufer sieht keine Käufergebühr');
  assert.equal(rs.paidOut.amount, 64.5);
  const x = await user('Xaver', 'Fremd');
  assert.equal((await call('GET', `/market/purchases/${pid}/receipt`, x.token)).status, 404, 'Fremde sehen keinen Beleg');
});

test('Teilerstattung nur bei Plattformzahlung; private Käufe bekommen nach Abschluss einen Beleg ohne Gebühr', async () => {
  const it = await sell(s, 'Hocker', 10);
  const pid = await request(it.id, 'private');
  await call('POST', `/market/purchases/${pid}/problem`, b.token, { reason: 'Hocker wackelt sehr.' });
  const mod = await staff('mod@pf.de');
  assert.equal((await call('POST', `/staff/market/purchases/${pid}/resolve`, mod, { outcome: 'partial', refund: '2', note: 'Wackelt.' })).status, 409);
  assert.equal((await call('POST', `/staff/market/purchases/${pid}/resolve`, mod, { outcome: 'complete', note: 'Übergabe erfolgt.' })).status, 200);
  const r = (await call('GET', `/market/purchases/${pid}/receipt`, b.token)).body;
  assert.equal(r.payment, 'Privat zwischen Käufer und Verkäufer'); assert.deepEqual(r.lines, [{ label: 'Artikel', amount: 10 }]); assert.equal(r.total, 10);
});
