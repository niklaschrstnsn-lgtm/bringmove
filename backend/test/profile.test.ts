/* Profil: „Über mich“ (alle Konten) und Vertrauens-Merkmale im Marktplatz (profile.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { TEST_PASSWORD } = await import('./fixtures.ts');
const { run, id, now } = await import('../src/db.ts');
const { replyLabel } = await import('../src/profile.ts');
const app = await buildApp();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
let n = 0;
async function user(first: string, role = 'customer') {
  const k = ++n;
  const r = await call('POST', '/auth/register', undefined, { role, email: `pr${k}@test.de`, password: TEST_PASSWORD, acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 88${String(k).padStart(5, '0')}` });
  const token = r.body.token as string;
  const c = await call('POST', '/me/phone/send-code', token, { phone: `0151 88${String(k).padStart(5, '0')}` }); await call('POST', '/me/phone/verify', token, { code: c.body.devCode });
  return { token, id: r.body.user.id as string };
}
const up = (uid: string) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, uid, `${u}.jpg`, 'image/jpeg', now()); return u; };
const sell = async (s: { token: string; id: string }, title: string) => (await call('POST', '/market/items', s.token, {
  title, description: 'Guter Zustand.', category: 'moebel', condition: 'good', priceType: 'fixed', price: 20, zip: '64285', size: 'M', pickup: true, bringmove: true, imageIds: [up(s.id)] })).body;

test('Über mich: speichern, Länge, keine Kontaktdaten, löschen; für Kunden und Fahrer', async () => {
  const k = await user('Kira');
  const r = await call('PUT', '/me/bio', k.token, { bio: '  Ich verkaufe Sachen aus unserem Haushalt.  ' });
  assert.equal(r.status, 200); assert.equal(r.body.bio, 'Ich verkaufe Sachen aus unserem Haushalt.');
  assert.equal((await call('PUT', '/me/bio', k.token, { bio: 'x'.repeat(401) })).body.error, 'bio');
  const c = await call('PUT', '/me/bio', k.token, { bio: 'Ruf an: 0151 12345678' });
  assert.equal(c.status, 400); assert.match(c.body.message, /Telefonnummer/);
  assert.equal((await call('PUT', '/me/bio', k.token, { bio: '' })).body.bio, null);
  const f = await user('Fritz', 'driver');
  assert.equal((await call('PUT', '/me/bio', f.token, { bio: 'Ich fahre seit 10 Jahren Transporter.' })).body.bio, 'Ich fahre seit 10 Jahren Transporter.');
  assert.equal((await call('PUT', '/me/bio', undefined, { bio: 'x' })).status, 401);
});

test('Verkäuferprofil: Über mich, Aktiv seit, Anzeigen online, Antwortzeit, Freundlich, Zuverlässig, Zufriedenheit', async () => {
  const s = await user('Sina'); const buyers = [await user('Bea'), await user('Ben'), await user('Bob')];
  await call('PUT', '/me/bio', s.token, { bio: 'Nichtraucherhaushalt.' });
  const items = [await sell(s, 'Regal'), await sell(s, 'Lampe'), await sell(s, 'Tisch'), await sell(s, 'Stuhl')];
  const raw = await call('GET', `/market/sellers/${s.id}`); assert.equal(raw.status, 200, JSON.stringify(raw.body) + JSON.stringify(items[0]));
  let p = raw.body.seller;
  assert.equal(p.bio, 'Nichtraucherhaushalt.'); assert.equal(p.activeItems, 4); assert.ok(p.memberSince > 0);
  assert.equal(p.satisfaction, null); assert.equal(p.friendly, false); assert.equal(p.reliable, false); assert.equal(p.replyLabel, null);

  // Antwortzeit: zwei Chats, Antwort nach 20 bzw. 40 Minuten
  const t0 = now() - 3 * 3600_000;
  for (const [k, wait] of [[0, 20], [1, 40]] as const) {
    const thread = `item:${items[k].id}:${buyers[k].id}`;
    run('INSERT INTO item_threads (thread, item_id, buyer_id, seller_id, created_at, last_at) VALUES (?,?,?,?,?,?)', thread, items[k].id, buyers[k].id, s.id, t0, t0);
    run('INSERT INTO messages (id, thread, sender_id, body, created_at) VALUES (?,?,?,?,?)', id('m'), thread, buyers[k].id, 'Noch da?', t0);
    run('INSERT INTO messages (id, thread, sender_id, body, created_at) VALUES (?,?,?,?,?)', id('m'), thread, s.id, 'Ja!', t0 + wait * 60_000);
  }
  // Drei abgeschlossene Verkäufe mit guten Bewertungen
  for (let k = 0; k < 3; k++) {
    const pid = id('pu');
    run(`INSERT INTO purchases (id, item_id, buyer_id, seller_id, price_cents, handover, status, created_at, completed_at) VALUES (?,?,?,?,?,?,?,?,?)`, pid, items[k].id, buyers[k].id, s.id, 2000, 'pickup', 'completed', t0, t0);
    run(`INSERT INTO purchase_ratings (purchase_id, from_id, to_id, role, stars, created_at) VALUES (?,?,?,?,?,?)`, pid, buyers[k].id, s.id, 'buyer', 5, t0);
  }
  p = (await call('GET', `/market/sellers/${s.id}`)).body.seller;
  assert.equal(p.replyMinutes, 20); assert.equal(p.replyLabel, 'Antwortet meist innerhalb einer Stunde');
  assert.equal(p.satisfaction, 'top'); assert.equal(p.friendly, true); assert.equal(p.reliable, true);
  // Auch im Inserat sichtbar
  const item = (await call('GET', `/market/items/${items[3].id}`)).body;
  assert.equal(item.seller.bio, 'Nichtraucherhaushalt.'); assert.equal(item.seller.reliable, true);
});

test('Antwortzeit-Texte', () => {
  assert.equal(replyLabel(null), null);
  assert.equal(replyLabel(45), 'Antwortet meist innerhalb einer Stunde');
  assert.equal(replyLabel(180), 'Antwortet meist innerhalb weniger Stunden');
  assert.equal(replyLabel(600), 'Antwortet meist innerhalb eines Tages');
  assert.equal(replyLabel(3000), null);
});

test('Fahrerprofil zeigt Über mich und Profilbild', async () => {
  const f = await user('Fynn', 'driver');
  await call('PUT', '/me/bio', f.token, { bio: 'Pünktlich und vorsichtig.' });
  const { driverPublic } = await import('../src/orders.ts');
  run(`INSERT INTO drivers (user_id) VALUES (?) ON CONFLICT DO NOTHING`, f.id);
  const d = driverPublic(f.id)!;
  assert.equal(d.bio, 'Pünktlich und vorsichtig.'); assert.equal(d.avatarUrl, null); assert.ok(d.memberSince);
});
