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
const { onAccountDeleted } = await import('../src/market.ts');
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
let nUser = 0;
/** Neues Kundenkonto über die API; optional mit bestätigter Handynummer (eindeutig) */
async function newUser(verified = false) {
  const n = ++nUser;
  const r = await call('POST', '/auth/register', undefined, { role: 'customer', email: `neu${n}@test.de`, password: TEST_PASSWORD, acceptTerms: true, firstName: `Neu ${String.fromCharCode(65 + n % 26)}`, lastName: 'Test' });
  const token = r.body.token as string;
  if (verified) { const c = await call('POST', '/me/phone/send-code', token, { phone: `0151 55${String(n).padStart(5, '0')}` }); await call('POST', '/me/phone/verify', token, { code: c.body.devCode }); }
  return { token, id: r.body.user.id as string };
}
const staff = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;

test('Inserat: Pflichtangaben, verbotene Artikel, Suche und Merkliste', async () => {
  assert.equal((await call('POST', '/market/items', seller, item({ imageIds: [] }))).status, 400, 'ohne Foto');
  assert.equal((await call('POST', '/market/items', seller, item({ imageIds: [photo(1)] }))).status, 400, 'fremdes Foto');
  assert.equal((await call('POST', '/market/items', seller, item({ zip: '10115' }))).body.error, 'service_area');
  assert.equal((await call('POST', '/market/items', seller, item({ title: 'Schreckschusspistole' }))).body.error, 'prohibited');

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
  // Suchvorschläge beim Tippen: echte Titel + Kategorie, ab 2 Zeichen
  const sug = (await call('GET', '/market/suggest?q=komm')).body;
  assert.deepEqual(sug.terms, [{ text: 'Eichenkommode, 3 Schubladen', count: 1 }]);
  assert.deepEqual(sug.categories, [{ id: 'moebel', name: 'Möbel & Wohnen', count: 1 }]);
  assert.deepEqual((await call('GET', '/market/suggest?q=k')).body, { terms: [], categories: [] });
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
  // Meldungen ohne Konto zählen nicht mit (sonst könnte jeder fremde Inserate wegmelden)
  for (let k = 0; k < 3; k++) await call('POST', '/market/reports', undefined, { targetType: 'item', targetId: it.id, reason: 'fraud' });
  assert.equal((await call('GET', `/market/items/${it.id}`)).body.status, 'active', '2 angemeldete Melder reichen nicht');
  assert.equal((await call('POST', '/market/reports', seller, { targetType: 'item', targetId: it.id, reason: 'fraud' })).status, 400, 'eigenes Inserat');
  const third = await newUser();
  await call('POST', '/market/reports', third.token, { targetType: 'item', targetId: it.id, reason: 'fraud' });
  const me = (await call('GET', `/market/items/${it.id}`, seller)).body;
  assert.equal(me.status, 'review'); assert.match(me.reviewReason, /Meldungen \(3\)/);
  const reported = (await call('GET', '/staff/market/items?status=reported', await staff('mod@test.de'))).body.find((x: any) => x.id === it.id);
  assert.equal(reported.reports.length, 7);
  // Drosselung ohne Konto (pro IP, in der Datenbank)
  let last = 200; for (let k = 0; k < 8; k++) last = (await call('POST', '/market/reports', undefined, { targetType: 'item', targetId: it.id, reason: 'other' })).status;
  assert.equal(last, 429);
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
  assert.equal((await call('POST', `/market/purchases/${p3.id}/received`, seller)).status, 403, 'Erhalt bestätigt der Käufer');
  const half = (await call('POST', `/market/purchases/${p3.id}/complete`, seller)).body;
  assert.equal(half.status, 'accepted'); assert.equal(half.iConfirmed, true); assert.ok(half.autoCompleteAt);
  assert.equal((await call('POST', `/market/purchases/${p3.id}/rating`, seller, { stars: 1 })).status, 409, 'Verkäufer allein kann keinen Abschluss erzwingen');
  assert.equal((await call('POST', `/market/purchases/${p3.id}/cancel`, buyer2)).body.error, 'confirmed', 'nach Bestätigung kein Storno, nur Problem melden');
  const done = (await call('POST', `/market/purchases/${p3.id}/received`, buyer2)).body;
  assert.equal(done.status, 'completed'); assert.equal(done.item.status, 'sold'); assert.equal(done.completedBy, 'both');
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

test('Streitfall, Fristen, Sperren: Problem melden, Team entscheidet, Reservierung läuft ab, Auto-Abschluss', async () => {
  const { marketTick } = await import('../src/market.ts');
  const mod = await staff('mod@test.de'), viewer = await staff('leser@test.de');
  const s = await newUser(true), b = await newUser(true);
  const mk = async (title: string) => (await call('POST', '/market/items', s.token, item({ title, priceType: 'fixed', price: 30, imageIds: [(() => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, s.id, `${u}.jpg`, 'image/jpeg', now()); return u; })()] }))).body;

  // Streitfall
  const a = await mk('Schreibtischlampe');
  let p = (await call('POST', `/market/items/${a.id}/buy`, b.token, { handover: 'pickup', acceptPrivate: true })).body;
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  assert.equal((await call('PATCH', `/market/items/${a.id}`, s.token, { title: 'Ganz was anderes' })).body.error, 'reserved', 'reserviert: nicht änderbar');
  await call('POST', `/market/purchases/${p.id}/complete`, s.token);
  assert.equal((await call('POST', `/market/purchases/${p.id}/problem`, b.token, { reason: 'kurz' })).status, 400);
  p = (await call('POST', `/market/purchases/${p.id}/problem`, b.token, { reason: 'Lampe nie bekommen, Verkäufer antwortet nicht' })).body;
  assert.equal(p.status, 'disputed'); assert.equal(p.dispute.byMe, true);
  assert.equal((await call('GET', `/market/purchases/${p.id}`, s.token)).body.dispute.reason, null, 'Grund sieht nur der Meldende (und das Team)');
  assert.equal((await call('POST', `/market/purchases/${p.id}/received`, b.token)).status, 409);
  assert.equal(one('SELECT status FROM items WHERE id = ?', a.id)!.status, 'reserved');
  const list = (await call('GET', '/staff/market/purchases?status=disputed', viewer)).body;
  assert.ok(list.some((x: any) => x.id === p.id && x.dispute.by === 'Käufer'));
  assert.equal((await call('POST', `/staff/market/purchases/${p.id}/resolve`, viewer, { outcome: 'cancel', note: 'Keine Übergabe' })).status, 403, 'Nur lesen darf nicht entscheiden');
  assert.equal((await call('POST', `/staff/market/purchases/${p.id}/resolve`, mod, { outcome: 'cancel', note: 'Keine Übergabe nachweisbar.' })).status, 200);
  assert.equal((await call('GET', `/market/purchases/${p.id}`, b.token)).body.status, 'cancelled');
  assert.equal(one('SELECT status FROM items WHERE id = ?', a.id)!.status, 'active');
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action LIKE 'Kauf storniert%'`));

  // Reservierung ohne Bestätigung läuft ab (Erinnerung vorher)
  p = (await call('POST', `/market/items/${a.id}/buy`, b.token, { handover: 'pickup', acceptPrivate: true })).body;
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  run('UPDATE purchases SET reserved_until = ? WHERE id = ?', now() + 86400_000, p.id); marketTick(true);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Reservierung läuft bald ab'`, b.id));
  run('UPDATE purchases SET reserved_until = ? WHERE id = ?', now() - 1000, p.id); marketTick(true);
  assert.equal((await call('GET', `/market/purchases/${p.id}`, b.token)).body.status, 'cancelled');
  assert.equal(one('SELECT status FROM items WHERE id = ?', a.id)!.status, 'active');

  // Einseitig bestätigt + 3 Tage ohne Einspruch → abgeschlossen
  p = (await call('POST', `/market/items/${a.id}/buy`, b.token, { handover: 'pickup', acceptPrivate: true })).body;
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  await call('POST', `/market/purchases/${p.id}/received`, b.token);
  run('UPDATE purchases SET buyer_confirmed_at = ? WHERE id = ?', now() - 4 * 86400_000, p.id); marketTick(true);
  const auto = (await call('GET', `/market/purchases/${p.id}`, s.token)).body;
  assert.equal(auto.status, 'completed'); assert.equal(auto.completedBy, 'auto'); assert.equal(auto.canRate, true);

  // Inserat läuft bald ab → Erinnerung
  const c = await mk('Bilderrahmen');
  run('UPDATE items SET expires_at = ? WHERE id = ?', now() + 86400_000, c.id); marketTick(true);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Inserat läuft bald ab'`, s.id));

  // Chat: ohne bestätigte Handynummer kein Schreiben; Inserat gelöscht → zu
  const u = await newUser(false);
  const th = `item:${c.id}:${u.id}`;
  assert.equal((await call('POST', `/threads/${encodeURIComponent(th)}/messages`, u.token, { body: 'Hallo' })).body.error, 'phone_required');
  const thB = `item:${c.id}:${b.id}`;
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thB)}/messages`, b.token, { body: 'Noch da?' })).status, 200);
  await call('DELETE', `/market/items/${c.id}`, s.token);
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thB)}/messages`, b.token, { body: 'Hallo?' })).body.error, 'closed');

  // Gesperrter Verkäufer: Inserate weder sichtbar noch kaufbar; Profil 404
  const d = await mk('Gartenstuhl');
  run('UPDATE users SET blocked_at = ? WHERE id = ?', now(), s.id);
  assert.equal((await call('GET', `/market/items/${d.id}`)).status, 404);
  assert.equal((await call('POST', `/market/items/${d.id}/buy`, b.token, { handover: 'pickup', acceptPrivate: true })).status, 409);
  assert.equal((await call('GET', `/market/sellers/${s.id}`)).status, 404);
  run('UPDATE users SET blocked_at = NULL WHERE id = ?', s.id);
  assert.equal((await call('GET', `/market/sellers/${b.id}`)).status, 404, 'kein Verkäuferprofil ohne Inserate');

  // Nutzer melden → Konsole
  assert.equal((await call('POST', '/market/reports', b.token, { targetType: 'user', targetId: s.id, reason: 'fraud', details: 'Komisches Verhalten' })).status, 200);
  const ur = (await call('GET', '/staff/market/user-reports', viewer)).body;
  assert.ok(ur.some((x: any) => x.user.id === s.id && x.count === 1));
  assert.equal((await call('POST', `/staff/market/user-reports/${s.id}/close`, mod, { status: 'dismissed' })).status, 200);
  assert.equal((await call('GET', '/staff/market/user-reports', viewer)).body.length, 0);
});

