/* Marktplatz: Inserate, Suche, Merkliste, Chat, Preisvorschlag, Kauf mit privater Zahlung, Bewertung, Meldungen, Moderation */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD, testAccountId } = await import('./fixtures.ts');
const { run, one, id, now } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
// Verkäuferin = Kundenkonto, Käufer = Fahrer- und Firmenkonto (jedes Konto darf kaufen und verkaufen)
const seller = await login(0), buyer = await login(1), buyer2 = await login(2);
const photo = (i: number) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, testAccountId(i), `${u}.jpg`, 'image/jpeg', now()); return u; };
const item = (over: Record<string, any> = {}) => ({ title: 'Eichenkommode, 3 Schubladen', description: 'Massivholz, kleine Kratzer.', category: 'moebel', condition: 'good', priceType: 'negotiable', price: 80, zip: '64285', size: 'L', pickup: true, bringmove: true, imageIds: [photo(0), photo(0)], ...over });

createStaff({ email: 'mod@test.de', password: TEST_PASSWORD, firstName: 'Mo', lastName: 'Derator', role: 'support' });
createStaff({ email: 'leser@test.de', password: TEST_PASSWORD, firstName: 'Le', lastName: 'Ser', role: 'viewer' });
const staff = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;

test('Inserat: Pflichtangaben, verbotene Artikel, Handynummer nötig, Suche und Merkliste', async () => {
  assert.equal((await call('POST', '/market/items', seller, item({ imageIds: [] }))).status, 400, 'ohne Foto');
  assert.equal((await call('POST', '/market/items', seller, item({ imageIds: [photo(1)] }))).status, 400, 'fremdes Foto');
  assert.equal((await call('POST', '/market/items', seller, item({ zip: '10115' }))).body.error, 'service_area');
  assert.equal((await call('POST', '/market/items', seller, item({ title: 'Schreckschusspistole' }))).body.error, 'prohibited');
  run('UPDATE users SET phone_verified = 0 WHERE id = ?', testAccountId(0));
  assert.equal((await call('POST', '/market/items', seller, item())).body.error, 'phone_required');
  run('UPDATE users SET phone_verified = 1 WHERE id = ?', testAccountId(0));

  const it = (await call('POST', '/market/items', seller, item())).body;
  assert.equal(it.status, 'active'); assert.equal(it.images.length, 2); assert.equal(it.district, 'Darmstadt-Bessungen');
  assert.equal(it.seller.name, 'Kunde T.'); assert.ok(it.transport.from > 0, 'Transportpreis-Hinweis');
  const free = (await call('POST', '/market/items', seller, item({ title: 'Umzugskartons', category: 'sonstiges', priceType: 'free', size: 'M', imageIds: [photo(0)] }))).body;
  assert.equal(free.price, 0);

  // Suche ohne Anmeldung, Umlaute/Groß-Klein, Filter
  const guest = (await call('GET', '/market/items?q=KOMMODE')).body;
  assert.equal(guest.total, 1); assert.equal(guest.items[0].id, it.id);
  assert.equal((await call('GET', '/market/items?q=möbel')).body.total, 1, 'Kategoriename durchsuchbar');
  assert.equal((await call('GET', '/market/items?free=1')).body.items[0].id, free.id);
  assert.equal((await call('GET', '/market/items?cat=moebel&max=50')).body.total, 0);
  const near = (await call('GET', '/market/items?zip=64283&sort=near')).body.items;
  assert.ok(near.every((c: any) => typeof c.km === 'number'));

  // Merkliste
  assert.equal((await call('PUT', `/market/favorites/${it.id}`, seller)).status, 400, 'eigenes Inserat');
  await call('PUT', `/market/favorites/${it.id}`, buyer);
  assert.equal((await call('GET', '/market/favorites', buyer)).body.length, 1);
  assert.equal((await call('GET', `/market/items/${it.id}`, buyer)).body.favorite, true);
  await call('DELETE', `/market/favorites/${it.id}`, buyer);
  assert.equal((await call('GET', '/market/favorites', buyer)).body.length, 0);

  // Fremde dürfen nicht ändern
  assert.equal((await call('PATCH', `/market/items/${it.id}`, buyer, { price: 1, priceType: 'fixed' })).status, 404);
});

