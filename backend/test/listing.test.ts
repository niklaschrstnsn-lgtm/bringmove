/* Anzeigen-Ausbau 06.12.2026: Angaben je Kategorie, Biete/Suche, Anzahl, Tausch, Gewicht,
 * Werbung (Hochschieben, Hervorheben, Top-Anzeige) mit Testzahlung, kostenloses Verlängern erst kurz vor Ablauf */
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
const k = await login(0), f = await login(1);
const photo = (i: number) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, testAccountId(i), `${u}.jpg`, 'image/jpeg', now()); return u; };
const item = (i: number, over: Record<string, any> = {}) => ({ title: 'Sofa, grau, 3-Sitzer', description: 'Gut erhalten.', category: 'moebel', condition: 'good', priceType: 'fixed', price: 90, zip: '64285', size: 'L', pickup: true, bringmove: true, imageIds: [photo(i)], ...over });

test('Angaben je Kategorie, Anzahl, Tausch, Gewicht: prüfen, anzeigen, durchsuchen', async () => {
  const meta = (await call('GET', '/market/meta')).body;
  assert.ok(meta.attributes.moebel.some((a: any) => a.key === 'width'));
  assert.deepEqual(meta.promotions.map((p: any) => [p.id, p.price]), [['bump', 1.99], ['highlight', 2.99], ['top', 4.99], ['gallery', 7.99]]);
  assert.equal((await call('POST', '/market/items', k, item(0, { attrs: { width: 5000 } }))).status, 400, 'Maß zu groß');
  assert.equal((await call('POST', '/market/items', k, item(0, { quantity: 0 }))).status, 400);
  assert.equal((await call('POST', '/market/items', k, item(0, { weight: 'tonnen' }))).status, 400);
  const it = (await call('POST', '/market/items', k, item(0, { title: 'Ecksofa Wohnlandschaft', quantity: 2, trade: true, weight: 'heavy',
    attrs: { width: '240', height: 85, depth: '160', material: 'Stoff', color: 'Anthrazit', brand: '', unbekannt: 'x', works: 'Ja' } }))).body;
  assert.equal(it.kind, 'offer'); assert.equal(it.quantity, 2); assert.equal(it.trade, true); assert.equal(it.weight, 'heavy');
  assert.deepEqual(it.attrs, { width: 240, height: 85, depth: 160, material: 'Stoff', color: 'Anthrazit' }, 'nur Felder der Kategorie, leere weg');
  assert.deepEqual(it.attributes[0], { label: 'Maße', value: '240 × 85 × 160 cm (B × H × T)' });
  // Suche findet Angaben (Farbe)
  const hit = (await call('GET', '/market/items?q=anthrazit')).body;
  assert.ok(hit.items.some((x: any) => x.id === it.id));
  // Kategorie wechseln → Angaben der neuen Kategorie (Material gibt es bei Elektronik nicht)
  const ch = (await call('PATCH', `/market/items/${it.id}`, k, { category: 'elektronik' })).body;
  assert.deepEqual(ch.attrs, {});
  // Kontaktdaten in Angaben → Prüfung
  const rv = (await call('POST', '/market/items', k, item(0, { attrs: { brand: 'Ruf an 0151 2345678' } }))).body;
  assert.equal(rv.status, 'review');
});

test('Gesuch: ohne Foto und Preis, kein Kauf/Preisvorschlag, nur Nachricht; Filter Biete/Suche', async () => {
  const g = (await call('POST', '/market/items', k, item(0, { kind: 'wanted', title: 'Suche Kinderbett', category: 'kinder', price: '', imageIds: [] }))).body;
  assert.equal(g.kind, 'wanted'); assert.equal(g.price, 0); assert.equal(g.priceType, 'negotiable'); assert.equal(g.image, null);
  assert.equal(g.canBuy, false);
  const other = (await call('GET', `/market/items/${g.id}`, f)).body;
  assert.equal(other.canBuy, false);
  assert.equal((await call('POST', `/market/items/${g.id}/buy`, f, { handover: 'pickup' })).body.error, 'wanted');
  assert.equal((await call('POST', `/market/items/${g.id}/offers`, f, { amount: 5 })).body.error, 'wanted');
  assert.ok((await call('POST', `/market/items/${g.id}/contact`, f)).body.thread);
  const b = (await call('POST', '/market/items', k, item(0, { kind: 'wanted', title: 'Suche Kommode', price: 50, imageIds: [] }))).body;
  assert.equal(b.price, 50, 'Budget');
  const wanted = (await call('GET', '/market/items?kind=wanted')).body.items.map((x: any) => x.id);
  assert.ok(wanted.includes(g.id)); assert.ok(wanted.every((x: string) => one('SELECT kind FROM items WHERE id = ?', x)!.kind === 'wanted'));
  assert.ok((await call('GET', '/market/items?kind=offer')).body.items.every((x: any) => x.kind === 'offer'));
  // Angebot ohne Foto weiterhin nicht erlaubt
  assert.equal((await call('POST', '/market/items', k, item(0, { imageIds: [] }))).status, 400);
});