test('Handynummer: pro bestätigter Nummer nur ein Konto', async () => {
  const x = await newUser(true);
  const y = await newUser(false);
  const phone = one('SELECT phone FROM users WHERE id = ?', x.id)!.phone as string;
  const r = await call('POST', '/me/phone/send-code', y.token, { phone });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'phone_taken');
});

test('Transport aus Kauf: Verkäufer gibt Abholadresse frei, Käufer bucht ohne Abtippen, Zustellung bestätigt den Erhalt', async () => {
  const { marketTick } = await import('../src/market.ts');
  const { berlinDate, addDays } = await import('../src/domain.ts');
  const s = await newUser(true);
  const it = (await call('POST', '/market/items', s.token, item({ title: 'Kleiderschrank Buche', size: 'L', price: 120, imageIds: [(() => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, s.id, `${u}.jpg`, 'image/jpeg', now()); return u; })()] }))).body;
  assert.equal(it.status, 'active');
  const p = (await call('POST', `/market/items/${it.id}/buy`, seller, { handover: 'bringmove', acceptPrivate: true })).body;
  const trip = { purchaseId: p.id, dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00', pickupStreet: 'Falsche Straße 1', title: 'Anders' };
  assert.equal((await call('POST', '/orders', seller, trip)).body.error, 'state', 'erst nach Annahme');
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  assert.equal((await call('POST', '/orders', seller, trip)).body.error, 'pickup_missing');
  assert.equal((await call('POST', `/market/purchases/${p.id}/pickup`, seller, { street: 'Heinrichstraße 5' })).status, 403, 'nur der Verkäufer');
  assert.equal((await call('POST', `/market/purchases/${p.id}/pickup`, s.token, { street: 'ohne Nummer' })).body.error, 'validation');
  const shared = (await call('POST', `/market/purchases/${p.id}/pickup`, s.token, { street: 'Heinrichstraße 5', floor: 2, elevator: false })).body;
  assert.equal(shared.pickup.street, 'Heinrichstraße 5'); assert.equal(shared.canSharePickup, true);
  const mine = (await call('GET', `/market/purchases/${p.id}`, seller)).body;
  assert.equal(mine.canBookTransport, true); assert.equal(mine.pickup.floor, 2);
  assert.ok((await call('GET', '/notifications', seller)).body.some((n: any) => n.title === 'Abholadresse freigegeben'));
  assert.equal((await call('POST', '/orders', buyer, trip)).status, 403, 'nur Kundenkonten buchen Transporte');

  // Buchung: Gegenstand, Abholung und Verkäufer kommen aus dem Kauf – Eingaben des Käufers dafür werden ignoriert
  const o = (await call('POST', '/orders', seller, trip)).body;
  assert.equal(o.status, 'open', JSON.stringify(o));
  const row = one('SELECT * FROM orders WHERE id = ?', o.id)!;
  assert.equal(row.title, 'Kleiderschrank Buche'); assert.equal(row.category, 'Möbel'); assert.equal(row.size, 'L');
  assert.equal(row.pickup_street, 'Heinrichstraße 5'); assert.equal(row.pickup_floor, 2); assert.equal(row.purchase_id, p.id);
  assert.equal(row.seller_phone, one('SELECT phone FROM users WHERE id = ?', s.id)!.phone, 'Code-SMS geht an den Verkäufer');
  let view = (await call('GET', `/market/purchases/${p.id}`, s.token)).body;
  assert.equal(view.transportOrder.id, o.id); assert.equal(view.transportOrder.statusLabel, 'Kuriere werden gesucht');
  assert.equal((await call('GET', `/market/purchases/${p.id}`, seller)).body.canBookTransport, false);
  assert.equal((await call('POST', '/orders', seller, trip)).body.error, 'exists', 'nur ein Transport');
  assert.ok((await call('GET', '/notifications', s.token)).body.some((n: any) => n.title === 'Transport gebucht'));

  // Reservierung läuft während eines Transports nicht ab
  run('UPDATE purchases SET reserved_until = ? WHERE id = ?', now() - 1000, p.id); marketTick(true);
  assert.equal(one('SELECT status FROM purchases WHERE id = ?', p.id)!.status, 'accepted');

  // Fahrer fährt; Zustellung zählt als „Artikel erhalten“
  await call('POST', '/driver/online', buyer, { online: true });
  await call('POST', `/orders/${o.id}/offer`, buyer, { price: 30 });
  const offers = (await call('GET', `/orders/${o.id}/offers`, seller)).body;
  const acc = (await call('POST', `/orders/${o.id}/offers/${offers[0].id}/accept`, seller, { withdrawalConsent: true })).body;
  assert.equal(acc.status, 'confirmed', JSON.stringify(acc));
  assert.equal((await call('GET', `/market/purchases/${p.id}`, s.token)).body.transportOrder.driver, 'Fahrer T.');
  const up = () => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, testAccountId(1), `${u}.jpg`, 'image/jpeg', now()); return u; };
  await call('POST', `/orders/${o.id}/arrive-pickup`, buyer, { early: true });
  assert.equal((await call('POST', `/orders/${o.id}/confirm-pickup`, buyer, { code: acc.pickupCode, photoIds: [up(), up()] })).body.status, 'in_transit');
  view = (await call('GET', `/market/purchases/${p.id}`, s.token)).body;
  assert.equal(view.canSharePickup, false, 'nach Abholung keine Adressänderung');
  assert.ok(view.history.some((h: any) => h.text === 'Kurier hat den Artikel abgeholt'));
  await call('POST', `/orders/${o.id}/arrive-dropoff`, buyer);
  const code = (await call('POST', `/orders/${o.id}/reveal-code`, seller)).body.deliveryCode;
  assert.equal((await call('POST', `/orders/${o.id}/confirm-delivery`, buyer, { code, photoIds: [up(), up()] })).body.status, 'delivered');
  view = (await call('GET', `/market/purchases/${p.id}`, seller)).body;
  assert.equal(view.status, 'accepted'); assert.equal(view.iConfirmed, true, 'Erhalt durch Zustellung bestätigt');
  const done = (await call('POST', `/market/purchases/${p.id}/complete`, s.token)).body;
  assert.equal(done.status, 'completed'); assert.equal(done.completedBy, 'both');
});

