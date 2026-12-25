/* Laden-Profile (shops.ts): nur mit freigegebenem Händlerprofil sichtbar, Artikel, Folgen, Neuigkeiten, Bewertungen, Konsole, Kontolöschung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { all, one, run } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { appUrl } = await import('../src/email.ts');
const { config } = await import('../src/config.ts');
const { MIGRATIONS } = await import('../src/migrations.ts');
const { openState } = await import('../src/shops.ts');
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
let n = 0;
async function user(first: string, confirmed = true, role = 'customer') {
  const r = await call('POST', '/auth/register', undefined, { role, email: `laden${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${4000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); if (confirmed) { confirmContact(r.body.user.id); run('UPDATE users SET phone_verified = 1 WHERE id = ?', r.body.user.id); }
  return { token: r.body.token as string, id: r.body.user.id as string };
}
const profile = { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true };
const HOURS = { mo: [['09:00', '13:00'], ['14:00', '18:00']], sa: [['10:00', '14:00']] };
const base = { name: 'Blumen Test', category: 'flowers', about: 'Frische Sträuße.', hours: HOURS, delivery: true };
async function shop() {
  const o = await user('Berta', true, 'shop');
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
  assert.equal((await call('GET', '/shops?cat=fashion')).body.shops.length, 0);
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
  // Feiertage (Nachtest 25.12.2026): nie „geöffnet“, auch wenn der Wochentag eingetragen ist
  const all = Object.fromEntries(['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'].map(d => [d, [['09:00', '18:00']]])) as any, day = (iso: string) => openState(all, Date.parse(iso))!;
  for (const [iso, name] of [['2026-12-25T12:00:00+01:00', '1. Weihnachtstag'], ['2026-12-26T12:00:00+01:00', '2. Weihnachtstag'], ['2026-01-01T12:00:00+01:00', 'Neujahr'], ['2026-04-03T12:00:00+02:00', 'Karfreitag'], ['2026-04-06T12:00:00+02:00', 'Ostermontag'], ['2026-05-14T12:00:00+02:00', 'Christi Himmelfahrt'], ['2026-05-25T12:00:00+02:00', 'Pfingstmontag'], ['2026-10-03T12:00:00+02:00', 'Tag der Deutschen Einheit']] as const) {
    assert.equal(day(iso).open, false, iso); assert.ok(day(iso).label.includes(name), day(iso).label);
  }
  assert.equal(day('2026-12-24T12:00:00+01:00').open, true); assert.equal(day('2026-12-27T12:00:00+01:00').open, true); assert.equal(day('2026-04-07T12:00:00+02:00').open, true);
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
  for (const t of ['shop_products', 'shop_follows', 'shop_reviews']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE shop_id = ?`, o.sid)!.n, 0);
  assert.equal((await call('GET', `/shops/${o.sid}`)).status, 404);
});

test('Webseite nur mit https; neue Artikel melden sich höchstens einmal am Tag und nur bei sichtbarem Laden', async () => {
  const o = await shop(), k = await user('Kim');
  for (const website of ['http://laden.test', 'javascript:alert(1)', 'https://', 'https://a b.de', 'https://nutzer@laden.test']) assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, website })).body.error, 'website', website);
  assert.equal((await call('PUT', '/shop/mine', o.token, { ...base, website: 'https://www.laden.test/start' })).body.shop.website, 'https://www.laden.test/start');
  assert.equal(appUrl({ screen: 'shops/shop', params: { id: o.sid } }).endsWith(`/app/shops/${o.sid}`), true, 'Link in E-Mails');
  grant(o.sid); run(`INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES ('up_logo', ?, 'logo.jpg', 'image/jpeg', 1)`, o.id);
  const save = async (x: object) => (await call('PUT', '/shop/mine', o.token, { ...base, ...x })).body.logoId;
  assert.deepEqual([await save({ logoId: 'up_logo' }), await save({}), await save({ logoId: null })], ['up_logo', 'up_logo', null], 'Foto bleibt, wenn das Feld fehlt');
  const news = () => all(`SELECT title, body FROM notifications WHERE user_id = ? AND title LIKE 'Neu bei %'`, k.id);
  approve(o.id); await call('POST', `/shops/${o.sid}/follow`, k.token, {});
  approve(o.id); run(`UPDATE business_sellers SET status = 'pending' WHERE user_id = ?`, o.id);
  await call('POST', '/shop/articles', o.token, { name: 'Vor der Prüfung' }); assert.equal(news().length, 0);
  approve(o.id);
  for (const name of ['Tulpen', 'Nelken']) assert.equal((await call('POST', '/shop/articles', o.token, { name })).status, 200);
  assert.deepEqual(news().map(x => ({ ...x })), [{ title: 'Neu bei Blumen Test', body: 'Tulpen' }]);
});

test('Inhaber löscht den Laden: erst ohne laufendes Abo und ohne offene Reservierung', async () => {
  const o = await shop(), k = await user('Kim'); approve(o.id);
  const aid = (await call('POST', '/shop/articles', o.token, { name: 'Tulpen', price: 5 })).body.shop.articles[0].id;
  assert.equal((await call('DELETE', '/shop/mine', k.token)).status, 404);
  run(`INSERT INTO shop_subscriptions (shop_id, plan, interval, started_at, ends_at, updated_at) VALUES (?,'plus','month',1,?,1)`, o.sid, Date.now() + 9e8);
  assert.equal((await call('DELETE', '/shop/mine', o.token)).body.error, 'plan_active');
  run('UPDATE shop_subscriptions SET cancelled_at = 1 WHERE shop_id = ?', o.sid);
  const r = await call('POST', `/shops/${o.sid}/reserve`, k.token, { articleId: aid, qty: 1 }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await call('DELETE', '/shop/mine', o.token)).body.error, 'open_reservations');
  await call('POST', `/shops/reservations/${r.body.id}/cancel`, k.token, {});
  const done = await call('DELETE', '/shop/mine', o.token); assert.equal(done.status, 200, JSON.stringify(done.body)); assert.equal(done.body.shop, null);
  for (const t of ['shop_products', 'shop_subscriptions', 'shop_reservations']) assert.equal(one(`SELECT COUNT(*) n FROM ${t} WHERE shop_id = ?`, o.sid)!.n, 0, t);
  assert.equal((await call('PUT', '/shop/mine', o.token, base)).status, 200, 'danach neu anlegen');
});

test('Im Live-Betrieb ist der Laden-Bereich auch am Server aus', async () => {
  const o = await shop(); approve(o.id);
  config.shops = false;
  try {
    for (const [m, u, t] of [['GET', '/shops', undefined], ['GET', `/shops/${o.sid}`, undefined], ['GET', '/shops?q=x', undefined], ['GET', '/shop/mine', o.token], ['POST', '/shop/plan', o.token], ['GET', '/staff/shops', staff]] as const) assert.equal((await call(m, u, t, m === 'POST' ? {} : undefined)).status, 404, u);
    assert.equal((await call('GET', '/market/business', o.token)).status, 200, 'alles andere läuft weiter');
  } finally { config.shops = true; }
  const src = `const { config } = await import('./src/config.ts'); console.log(String(config.shops));`;
  const out = (env: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { cwd: join(import.meta.dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: env, JWT_SECRET: 'x'.repeat(40), ADMIN_KEY: 'y'.repeat(40), PUBLIC_URL: 'https://example.org' } }).toString().trim().split('\n').at(-1);
  assert.equal(out('production'), 'false'); assert.equal(out('development'), 'true');
});

test('Live-Vorschau: nur freigegebene Konten mit bestätigter E-Mail sehen Läden und Abos', async () => {
  const o = await shop(), other = await user('Otto'), open = await user('Olga'); approve(o.id);
  const mail = (id: string) => one('SELECT email FROM users WHERE id = ?', id)!.email as string;
  run('UPDATE users SET email = ? WHERE id = ?', 'Laden.Vorschau@test.de', o.id); run('UPDATE users SET email_verified = 0 WHERE id = ?', open.id);
  const before = [config.shopsPreviewEmails, config.dev, config.shopPlanPrices] as const;
  config.shops = false; config.dev = false; config.shopsPreviewEmails = ['laden.vorschau@test.de', mail(open.id)]; config.shopPlanPrices = '100,1000,200,2000';
  try {
    assert.equal((await call('GET', '/me', o.token)).body.shops, true);
    assert.equal((await call('GET', '/shops', o.token)).body.shops.some((x: any) => x.id === o.sid), true);
    const p = (await call('GET', '/shop/plans', o.token)).body; assert.deepEqual([p.bookable, p.test, p.plans[1].month], [true, true, 1]);
    const q = (await call('POST', '/shop/plan', o.token, { plan: 'plus', interval: 'month', quote: true })).body;
    assert.equal((await call('POST', '/shop/plan', o.token, { plan: 'plus', interval: 'month', amount: q.amount, confirm: true })).body.mine.extras.plan.plan, 'plus', 'testweise buchen geht');
    // Alle anderen: kein Hinweis, kein Zugriff
    assert.equal((await call('GET', '/me', other.token)).body.shops, false);
    for (const t of [other.token, open.token, undefined, 'falsch']) for (const u of ['/shops', `/shops/${o.sid}`, '/shop/plans', '/shop/mine']) assert.equal((await call('GET', u, t)).status, 404, u);
    assert.equal((await call('GET', '/me', open.token)).body.shops, false, 'E-Mail nicht bestätigt');
    assert.notEqual((await call('GET', '/staff/shops', other.token)).status, 200, 'Konsole bleibt dem Team vorbehalten');
  } finally { config.shops = true; [config.shopsPreviewEmails, config.dev, config.shopPlanPrices] = before; }
  const src = `const { config } = await import('./src/config.ts'); console.log(config.shops + ' ' + config.shopsPreviewEmails.join('|'));`;
  const out = (env: Record<string, string>) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { cwd: join(import.meta.dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), PAYOUT_ENCRYPTION_KEY: 'y'.repeat(40), ...env } as any, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  assert.equal(out({}), 'false'); assert.equal(out({ PHONE_EXEMPT_EMAILS: 'A@test.de, b@test.de' }), 'false a@test.de|b@test.de');
  assert.equal(out({ PHONE_EXEMPT_EMAILS: 'a@test.de', SHOPS_PREVIEW_EMAILS: 'c@test.de' }), 'false c@test.de'); assert.equal(out({ PHONE_EXEMPT_EMAILS: 'a@test.de', SHOPS: 'off' }), 'false');
});

test('Vorhandene Läden aus der ersten Fassung überstehen die Migration', () => {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE users (id TEXT PRIMARY KEY)'); db.exec(`INSERT INTO users VALUES ('u1'), ('u2')`);
  const up = (part: string) => MIGRATIONS.find(m => m.id === `2026-12-23-${part}`)!.up(db as any);
  up('06-shops');
  db.exec(`INSERT INTO shops (id, owner_id, name, category, description, street, zip, city, website, hours, created_at, updated_at) VALUES ('s1','u1','Alt','flowers','Text','Weg 1','64283','Darmstadt','https://alt.test','{"mo":{"open":"09:00","close":"18:00"},"di":null}',1,1)`);
  db.exec(`INSERT INTO shop_products (id, shop_id, title, available, created_at, updated_at) VALUES ('p1','s1','Rosen',1,1,1), ('p2','s1','Weg',0,1,1)`);
  db.exec(`INSERT INTO shop_follows VALUES ('s1','u2',1)`); db.exec(`INSERT INTO shop_reviews (id, shop_id, user_id, stars, created_at) VALUES ('r1','s1','u2',4,1)`);
  up('08-shops'); up('09-shop-plans');
  const s = db.prepare('SELECT * FROM shops').get() as any;
  assert.deepEqual([s.name, s.website, s.status, s.hours, s.delivery, s.rules], ['Alt', 'https://alt.test', 'active', '{"mo":[["09:00","18:00"]]}', 1, '{}']);
  assert.deepEqual(db.prepare('SELECT id, available, paused FROM shop_products ORDER BY id').all().map(x => Object.values(x as any)), [['p1', 1, 0], ['p2', 1, 1]]);
  assert.equal((db.prepare('SELECT COUNT(*) n FROM shop_follows').get() as any).n, 1); assert.equal((db.prepare('SELECT hidden FROM shop_reviews').get() as any).hidden, 0);
});

test('Demo: Angaben zum Geschäft werden sofort freigegeben, im Live-Betrieb nie', async () => {
  config.autoApproveBusiness = true;
  try {
    const o = await shop();
    const b = (await call('GET', '/market/business', o.token)).body;
    assert.equal(b.status, 'approved');
    assert.equal(one('SELECT reviewed_by FROM business_sellers WHERE user_id = ?', o.id)!.reviewed_by, 'automatisch (Demo)');
    assert.equal((await call('GET', `/shops/${o.sid}`)).status, 200, 'Laden ohne Konsole sichtbar');
  } finally { config.autoApproveBusiness = false; }
  const o = await shop();
  assert.equal((await call('GET', '/market/business', o.token)).body.status, 'pending', 'ohne Schalter prüft das Team');
  const src = `const { config } = await import('./src/config.ts'); console.log(String(config.autoApproveBusiness));`;
  const out = (env: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', src], { cwd: join(import.meta.dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: env, AUTO_APPROVE_BUSINESS: 'true', JWT_SECRET: 'x'.repeat(40), ADMIN_KEY: 'y'.repeat(40), PUBLIC_URL: 'https://example.org' } }).toString().trim().split('\n').at(-1);
  assert.equal(out('production'), 'false', 'auch mit gesetzter Variable nie im Live-Betrieb'); assert.equal(out('development'), 'true');
});