test('Kontaktdaten im Text → Prüfung; Team gibt frei oder entfernt mit Begründung', async () => {
  const it = (await call('POST', '/market/items', seller, item({ title: 'Stehlampe', description: 'Meldet euch per WhatsApp 0151 2345678', category: 'deko', size: 'M', imageIds: [photo(0)] }))).body;
  assert.equal(it.status, 'review'); assert.match(it.reviewReason, /Telefonnummer|WhatsApp|Kontakt/);
  assert.equal((await call('GET', `/market/items/${it.id}`, buyer)).status, 404, 'für andere unsichtbar');
  assert.equal((await call('GET', '/market/items?q=stehlampe')).body.total, 0);

  const mod = await staff('mod@test.de'), viewer = await staff('leser@test.de');
  const queue = (await call('GET', '/staff/market/items?status=review', viewer)).body;
  assert.ok(queue.some((x: any) => x.id === it.id));
  assert.equal((await call('POST', `/staff/market/items/${it.id}/approve`, viewer)).status, 403, 'Nur lesen darf nicht moderieren');
  assert.equal((await call('POST', `/staff/market/items/${it.id}/approve`, mod)).status, 200);
  assert.equal((await call('GET', '/market/items?q=stehlampe')).body.total, 1);
  assert.equal((await call('GET', '/staff/overview', mod)).body.market.review, 0);

  assert.equal((await call('POST', `/staff/market/items/${it.id}/remove`, mod, { reason: 'x' })).status, 400, 'Begründung zu kurz');
  assert.equal((await call('POST', `/staff/market/items/${it.id}/remove`, mod, { reason: 'Gefälschte Markenware laut Prüfung' })).status, 200);
  const n = one(`SELECT body FROM notifications WHERE user_id = ? AND title = 'Inserat entfernt'`, testAccountId(0))!;
  assert.match(n.body, /Gefälschte Markenware/); assert.match(n.body, /Mensch/);
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'Inserat entfernt'`));
  assert.equal((await call('GET', '/market/items?q=stehlampe')).body.total, 0);
});

test('Meldungen: auch ohne Konto, gedrosselt; 3 Meldungen blenden das Inserat bis zur Prüfung aus', async () => {
  const it = (await call('POST', '/market/items', seller, item({ title: 'Fernseher 55 Zoll', category: 'elektronik', priceType: 'fixed', price: 150, imageIds: [photo(0)] }))).body;
  assert.equal((await call('POST', '/market/reports', undefined, { targetType: 'item', targetId: it.id, reason: 'quatsch' })).status, 400);
  assert.equal((await call('POST', '/market/reports', undefined, { targetType: 'item', targetId: it.id, reason: 'fraud', email: 'melder@example.org' })).status, 200);
  assert.equal((await call('POST', '/market/reports', buyer, { targetType: 'item', targetId: it.id, reason: 'wrong' })).status, 200);
  assert.equal((await call('GET', `/market/items/${it.id}`)).body.status, 'active');
  await call('POST', '/market/reports', buyer2, { targetType: 'item', targetId: it.id, reason: 'fraud', details: 'Viel zu billig' });
  const me = (await call('GET', `/market/items/${it.id}`, seller)).body;
  assert.equal(me.status, 'review'); assert.match(me.reviewReason, /Meldungen/);
  const reported = (await call('GET', '/staff/market/items?status=reported', await staff('mod@test.de'))).body.find((x: any) => x.id === it.id);
  assert.equal(reported.reports.length, 3);
  // Freigabe schließt die Meldungen und informiert die Melder mit Konto
  await call('POST', `/staff/market/items/${it.id}/approve`, await staff('mod@test.de'));
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Deine Meldung wurde geprüft'`, testAccountId(1)));
  assert.equal(one(`SELECT COUNT(*) n FROM reports WHERE target_id = ? AND status = 'open'`, it.id)!.n, 0);
});