test('Fundament: Suche in SQL mit Seiten und Sortierung, Chat-Liste aus item_threads, Login-Sperre in der DB', async () => {
  const s = await newUser(true);
  const up = () => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, s.id, `${u}.jpg`, 'image/jpeg', now()); return u; };
  for (const [n, price] of [[1, 30], [2, 10], [3, 20]]) await call('POST', '/market/items', s.token, item({ title: `Teakhocker Größe ${n}`, description: 'Wetterfest, 100% Teak', category: 'garten', size: 'M', price, imageIds: [up()] }));
  const r = (await call('GET', '/market/items?q=TEAKHOCKER&sort=price_asc&limit=2')).body;
  assert.equal(r.total, 3); assert.deepEqual(r.items.map((x: any) => x.price), [10, 20]); assert.ok(r.items[0].image);
  assert.deepEqual((await call('GET', '/market/items?q=teakhocker&sort=price_asc&limit=2&offset=2')).body.items.map((x: any) => x.price), [30]);
  assert.equal((await call('GET', '/market/items?q=GRÖSSE')).body.total, 0); assert.equal((await call('GET', '/market/items?q=Größe teakhocker')).body.total, 3, 'Umlaute, Groß/Klein, mehrere Wörter');
  assert.equal((await call('GET', '/market/items?q=größe sofa')).body.total, 0, 'alle Wörter müssen vorkommen');
  assert.equal((await call('GET', '/market/items?q=100%')).body.total, 3, '% wird wörtlich gesucht');
  assert.equal((await call('GET', '/market/items?q=_x')).body.total, 0);
  assert.equal((await call('GET', '/market/items?q=teakhocker&zip=64283&radius=2')).body.items.every((c: any) => c.km <= 2), true);
  // Änderung aktualisiert den Suchtext
  const first = (await call('GET', '/market/items?q=teakhocker&sort=price_asc')).body.items[0];
  await call('PATCH', `/market/items/${first.id}`, s.token, { title: 'Liegestuhl' });
  assert.equal((await call('GET', '/market/items?q=liegestuhl')).body.total, 1);
  // Merkliste in der Trefferliste
  await call('PUT', `/market/favorites/${first.id}`, seller);
  assert.equal((await call('GET', '/market/items?q=liegestuhl', seller)).body.items[0].favorite, true);

  // Chat-Liste: Kontakt legt die Unterhaltung an, beide Seiten sehen sie
  const { thread } = (await call('POST', `/market/items/${first.id}/contact`, seller)).body;
  await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, seller, { body: 'Noch da?' });
  assert.ok(one('SELECT 1 FROM item_threads WHERE thread = ?', thread));
  const st = (await call('GET', '/threads', s.token)).body.find((t: any) => t.thread === thread);
  assert.equal(st.subtitle, 'Marktplatz: Liegestuhl'); assert.match(st.title, /Interessent/); assert.ok(st.image);
  assert.ok((await call('GET', '/threads', seller)).body.some((t: any) => t.thread === thread));
  assert.ok(!(await call('GET', '/threads', buyer2)).body.some((t: any) => t.thread === thread));

  // Login: 10 Fehlversuche je Adresse → gesperrt (auch mit richtigem Passwort), Zähler liegt in der DB
  const mail = `neu${nUser}@test.de`;
  for (let k = 0; k < 10; k++) assert.equal((await call('POST', '/auth/login', undefined, { email: mail, password: 'falsch' })).body.error, 'invalid_login');
  assert.equal((await call('POST', '/auth/login', undefined, { email: mail, password: TEST_PASSWORD })).body.error, 'locked');
  assert.ok(one('SELECT COUNT(*) n FROM rate_hits')!.n >= 10);
  run('DELETE FROM rate_hits');
  assert.ok((await call('POST', '/auth/login', undefined, { email: mail, password: TEST_PASSWORD })).body.token);
});

