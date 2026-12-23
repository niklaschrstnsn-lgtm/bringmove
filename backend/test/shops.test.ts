/* Laden-Profile (shops.ts): nur mit freigegebenem Händlerprofil sichtbar, Artikel, Folgen, Neuigkeiten, Bewertungen, Konsole, Kontolöschung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { openState } = await import('../src/shops.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
async function user(first: string, confirmed = true) {
  const r = await call('POST', '/auth/register', undefined, { role: 'customer', email: `laden${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${4000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); if (confirmed) { confirmContact(r.body.user.id); run('UPDATE users SET phone_verified = 1 WHERE id = ?', r.body.user.id); }
  return { token: r.body.token as string, id: r.body.user.id as string };
}
const profile = { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true };
const HOURS = { mo: [['09:00', '13:00'], ['14:00', '18:00']], sa: [['10:00', '14:00']] };
const base = { name: 'Blumen Test', category: 'blumen', about: 'Frische Sträuße.', hours: HOURS, delivery: true };
async function shop() {
  const o = await user('Berta');
  assert.equal((await call('PUT', '/shop/mine', o.token, base)).body.error, 'business_required');
  await call('PUT', '/market/business', o.token, profile);
  const r = await call('PUT', '/shop/mine', o.token, base); assert.equal(r.status, 200, JSON.stringify(r.body));
  return { ...o, sid: r.body.shop.id as string };
}
const approve = (uid: string) => run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, uid);
createStaff({ email: 'laden-mod@test.de', password: 'Moderation!Test1', firstName: 'Mod', lastName: 'Test', role: 'support' });
const staff = (await call('POST', '/staff/login', undefined, { email: 'laden-mod@test.de', password: 'Moderation!Test1' })).body.token as string;

test('Laden ist erst nach der Freigabe des Händlerprofils sichtbar und verschwindet wieder ohne', async () => {
  const o = await shop();
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404);
  assert.equal((await call('GET', `/shops/${o.sid}`, o.token)).status, 200, 'Vorschau für den eigenen Laden');
  grant(o.sid); assert.equal((await call('POST', '/shop/posts', o.token, { text: 'Zu früh dran' })).body.error, 'not_visible');
  approve(o.id);
  const pub = (await call('GET', `/shops/${o.sid}`)).body;
  assert.equal(pub.name, 'Blumen Test'); assert.equal(pub.businessInfo.street, 'Musterweg 1'); assert.equal(pub.rating, null);
  assert.ok((await call('GET', '/shops?zip=64283')).body.shops.some((s: any) => s.id === o.sid && s.km === 0));
  assert.equal((await call('GET', '/shops?cat=mode')).body.shops.length, 0);
  run(`UPDATE business_sellers SET status = 'pending' WHERE user_id = ?`, o.id);
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404, 'geänderte Pflichtangaben: erst wieder nach der Prüfung');
  approve(o.id); await call('PUT', '/shop/mine', o.token, { ...base, published: false });
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404);
});

test('Artikel: Preis, Grenze, Kontaktdaten, fremde Fotos und fremde Artikel', async () => {
  const o = await shop(), x = await shop(); approve(o.id);
  let r = await call('POST', '/shop/articles', o.token, { name: 'Rosenstrauß', price: '24,90', group: 'Sträuße' });
  assert.equal(r.body.shop.articles[0].price, 24.9);
  const aid = r.body.shop.articles[0].id;
  assert.equal((await call('POST', '/shop/articles', o.token, { name: 'Anruf', description: 'Ruf an: 0151 23456789' })).body.error, 'contact_blocked');
  assert.equal((await call('POST', '/shop/articles', o.token, { name: 'Falsch', price: '-3' })).body.error, 'price');
  assert.equal((await call('POST', '/shop/articles', o.token, { name: 'Fremdes Foto', imageId: 'up_gibtsnicht' })).body.error, 'photos');
  run(`INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES ('up_privat', ?, 'private/ausweis.jpg', 'image/jpeg', 1)`, o.id);
  assert.equal((await call('POST', '/shop/articles', o.token, { name: 'Ausweisfoto', imageId: 'up_privat' })).body.error, 'photos', 'Prüfunterlagen nie öffentlich');
  assert.equal((await call('PUT', `/shop/articles/${aid}`, x.token, { name: 'Geklaut' })).status, 404);
  assert.equal((await call('DELETE', `/shop/articles/${aid}`, x.token)).status, 404);
  r = await call('PUT', `/shop/articles/${aid}`, o.token, { name: 'Rosenstrauß groß', available: false });
  assert.deepEqual([r.body.shop.articles[0].price, r.body.shop.articles[0].available], [null, false]);
  for (let i = 1; i < 10; i++) assert.equal((await call('POST', '/shop/articles', o.token, { name: `Artikel ${i}`, price: i })).status, 200);
  assert.equal((await call('POST', '/shop/articles', o.token, { name: 'Zu viel' })).body.error, 'article_limit');
  assert.ok((await call('GET', '/shops?q=rosenstr')).body.shops.some((s: any) => s.id === o.sid), 'Suche findet Artikel');
});

/** Testzeitraum direkt eintragen */
const grant = (sid: string, plan = 'plus') => run(`INSERT OR REPLACE INTO shop_subscriptions (shop_id, plan, interval, started_at, ends_at, updated_at) VALUES (?,?,'grant',1,?,1)`, sid, plan, Date.now() + 9e8);