test('Werbung: Hochschieben, Hervorheben, Top-Anzeige (Testzahlung), Reihenfolge, Konsole, Datenauskunft', async () => {
  const a = (await call('POST', '/market/items', k, item(0, { title: 'Schrank Eiche massiv' }))).body;
  const b = (await call('POST', '/market/items', k, item(0, { title: 'Stuhl Buche' }))).body;
  assert.equal((await call('POST', `/market/items/${a.id}/promote`, f, { kind: 'top', confirm: true })).status, 404, 'nur eigene');
  assert.equal((await call('POST', `/market/items/${a.id}/promote`, k, { kind: 'gold', confirm: true })).status, 400);
  assert.equal((await call('POST', `/market/items/${a.id}/promote`, k, { kind: 'top' })).body.error, 'confirm');
  const top = (await call('POST', `/market/items/${a.id}/promote`, k, { kind: 'top', confirm: true })).body;
  assert.equal(top.test, true); assert.equal(top.amount, 4.99);
  assert.ok(top.item.top); assert.ok(top.item.promotion.topUntil > now() + 6 * 86400_000);
  // Top-Anzeige steht bei „Neueste“ oben, obwohl b neuer ist
  const list = (await call('GET', '/market/items')).body.items;
  assert.equal(list[0].id, a.id); assert.equal(list[0].top, true);
  // Hervorheben zweimal → verlängert
  await call('POST', `/market/items/${b.id}/promote`, k, { kind: 'highlight', confirm: true });
  const h2 = (await call('POST', `/market/items/${b.id}/promote`, k, { kind: 'highlight', confirm: true })).body;
  assert.ok(h2.item.promotion.highlightUntil > now() + 13 * 86400_000); assert.equal(h2.item.highlighted, true);
  // Hochschieben: einmal am Tag
  run('UPDATE items SET published_at = ? WHERE id = ?', now() - 5 * 86400_000, b.id);
  const bump = (await call('POST', `/market/items/${b.id}/promote`, k, { kind: 'bump', confirm: true })).body;
  assert.ok(bump.item.publishedAt > now() - 5000);
  assert.equal((await call('POST', `/market/items/${b.id}/promote`, k, { kind: 'bump', confirm: true })).body.error, 'too_soon');
  assert.equal(h2.item.promotion.history.length, 2);
  // Nicht für Inserate in Prüfung
  const rv = (await call('POST', '/market/items', k, item(0, { description: 'www.example.de' }))).body;
  assert.equal((await call('POST', `/market/items/${rv.id}/promote`, k, { kind: 'bump', confirm: true })).body.error, 'not_active');
  // Konsole
  createStaff({ email: 'owner@test.de', password: TEST_PASSWORD, firstName: 'O', lastName: 'W', role: 'owner' });
  const st = (await call('POST', '/staff/login', undefined, { email: 'owner@test.de', password: TEST_PASSWORD })).body.token;
  const pr = (await call('GET', '/staff/market/promotions', st)).body;
  assert.equal(pr.count30, 4); assert.equal(pr.sum30, 4.99 + 2.99 + 2.99 + 1.99);
  // Datenauskunft
  const ex = (await call('GET', '/me/export', k)).body;
  assert.equal(ex.marktplatz?.werbung?.length ?? ex.werbung?.length, 4);
});

test('Verlängern kostenlos erst ab 7 Tage vor Ablauf', async () => {
  const a = (await call('POST', '/market/items', k, item(0, { title: 'Regal weiß' }))).body;
  assert.equal((await call('POST', `/market/items/${a.id}/renew`, k)).body.error, 'too_early');
  run('UPDATE items SET expires_at = ? WHERE id = ?', now() + 3 * 86400_000, a.id);
  assert.equal((await call('POST', `/market/items/${a.id}/renew`, k)).status, 200);
});