test('Händler: Pflichtangaben, Prüfung durch das Team, Kennzeichnung der Inserate, Filter', async () => {
  const h = await newUser(true);
  const up = () => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, h.id, `${u}.jpg`, 'image/jpeg', now()); return u; };
  const before = (await call('POST', '/market/items', h.token, item({ title: 'Vintage-Sessel aufgearbeitet', imageIds: [up()] }))).body;
  assert.equal(before.business, false); assert.equal(before.businessInfo, null);
  assert.equal((await call('GET', '/market/business', h.token)).body.status, null);
  const profile = { name: 'Möbelwerk Test', legalForm: 'GmbH', street: 'Teststraße 9', zip: '64283', city: 'Darmstadt', email: 'shop@test.de', phone: '06151 123456',
    representative: 'Neu Test (Geschäftsführung)', registerCourt: 'Amtsgericht Darmstadt', registerNo: 'HRB 0000', vatId: 'DE123456789', withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true };
  assert.equal((await call('PUT', '/market/business', h.token, { ...profile, registerNo: '' })).body.error, 'validation', 'GmbH braucht Register');
  assert.equal((await call('PUT', '/market/business', h.token, { ...profile, vatId: '' })).body.error, 'validation', 'USt-IdNr. oder Kleinunternehmer');
  assert.equal((await call('PUT', '/market/business', h.token, { ...profile, withdrawal: 'kurz' })).body.error, 'validation');
  assert.equal((await call('PUT', '/market/business', h.token, { ...profile, confirm: false })).body.error, 'confirm');
  const sent = (await call('PUT', '/market/business', h.token, profile)).body;
  assert.equal(sent.status, 'pending'); assert.equal(sent.profile.vatId, 'DE123456789');
  assert.equal((await call('POST', '/market/items', h.token, item({ title: 'Ohrensessel Samt', imageIds: [up()] }))).body.business, false, 'erst nach Freigabe gewerblich');

  // Team: Support sieht, nur Administration entscheidet
  const mod = await staff('mod@test.de');
  assert.ok((await call('GET', '/staff/market/businesses', mod)).body.some((x: any) => x.userId === h.id));
  assert.equal((await call('POST', `/staff/market/businesses/${h.id}/approve`, mod)).status, 403);
  createStaff({ email: 'admin-h@test.de', password: TEST_PASSWORD, firstName: 'Ad', lastName: 'Min', role: 'admin' });
  const adm = await staff('admin-h@test.de');
  assert.equal((await call('POST', `/staff/market/businesses/${h.id}/approve`, adm)).body.status, 'approved');
  assert.equal((await call('POST', `/staff/market/businesses/${h.id}/approve`, adm)).status, 409);
  assert.ok((await call('GET', '/notifications', h.token)).body.some((n: any) => n.title === 'Händlerprofil freigegeben'));

  // Kennzeichnung: bestehende und neue Inserate, Impressum im Inserat und im Profil, Filter
  const det = (await call('GET', `/market/items/${before.id}`, seller)).body;
  assert.equal(det.business, true); assert.equal(det.businessInfo.name, 'Möbelwerk Test'); assert.match(det.businessInfo.withdrawal, /vierzehn Tagen/);
  assert.equal(det.seller.business, 'Möbelwerk Test');
  assert.equal((await call('POST', '/market/items', h.token, item({ title: 'Sideboard Nussbaum', imageIds: [up()] }))).body.business, true);
  const biz = (await call('GET', '/market/items?sellerType=business')).body;
  assert.ok(biz.total >= 3 && biz.items.every((c: any) => c.business));
  assert.ok((await call('GET', '/market/items?sellerType=private')).body.items.every((c: any) => !c.business));
  assert.equal((await call('GET', `/market/sellers/${h.id}`)).body.businessInfo.registerNo, 'HRB 0000');

  // Änderung → erneute Prüfung; Ablehnung mit Begründung
  assert.equal((await call('PUT', '/market/business', h.token, { ...profile, phone: '06151 654321' })).body.status, 'pending');
  assert.equal((await call('POST', `/staff/market/businesses/${h.id}/reject`, adm, { reason: 'x' })).body.error, 'validation');
  const rej = (await call('POST', `/staff/market/businesses/${h.id}/reject`, adm, { reason: 'Registernummer passt nicht zur Firma.' })).body;
  assert.equal(rej.status, 'rejected');
  assert.equal((await call('GET', '/market/business', h.token)).body.rejectReason, 'Registernummer passt nicht zur Firma.');
  assert.ok((await call('GET', '/me/export', h.token)).body.haendlerprofil);
});