test('Folgen und Neuigkeiten: Mitteilung nur an Follower, höchstens vier in 30 Tagen', async () => {
  const o = await shop(), k = await user('Kim'), z = await user('Zoe'); approve(o.id);
  assert.equal((await call('POST', '/shop/posts', o.token, { text: 'Ohne Plus geht das nicht.' })).body.error, 'plan_required');
  grant(o.sid);
  assert.equal((await call('POST', `/shops/${o.sid}/follow`, o.token, {})).body.error, 'own_shop');
  assert.equal((await call('POST', `/shops/${o.sid}/follow`)).status, 401);
  await call('POST', `/shops/${o.sid}/follow`, k.token, {});
  const f = (await call('POST', `/shops/${o.sid}/follow`, k.token, {})).body;
  assert.deepEqual([f.followers, f.following], [1, true]);
  assert.equal((await call('GET', '/shops?following=1', k.token)).body.shops.length, 1);
  const p = await call('POST', '/shop/posts', o.token, { text: 'Heute frische Tulpen da.' });
  assert.equal(p.body.postsLeft, 3);
  const news = (uid: string) => all(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'shop'`, uid).length;
  assert.deepEqual([news(k.id), news(z.id)], [1, 0]);
  await call('DELETE', `/shop/posts/${p.body.shop.posts[0].id}`, o.token);
  for (let i = 0; i < 3; i++) await call('POST', '/shop/posts', o.token, { text: `Neuigkeit ${i}` });
  assert.equal((await call('POST', '/shop/posts', o.token, { text: 'Noch eine' })).body.error, 'post_limit', 'Löschen gibt keine neue frei');
  assert.equal((await call('POST', `/shops/${o.sid}/follow`, k.token, { follow: false })).body.followers, 0);
});

test('Bewertungen: einmal je Konto, nicht der eigene Laden, Antwort, Melden, Ausblenden', async () => {
  const o = await shop(), k = await user('Kim'), u = await user('Uwe', false); approve(o.id);
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, o.token, { stars: 5 })).body.error, 'own_shop');
  assert.notEqual((await call('PUT', `/shops/${o.sid}/review`, u.token, { stars: 5 })).status, 200, 'nur bestätigte Konten');
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 6 })).body.error, 'stars');
  await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 5, comment: 'Sehr nett.' });
  let s = (await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 4, comment: 'Nett, aber voll.' })).body;
  assert.deepEqual([s.rating, s.ratingCount, s.reviews[0].mine, s.reviews[0].name], [4, 1, true, 'Kim T.']);
  const rid = s.reviews[0].id;
  assert.equal((await call('POST', `/shop/reviews/${rid}/reply`, k.token, { reply: 'Ich bin nicht der Laden' })).status, 409);
  s = (await call('POST', `/shop/reviews/${rid}/reply`, o.token, { reply: 'Danke dir!' })).body; assert.equal(s.reviews[0].reply, 'Danke dir!');
  assert.equal((await call('POST', `/shops/${o.sid}/report`, o.token, { reviewId: rid, details: 'Das stimmt nicht.' })).status, 200);
  assert.ok((await call('GET', '/staff/market/user-reports', staff)).body.some((r: any) => JSON.stringify(r).includes(rid)));
  assert.equal((await call('POST', `/staff/shops/reviews/${rid}/visibility`, k.token, {})).status, 403);
  assert.equal((await call('POST', `/staff/shops/reviews/${rid}/visibility`, staff, { hidden: true })).status, 200);
  s = (await call('GET', `/shops/${o.sid}`)).body; assert.deepEqual([s.rating, s.reviews.length], [null, 0]);
  assert.equal((await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 1 })).body.error, 'review_hidden');
  await call('POST', `/staff/shops/${o.sid}/visibility`, staff, { hidden: true, reason: 'Falsche Angaben' });
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404);
  assert.equal((await call('GET', '/shop/mine', o.token)).body.hiddenByTeam, true);
});

test('Öffnungszeiten in deutscher Zeit, falsche Zeiten werden abgelehnt', async () => {
  const at = (iso: string) => openState(HOURS as any, Date.parse(iso)); // Montag, 5.1.2026
  assert.deepEqual(at('2026-01-05T09:30:00+01:00'), { open: true, label: 'Geöffnet bis 13:00 Uhr' });
  assert.equal(at('2026-01-05T13:30:00+01:00')!.label, 'Geschlossen, öffnet heute um 14:00 Uhr');
  assert.equal(at('2026-01-05T18:00:00+01:00')!.label, 'Geschlossen, öffnet Samstag um 10:00 Uhr');
  assert.equal(at('2026-07-06T09:00:00+02:00')!.open, true, 'Sommerzeit');
  assert.equal(at('2026-01-04T20:00:00+01:00')!.label, 'Geschlossen, öffnet morgen um 09:00 Uhr');
  assert.equal(openState({}), null);
  const o = await shop();
  for (const mo of [[['18:00', '09:00']], [['9', '10']], [['09:00', '13:00'], ['12:00', '18:00']]]) assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, hours: { mo } })).body.error, 'hours');
});

test('Datenauskunft enthält Laden, Kontolöschung entfernt alles', async () => {
  const o = await shop(), k = await user('Kim'); approve(o.id);
  await call('POST', '/shop/articles', o.token, { name: 'Tulpen', price: 5 });
  await call('POST', `/shops/${o.sid}/follow`, k.token, {}); await call('PUT', `/shops/${o.sid}/review`, k.token, { stars: 5 });
  const { exportUserData } = await import('../src/privacy.ts'); const { forgetShops } = await import('../src/shops.ts');
  assert.equal((exportUserData(o.id) as any).laeden.meinLaden.artikel[0].name, 'Tulpen');
  assert.equal((exportUserData(k.id) as any).laeden.bewertungen[0].laden, 'Blumen Test');
  forgetShops(o.id);
  for (const t of ['shop_articles', 'shop_follows', 'shop_reviews']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE shop_id = ?`, o.sid)!.n, 0);
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404);
});