test('Werbung: höchstens 3 Top-Anzeigen oben (wechselnd), Beleg, Erinnerung, anteilige Erstattung nur bei Entfernung durch das Team', async () => {
  const { pickTops } = await import('../src/market.ts');
  const { runDueJobs } = await import('../src/jobs.ts');
  run('UPDATE items SET top_until = NULL, created_at = created_at - 2 * 86400000'); // Tagesgrenze für neue Inserate
  const ids: string[] = [];
  for (let n = 0; n < 5; n++) {
    const it = (await call('POST', '/market/items', k, item(0, { title: `Topartikel Nummer ${n}` }))).body;
    await call('POST', `/market/items/${it.id}/promote`, k, { kind: 'top', confirm: true }); ids.push(it.id);
  }
  const fresh = (await call('POST', '/market/items', k, item(0, { title: 'Ganz neuer Artikel' }))).body;
  const list = (await call('GET', '/market/items')).body;
  assert.equal(list.items.slice(0, 3).every((x: any) => x.top), true, 'drei Top-Anzeigen oben');
  assert.equal(list.items[3].id, fresh.id, 'danach die neueste normale Anzeige');
  assert.equal(new Set(list.items.map((x: any) => x.id)).size, list.items.length, 'keine doppelten');
  assert.ok(ids.every(x => list.items.some((y: any) => y.id === x)), 'alle Top-Anzeigen bleiben in der Liste');
  // Wechsel: über einige Stunden kommt jede Top-Anzeige einmal nach oben
  const seen = new Set<string>(); for (let h = 0; h < 48; h++) pickTops(ids.map(id => ({ id })), h * 3600_000).forEach(x => seen.add(x.id));
  assert.equal(seen.size, 5);

  // Beleg nur für den Käufer
  const hist = (await call('GET', `/market/items/${ids[0]}`, k)).body.promotion.history;
  const rc = (await call('GET', `/market/promotions/${hist[0].id}/receipt`, k)).body;
  assert.match(rc.number, /^BM-W-\d{4}-/); assert.equal(rc.amount, 4.99); assert.equal(rc.test, true); assert.equal(rc.label, 'Top-Anzeige');
  assert.equal((await call('GET', `/market/promotions/${hist[0].id}/receipt`, f)).status, 404);

  // Erinnerung einen Tag vor Ablauf (einmal)
  const soon = now() + 3600_000; // ein Zeitpunkt für beide (zwei now()-Aufrufe können eine Millisekunde auseinanderliegen)
  run('UPDATE item_promotions SET ends_at = ? WHERE id = ?', soon, hist[0].id);
  run('UPDATE items SET top_until = ? WHERE id = ?', soon, ids[0]);
  await runDueJobs(true); await runDueJobs(true);
  assert.equal(one(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND title = 'Top-Anzeige läuft morgen ab'`, testAccountId(0))!.n, 1);

  // Team entfernt ids[1] → volle Erstattung (gerade gekauft); eigenes Löschen von ids[2] → keine Erstattung
  createStaff({ email: 'mod@test.de', password: TEST_PASSWORD, firstName: 'M', lastName: 'D', role: 'owner' });
  const st = (await call('POST', '/staff/login', undefined, { email: 'mod@test.de', password: TEST_PASSWORD })).body.token;
  run('UPDATE item_promotions SET created_at = ?, ends_at = ? WHERE item_id = ?', now() - 3.5 * 86400_000, now() + 3.5 * 86400_000, ids[1]);
  assert.equal((await call('POST', `/staff/market/items/${ids[1]}/remove`, st, { reason: 'Verstoß gegen die Regeln' })).status, 200);
  const p1 = one('SELECT * FROM item_promotions WHERE item_id = ?', ids[1])!;
  assert.equal(p1.status, 'partly_refunded'); assert.ok(Math.abs(p1.refunded_cents - 249) <= 1, `halbe Laufzeit → halber Betrag (${p1.refunded_cents})`);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND body LIKE '%erstatten wir dir 2,49 €%'`, testAccountId(0)));
  await call('DELETE', `/market/items/${ids[2]}`, k);
  assert.equal(one('SELECT status FROM item_promotions WHERE item_id = ?', ids[2])!.status, 'captured');
  const pr = (await call('GET', '/staff/market/promotions', st)).body;
  assert.ok(pr.items.some((x: any) => x.refunded > 0));
});

test('Galerie: nur gebuchte Inserate mit Foto, wechselnde Reihenfolge, Ende', async () => {
  const { GALLERY_MAX, pickTops } = await import('../src/market.ts');
  const list = async () => (await call('GET', '/market/gallery')).body.items as any[]; assert.deepEqual(await list(), []);
  const a = one(`SELECT id, seller_id FROM items WHERE status = 'active' AND deleted_at IS NULL AND expires_at > ? LIMIT 1`, now())!; run('UPDATE items SET gallery_until = ? WHERE id = ?', now() + 1000_000, a.id);
  const g = await list(); assert.deepEqual(g.map(i => i.id), one('SELECT 1 FROM item_images WHERE item_id = ?', a.id) ? [a.id] : []);
  run('UPDATE items SET gallery_until = ? WHERE id = ?', now() - 1, a.id); assert.deepEqual(await list(), []);
  const many = Array.from({ length: 14 }, (_, i) => ({ id: 'x' + i })), h = 3600_000; assert.equal(pickTops(many, 0, GALLERY_MAX).length, 10); assert.equal(new Set([0, 1].flatMap(k => pickTops(many, k * h, GALLERY_MAX).map(x => x.id))).size, 14); // nach zwei Stunden war jeder dran
});