test('Plattformzahlung (Testmodus): 5 % Gebühr mind. 0,50 €, Geld bis zum Erhalt zurückgehalten, Erstattung bei Storno und Streitfall', async () => {
  const { marketFeeCents } = await import('../src/pricing.ts');
  assert.equal(marketFeeCents(500), 50, 'Mindestgebühr'); assert.equal(marketFeeCents(4000), 200); assert.equal(marketFeeCents(0), 0);
  const s = await newUser(true), k = await newUser(true);
  const up = () => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, s.id, `${u}.jpg`, 'image/jpeg', now()); return u; };
  const mk = async (title: string, price: number, extra: Record<string, any> = {}) => (await call('POST', '/market/items', s.token, item({ title, price, size: 'M', imageIds: [up()], ...extra }))).body;

  // Kauf mit Plattformzahlung: keine Privat-Bestätigung nötig
  const a = await mk('Plattenspieler Dual', 40);
  const p = (await call('POST', `/market/items/${a.id}/buy`, k.token, { handover: 'pickup', paymentMode: 'platform' })).body;
  assert.equal(p.paymentMode, 'platform'); assert.equal(p.payment.lines[1].amount, 2); assert.equal(p.payment.itemTotal, 42);
  assert.equal((await call('POST', `/market/purchases/${p.id}/pay`, k.token, { confirm: true })).body.error, 'state', 'erst nach Annahme');
  await call('POST', `/market/purchases/${p.id}/accept`, s.token);
  let v = (await call('GET', `/market/purchases/${p.id}`, k.token)).body;
  assert.equal(v.mustPay, true); assert.equal(v.canConfirm, false, 'Erhalt erst nach Zahlung');
  assert.equal((await call('POST', `/market/purchases/${p.id}/complete`, s.token)).body.error, 'not_paid', 'Verkäufer übergibt erst nach Zahlung');
  assert.equal((await call('POST', `/market/purchases/${p.id}/pay`, s.token, { confirm: true })).status, 403);
  assert.equal((await call('POST', `/market/purchases/${p.id}/pay`, k.token, {})).body.error, 'confirm');
  v = (await call('POST', `/market/purchases/${p.id}/pay`, k.token, { confirm: true })).body;
  assert.equal(v.paid, true); assert.equal(v.payment.status, 'captured'); assert.equal(v.payment.test, true);
  assert.equal((await call('POST', `/market/purchases/${p.id}/pay`, k.token, { confirm: true })).body.error, 'paid');
  const sv = (await call('GET', `/market/purchases/${p.id}`, s.token)).body;
  assert.equal(sv.payment.payout.status, 'held'); assert.equal(sv.payment.payout.amount, 40); assert.equal(sv.payment.lines.length, 1, 'Verkäufer sieht keine Käufergebühr');
  assert.ok((await call('GET', '/notifications', s.token)).body.some((n: any) => n.title === 'Kauf bezahlt'));
  // Übergabe + Erhalt → Auszahlung freigegeben
  await call('POST', `/market/purchases/${p.id}/complete`, s.token);
  assert.equal((await call('GET', `/market/purchases/${p.id}`, s.token)).body.payment.payout.status, 'held', 'nur Verkäufer bestätigt → weiter zurückgehalten');
  const done = (await call('POST', `/market/purchases/${p.id}/received`, k.token)).body;
  assert.equal(done.status, 'completed');
  assert.equal((await call('GET', `/market/purchases/${p.id}`, s.token)).body.payment.payout.status, 'waiting', 'freigegeben, wartet auf Auszahlungskonto');
  assert.ok(done.history.some((h: any) => /Auszahlung an den Verkäufer freigegeben/.test(h.text)));

  // Storno nach Zahlung → komplette Erstattung, Artikel wieder frei
  const b = await mk('Stehpult Eiche', 120);
  const p2 = (await call('POST', `/market/items/${b.id}/buy`, k.token, { handover: 'pickup', paymentMode: 'platform' })).body;
  await call('POST', `/market/purchases/${p2.id}/accept`, s.token);
  await call('POST', `/market/purchases/${p2.id}/pay`, k.token, { confirm: true });
  const c2 = (await call('POST', `/market/purchases/${p2.id}/cancel`, s.token, { reason: 'Doch verkauft' })).body;
  assert.equal(c2.status, 'cancelled'); assert.equal(c2.payment.payout.status, 'refunded');
  assert.equal((await call('GET', `/market/purchases/${p2.id}`, k.token)).body.payment.status, 'refunded');

  // Streitfall: Team storniert → Erstattung; Verschenktes nur privat
  const c = await mk('Bilderrahmen Set', 10);
  const p3 = (await call('POST', `/market/items/${c.id}/buy`, k.token, { handover: 'pickup', paymentMode: 'platform' })).body;
  await call('POST', `/market/purchases/${p3.id}/accept`, s.token);
  await call('POST', `/market/purchases/${p3.id}/pay`, k.token, { confirm: true });
  assert.equal((await call('GET', `/market/purchases/${p3.id}`, k.token)).body.payment.lines[1].amount, 0.5);
  await call('POST', `/market/purchases/${p3.id}/problem`, k.token, { reason: 'Rahmen ist zerbrochen angekommen' });
  const mod = await staff('mod@test.de');
  const listed = (await call('GET', '/staff/market/purchases?status=disputed', mod)).body.find((x: any) => x.id === p3.id);
  assert.equal(listed.payment.status, 'captured'); assert.equal(listed.payment.payout.status, 'held');
  await call('POST', `/staff/market/purchases/${p3.id}/resolve`, mod, { outcome: 'cancel', note: 'Ware beschädigt, Geld zurück.' });
  assert.equal((await call('GET', `/market/purchases/${p3.id}`, k.token)).body.payment.status, 'refunded');
  const free = await mk('Blumentöpfe', 0, { priceType: 'free' });
  assert.equal((await call('POST', `/market/items/${free.id}/buy`, k.token, { handover: 'pickup', paymentMode: 'platform' })).body.error, 'validation');
});

