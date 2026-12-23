// Läden (shops.ts): Ladenprofil, Katalog, Folgen, Bewertungen, Datenauskunft, Live-Betrieb aus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { run, one, all, id, now } = await import('../src/db.ts');
const { createTestAccounts, testAccountId, TEST_PASSWORD, TEST_ACCOUNTS } = await import('./fixtures.ts');
const { openNow } = await import('../src/shops.ts');
const { clearHits } = await import('../src/ratelimit.ts');

const app = await buildApp();
createTestAccounts();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
const login = async (email: string) => { const r = await call('POST', '/auth/login', undefined, { email, password: TEST_PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token as string; };
const upload = (uid: string) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, uid, `${u}.jpg`, 'image/jpeg', now()); return u; };

const HOURS = { mo: { open: '09:00', close: '18:00' }, di: { open: '09:00', close: '18:00' }, sa: { open: '10:00', close: '14:00' } };

test('Laden anlegen, Katalog, Folgen, Bewertung, Löschen', async () => {
  const owner = await login(TEST_ACCOUNTS[1].email), kunde = await login(TEST_ACCOUNTS[0].email);
  const ownerId = testAccountId(1), kundeId = testAccountId(0);

  // Pflichtangaben und keine Kontaktdaten im Text
  assert.equal((await call('PUT', '/me/shop', owner, { name: '', category: 'flowers', zip: '64283', street: 'Luisenplatz 1' })).status, 400);
  assert.equal((await call('PUT', '/me/shop', owner, { name: 'Blumen Test', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', description: 'Ruf an: 0151 12345678' })).body.error, 'contact_blocked');
  assert.equal((await call('PUT', '/me/shop', owner, { name: 'Blumen Test', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', hours: { mo: { open: '18:00', close: '09:00' } } })).body.error, 'hours');
  assert.equal((await call('PUT', '/me/shop', owner, { name: 'Blumen Test', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', logoId: upload(kundeId) })).body.error, 'photos'); // fremdes Foto

  const logo = upload(ownerId);
  const created = await call('PUT', '/me/shop', owner, { name: 'Blumen Test', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', description: 'Frische Sträuße jeden Tag.', hours: HOURS, logoId: logo, website: 'https://example.org' });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const sid = created.body.shop.id;
  assert.match(created.body.shop.city, /^Darmstadt/);
  assert.ok(created.body.shop.logoUrl);
  // ein Laden je Konto: erneutes Speichern ändert
  assert.equal((await call('PUT', '/me/shop', owner, { name: 'Blumen Test 2', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', hours: HOURS })).body.shop.id, sid);

  // Katalog: Artikel mit Preis und „Preis auf Anfrage“, Obergrenze gegen Missbrauch
  const p1 = await call('POST', '/me/shop/products', owner, { title: 'Rosenstrauß', price: '24,90', description: '12 rote Rosen' });
  assert.equal(p1.status, 200);
  assert.equal((await call('POST', '/me/shop/products', owner, { title: 'Hochzeitsdeko' })).status, 200); // Preis auf Anfrage
  for (let i = 0; i < 8; i++) assert.equal((await call('POST', '/me/shop/products', owner, { title: `Artikel ${i}`, price: 5 })).status, 200);
  // Fotos bleiben beim Speichern ohne Bildfelder erhalten
  assert.ok((await call('PUT', '/me/shop', owner, { name: 'Blumen Test 2', category: 'flowers', zip: '64283', street: 'Luisenplatz 1', hours: HOURS })).body.shop.logoUrl);
  assert.equal((await call('PATCH', `/me/shop/products/${p1.body.id}`, owner, { title: 'Rosenstrauß groß', price: 29.9, available: true })).status, 200);

  // Öffentlich: Liste, Detail, Nähe
  const list = await call('GET', '/shops?zip=64289');
  assert.equal(list.body.shops.length, 1);
  assert.equal(typeof list.body.shops[0].km, 'number');
  const guest = await call('GET', `/shops/${sid}`);
  assert.equal(guest.status, 200);
  assert.equal(guest.body.shop.catalog.length, 10);
  assert.equal(guest.body.shop.catalog.find((p: any) => p.title === 'Rosenstrauß groß').price, 29.9);
  assert.equal(guest.body.shop.catalog.find((p: any) => p.title === 'Hochzeitsdeko').price, null);
  assert.equal(guest.body.shop.owner, false);

  // Folgen + Neues meldet Folgenden
  assert.equal((await call('POST', `/shops/${sid}/follow`, owner)).body.error, 'own_shop');
  assert.equal((await call('POST', `/shops/${sid}/follow`, kunde)).body.followers, 1);
  assert.equal((await call('GET', '/me/follows', kunde)).body.shops[0].id, sid);
  await call('DELETE', `/me/shop/products/${p1.body.id}`, owner);
  clearHits(`shopnews:${sid}`);
  await call('POST', '/me/shop/products', owner, { title: 'Tulpen', price: 9.5 });
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'shop_news'`, kundeId));

  // Bewertung: einmal je Konto, änderbar, nicht der eigene Laden, Antwort des Ladens
  assert.equal((await call('PUT', `/shops/${sid}/review`, owner, { stars: 5 })).body.error, 'own_shop');
  assert.equal((await call('PUT', `/shops/${sid}/review`, kunde, { stars: 0 })).status, 400);
  assert.equal((await call('PUT', `/shops/${sid}/review`, kunde, { stars: 4, comment: 'Schöne Sträuße' })).body.rating.avg, 4);
  assert.equal((await call('PUT', `/shops/${sid}/review`, kunde, { stars: 5, comment: 'Noch besser' })).body.rating.count, 1);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND type = 'shop_review'`, ownerId));
  const rid = one('SELECT id FROM shop_reviews WHERE shop_id = ?', sid)!.id;
  assert.equal((await call('POST', `/me/shop/reviews/${rid}/reply`, owner, { reply: 'Danke!' })).status, 200);
  const seen = await call('GET', `/shops/${sid}`, kunde);
  assert.equal(seen.body.shop.following, true);
  assert.equal(seen.body.shop.myReview.stars, 5);
  assert.equal(seen.body.shop.reviews[0].reply, 'Danke!');
  assert.equal(seen.body.shop.reviews[0].author, 'Kunde T.');

  assert.equal((await call('GET', '/shops/meta')).body.maxProducts, 200);

  // Ausblenden: Gäste sehen den Laden nicht mehr, der Inhaber schon
  await call('POST', '/me/shop/visibility', owner, { visible: false });
  assert.equal((await call('GET', `/shops/${sid}`)).status, 404);
  assert.equal((await call('GET', `/shops/${sid}`, owner)).status, 200);
  assert.equal((await call('GET', '/shops')).body.shops.length, 0);
  await call('POST', '/me/shop/visibility', owner, { visible: true });

  // Datenauskunft
  const exp = await call('GET', '/me/export', kunde);
  assert.equal(exp.body.gefolgteLaeden.length, 1);
  assert.equal(exp.body.ladenBewertungen[0].sterne, 5);
  assert.equal((await call('GET', '/me/export', owner)).body.laden.name, 'Blumen Test 2');

  // Laden löschen entfernt Artikel, Folgen und Bewertungen
  assert.equal((await call('DELETE', '/me/shop', owner)).status, 200);
  assert.equal(all('SELECT 1 FROM shop_products').length + all('SELECT 1 FROM shop_follows').length + all('SELECT 1 FROM shop_reviews').length, 0);
});

test('Geöffnet jetzt: Zeit in Berlin', () => {
  // Mittwoch, 23.12.2026, 10:30 Berlin = 09:30 UTC
  const at = new Date('2026-12-23T09:30:00Z');
  assert.equal(openNow({ mi: { open: '09:00', close: '18:00' } }, at), true);
  assert.equal(openNow({ mi: { open: '11:00', close: '18:00' } }, at), false);
  assert.equal(openNow({ do: { open: '09:00', close: '18:00' } }, at), false);
});

test('Im Live-Betrieb sind die Läden aus', () => {
  const src = `const { config } = await import('./src/config.ts'); console.log(String(config.shops));`;
  const out = (env: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { cwd: join(import.meta.dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: env, JWT_SECRET: 'x'.repeat(40), ADMIN_KEY: 'y'.repeat(40) } as any, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  assert.equal(out('production'), 'false');
  assert.equal(out('development'), 'true');
});