test('Kauf mit privater Zahlung: Preisvorschlag, Kaufanfrage, Reservierung, Abschluss, Bewertung', async () => {
  const it = (await call('POST', '/market/items', seller, item({ title: 'Kinderfahrrad 20 Zoll', category: 'fahrrad', size: 'M', price: 60, imageIds: [photo(0)] }))).body;

  // Chat zum Inserat
  const { thread } = (await call('POST', `/market/items/${it.id}/contact`, buyer)).body;
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, buyer, { body: 'Ist das Rad noch da?' })).status, 200);
  assert.ok((await call('GET', '/threads', seller)).body.some((t: any) => t.thread === thread && t.subtitle.includes('Kinderfahrrad')));
  assert.equal((await call('GET', `/threads/${encodeURIComponent(thread)}/messages`, buyer2)).status, 404, 'Dritte lesen nicht mit');

  // Preisvorschlag
  assert.equal((await call('POST', `/market/items/${it.id}/offers`, buyer, { amount: 60 })).status, 400, 'nicht über dem Preis');
  const off = (await call('POST', `/market/items/${it.id}/offers`, buyer, { amount: 45 })).body;
  assert.equal(off.status, 'pending');
  assert.equal((await call('POST', `/market/offers/${off.id}/accept`, buyer)).status, 404, 'nur Verkäufer entscheidet');
  assert.equal((await call('POST', `/market/offers/${off.id}/accept`, seller)).body.status, 'accepted');

  // Kaufanfrage: Bestätigung der privaten Zahlung ist Pflicht; Preis = angenommener Vorschlag
  assert.equal((await call('POST', `/market/items/${it.id}/buy`, buyer, { handover: 'bringmove' })).body.error, 'confirm_private');
  const p = (await call('POST', `/market/items/${it.id}/buy`, buyer, { handover: 'bringmove', acceptPrivate: true })).body;
  assert.equal(p.status, 'requested'); assert.equal(p.price, 45); assert.equal(p.paymentMode, 'private'); assert.ok(p.transport);
  assert.equal((await call('POST', `/market/items/${it.id}/buy`, buyer, { handover: 'pickup', acceptPrivate: true })).status, 409, 'nur eine offene Anfrage');
  const p2 = (await call('POST', `/market/items/${it.id}/buy`, buyer2, { handover: 'pickup', acceptPrivate: true })).body;
  assert.equal(p2.price, 60, 'ohne Vorschlag: voller Preis');
  assert.equal(one('SELECT COUNT(*) n FROM payments')!.n, 0, 'private Zahlung: keine Zahlung über BringMove');

  // Annahme reserviert und lehnt die andere Anfrage ab
  assert.equal((await call('POST', `/market/purchases/${p.id}/accept`, buyer)).status, 403);
  assert.equal((await call('POST', `/market/purchases/${p.id}/accept`, seller)).body.status, 'accepted');
  assert.equal((await call('GET', `/market/purchases/${p2.id}`, buyer2)).body.status, 'declined');
  assert.equal((await call('GET', `/market/items/${it.id}`)).body.status, 'reserved');
  assert.equal((await call('GET', `/market/items?q=kinderfahrrad`)).body.total, 0, 'reserviert nicht in der Suche');
  assert.equal((await call('POST', `/market/items/${it.id}/buy`, buyer2, { handover: 'pickup', acceptPrivate: true })).body.error, 'unavailable');
  assert.equal((await call('GET', `/market/purchases/${p.id}`, buyer2)).status, 404);

  // Käufer storniert → wieder aktiv; neue Anfrage, Abschluss
  assert.equal((await call('POST', `/market/purchases/${p.id}/cancel`, buyer, { reason: 'Doch zu klein' })).body.status, 'cancelled');
  assert.equal((await call('GET', `/market/items/${it.id}`)).body.status, 'active');
  const p3 = (await call('POST', `/market/items/${it.id}/buy`, buyer2, { handover: 'pickup', acceptPrivate: true })).body;
  await call('POST', `/market/purchases/${p3.id}/accept`, seller);
  assert.equal((await call('POST', `/market/purchases/${p3.id}/rating`, buyer2, { stars: 5 })).status, 409, 'erst nach Abschluss');
  assert.equal((await call('POST', `/market/purchases/${p3.id}/complete`, buyer2)).status, 403, 'Übergabe bestätigt der Verkäufer');
  const done = (await call('POST', `/market/purchases/${p3.id}/complete`, seller)).body;
  assert.equal(done.status, 'completed'); assert.equal(done.item.status, 'sold');
  assert.equal((await call('POST', `/market/purchases/${p3.id}/rating`, buyer2, { stars: 5, comment: 'Alles bestens' })).body.rated, true);
  assert.equal((await call('POST', `/market/purchases/${p3.id}/rating`, buyer2, { stars: 4 })).status, 409, 'nur einmal');
  await call('POST', `/market/purchases/${p3.id}/rating`, seller, { stars: 5 });
  const prof = (await call('GET', `/market/sellers/${testAccountId(0)}`)).body;
  assert.equal(prof.seller.sales, 1); assert.equal(prof.seller.rating, 5); assert.equal(prof.reviews[0].comment, 'Alles bestens');
  assert.equal((await call('GET', '/market/purchases?role=seller', seller)).body.filter((x: any) => x.status === 'completed').length, 1);

  // Datenauskunft enthält den Marktplatz
  const exp = (await call('GET', '/me/export', seller)).body;
  assert.ok(exp.marktplatz.inserate.some((x: any) => x.titel === 'Kinderfahrrad 20 Zoll'));
  assert.ok(exp.marktplatz.kaeufeUndVerkaeufe.length >= 1);
});

test('Konto löschen: Inserate verschwinden, offene Käufe werden storniert', async () => {
  const k = (await call('POST', '/auth/register', undefined, { role: 'customer', firstName: 'Lena', lastName: 'Lösch', email: 'loesch@test.de', password: TEST_PASSWORD, acceptTerms: true })).body;
  assert.ok(k.token, JSON.stringify(k));
  run(`UPDATE users SET phone = '+4915199999999', phone_verified = 1 WHERE email = 'loesch@test.de'`);
  const it = (await call('POST', '/market/items', k.token, { ...item(), title: 'Gartenstuhl', category: 'garten', imageIds: [(() => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, one(`SELECT id FROM users WHERE email = 'loesch@test.de'`)!.id, `${u}.jpg`, 'image/jpeg', now()); return u; })()] })).body;
  const p = (await call('POST', `/market/items/${it.id}/buy`, buyer, { handover: 'pickup', acceptPrivate: true })).body;
  assert.equal((await call('DELETE', '/me', k.token)).status, 200);
  assert.equal((await call('GET', `/market/purchases/${p.id}`, buyer)).body.status, 'cancelled');
  assert.equal((await call('GET', `/market/items/${it.id}`)).status, 404);
});