test('Inserieren ohne bestätigte Handynummer; Kaufen braucht sie weiter', async () => {
  const u = await newUser(false);
  const pid = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', pid, u.id, `${pid}.jpg`, 'image/jpeg', now());
  assert.equal(one('SELECT phone_verified FROM users WHERE id = ?', u.id)!.phone_verified, 0);
  const it = await call('POST', '/market/items', u.token, item({ title: 'Regal ohne Handy', imageIds: [pid] }));
  assert.equal(it.status, 200, JSON.stringify(it.body)); assert.equal(it.body.status, 'active');
  run('UPDATE users SET blocked_at = ? WHERE id = ?', Date.now(), u.id);
  assert.equal((await call('POST', '/market/items', u.token, item({ kind: 'wanted', imageIds: [] }))).status, 403, 'gesperrt');
});

test('Entwürfe: speichern, ändern, nur eigene, Grenze, beim Veröffentlichen gelöscht, Datenauskunft, Kontolöschung', async () => {
  const u = await newUser(false), other = await newUser(false);
  // unvollständig geht, fremde Fotos und unbekannte Felder fallen weg
  const d = await call('POST', '/market/drafts', u.token, { data: { title: 'Sofa', imageIds: [photo(0)], hack: 'x', pickup: true } });
  assert.equal(d.status, 200); assert.equal(d.body.title, 'Sofa'); assert.deepEqual(d.body.images, []); assert.equal(d.body.data.hack, undefined); assert.equal(d.body.data.pickup, true);
  const d2 = await call('POST', '/market/drafts', u.token, { id: d.body.id, data: { title: 'Sofa grau', category: 'moebel' } });
  assert.equal(d2.body.id, d.body.id); assert.equal(d2.body.data.title, 'Sofa grau');
  assert.equal((await call('GET', '/market/drafts', u.token)).body.length, 1);
  assert.equal((await call('GET', `/market/drafts/${d.body.id}`, other.token)).status, 404, 'fremder Entwurf');
  assert.equal((await call('POST', '/market/drafts', other.token, { id: d.body.id, data: { title: 'x' } })).status, 404);
  assert.equal((await call('DELETE', `/market/drafts/${d.body.id}`, other.token)).status, 404);
  assert.equal((await call('GET', '/me/export', u.token)).body.marktplatz.entwuerfe.length, 1, 'Datenauskunft');
  // Grenze 20
  for (let n = 1; n < 20; n++) assert.equal((await call('POST', '/market/drafts', u.token, { data: { title: `E${n}` } })).status, 200);
  assert.equal((await call('POST', '/market/drafts', u.token, { data: {} })).body.error, 'too_many');
  // Veröffentlichen löscht den Entwurf (nur den eigenen)
  const it = await call('POST', '/market/items', u.token, item({ kind: 'wanted', imageIds: [], draftId: d.body.id }));
  assert.equal(it.status, 200, JSON.stringify(it.body));
  assert.equal((await call('GET', `/market/drafts/${d.body.id}`, u.token)).status, 404);
  const od = (await call('POST', '/market/drafts', other.token, { data: { title: 'Bleibt' } })).body.id;
  await call('POST', '/market/items', u.token, item({ kind: 'wanted', imageIds: [], draftId: od }));
  assert.equal((await call('GET', `/market/drafts/${od}`, other.token)).status, 200, 'fremder Entwurf bleibt');
  // Kontolöschung entfernt Entwürfe
  onAccountDeleted(other.id);
  assert.equal(one('SELECT COUNT(*) n FROM item_drafts WHERE user_id = ?', other.id)!.n, 0);
});

test('Gast: ansehen und suchen ohne Konto, Handeln verlangt eine Anmeldung, keine Kontaktdaten sichtbar', async () => {
  const u = await newUser(true), it = (await call('POST', '/market/items', u.token, item({ title: 'Gastlampe', imageIds: [], kind: 'wanted' }))).body;
  const acc = one('SELECT email, phone, last_name FROM users WHERE id = ?', u.id)!;
  for (const url of ['/market/meta', '/market/gallery', '/market/suggest?q=gastlampe', '/market/items?q=gastlampe', `/market/items/${it.id}`, `/market/sellers/${u.id}`]) {
    const r = await call('GET', url); assert.equal(r.status, 200, url);
    const text = JSON.stringify(r.body);
    for (const secret of [acc.email, acc.phone, String(acc.phone).replace(/\D/g, '').slice(-7)]) assert.ok(secret && !text.replace(/ /g, '').includes(String(secret).replace(/ /g, '')), `${url} verrät ${secret}`);
  }
  assert.equal((await call('GET', '/market/items?q=gastlampe')).body.total, 1);
  assert.equal((await call('GET', `/market/items/${it.id}`)).body.seller.name, `${it.seller.name}`, 'nur Vorname und Anfangsbuchstabe');
  const i = `/market/items/${it.id}`;
  for (const [m, url] of [['GET', '/market/my/items'], ['GET', '/market/drafts'], ['POST', '/market/drafts'], ['GET', '/market/favorites'], ['PUT', `/market/favorites/${it.id}`], ['DELETE', `/market/favorites/${it.id}`],
    ['GET', '/market/searches'], ['POST', '/market/searches'], ['POST', '/market/items'], ['PATCH', i], ['DELETE', i], ['POST', `${i}/contact`], ['POST', `${i}/offers`], ['POST', `${i}/buy`], ['POST', `${i}/sold`], ['POST', `${i}/renew`], ['POST', `${i}/promote`],
    ['GET', '/market/purchases'], ['GET', '/market/business'], ['PUT', '/market/business'], ['GET', '/market/payouts']] as const)
    assert.equal((await call(m, url, undefined, m === 'GET' ? undefined : {})).status, 401, `${m} ${url}`);
});
