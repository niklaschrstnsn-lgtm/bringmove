/* Ausbau 06.12.2026: Suchaufträge, Hintergrundaufgaben, Sammel-E-Mail, Kontaktdaten-Hinweis im Chat,
 * Foto-Metadaten, Servicegebiete, Preisempfehlung mit Mindestpreis, automatische Ticket-Einordnung */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD, testAccountId } = await import('./fixtures.ts');
const { run, one, all, id, now } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { runDueJobs } = await import('../src/jobs.ts');
const { stripMetadata } = await import('../src/images.ts');
const { classifyCase } = await import('../src/triage.ts');
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => { const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.statusCode, body: r.json() }; };
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1), firm = await login(2);
const photo = (i: number) => { const u = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, testAccountId(i), `${u}.jpg`, 'image/jpeg', now()); return u; };
const item = (i: number, over: Record<string, any> = {}) => ({ title: 'Sofa, grau, 3-Sitzer', description: 'Gut erhalten.', category: 'moebel', condition: 'good', priceType: 'fixed', price: 90, zip: '64285', size: 'L', pickup: true, bringmove: true, imageIds: [photo(i)], ...over });
createStaff({ email: 'chefin@test.de', password: TEST_PASSWORD, firstName: 'Che', lastName: 'Fin', role: 'owner' });
createStaff({ email: 'sup@test.de', password: TEST_PASSWORD, firstName: 'Su', lastName: 'Port', role: 'support' });
const staff = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: TEST_PASSWORD })).body.token as string;
const meta = (await call('GET', '/meta')).body;
const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const order = (over: Record<string, any> = {}) => ({ title: 'Kommode', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3], ...over });

test('Suchaufträge: speichern, neue Treffer melden (nicht eigene, nur passende), gesehen, löschen', async () => {
  // Fahrer-Konto sucht ein Sofa bis 100 € im Umkreis von 5 km um Mitte
  assert.equal((await call('POST', '/market/searches', undefined, { query: { q: 'sofa' } })).status, 401);
  const s = (await call('POST', '/market/searches', f, { query: { q: 'Sofa', max: '100', zip: '64283', radius: '5', unbekannt: 'x', cat: 'gibtsnicht' } })).body;
  assert.deepEqual(s.query, { q: 'Sofa', max: '100', zip: '64283', radius: '5' }, 'nur gültige Felder');
  assert.equal(s.name, '„Sofa“'); assert.match(s.summary, /bis 100 € · 5 km um Darmstadt-Mitte/); assert.equal(s.newCount, 0);
  assert.equal((await call('POST', '/market/searches', f, { query: { radius: '5', zip: '64283', max: '100', q: 'Sofa' } })).body.error, 'duplicate');

  // Passendes Inserat einer anderen Person → Treffer + Benachrichtigung
  const sofa = (await call('POST', '/market/items', k, item(0))).body;
  let n = all(`SELECT * FROM notifications WHERE user_id = ? AND type = 'saved_search'`, testAccountId(1));
  assert.equal(n.length, 1); assert.match(n[0].title, /Neuer Treffer für „Sofa“/); assert.match(n[0].body, /Sofa, grau/);
  assert.deepEqual(JSON.parse(n[0].data).link, { screen: 'market/search', params: { id: s.id } });
  // Zu teuer, falsche Suche, eigenes Inserat → kein Treffer
  await call('POST', '/market/items', k, item(0, { title: 'Ledersofa', price: 400 }));
  await call('POST', '/market/items', k, item(0, { title: 'Stehlampe', category: 'deko', size: 'M' }));
  await call('POST', '/market/items', f, item(1, { title: 'Sofa vom Suchenden selbst', price: 20 }));
  // Zweiter Treffer innerhalb einer Stunde: gezählt, aber keine zweite Benachrichtigung
  await call('POST', '/market/items', k, item(0, { title: 'Schlafsofa', price: 60 }));
  runDueJobs(true);
  n = all(`SELECT * FROM notifications WHERE user_id = ? AND type = 'saved_search'`, testAccountId(1));
  assert.equal(n.length, 1, 'höchstens eine Benachrichtigung pro Stunde');
  let list = (await call('GET', '/market/searches', f)).body;
  assert.equal(list[0].newCount, 2);
  assert.equal(one('SELECT COUNT(*) n FROM saved_search_hits WHERE search_id = ?', s.id)!.n, 2);
  // Gesehen → 0; Umkreis: Inserat weit weg (Pfungstadt, > 5 km) zählt nicht
  assert.equal((await call('POST', `/market/searches/${s.id}/seen`, f)).body.newCount, 0);
  await call('POST', '/market/items', k, item(0, { title: 'Sofa Pfungstadt', price: 50, zip: '64319' }));
  assert.equal((await call('GET', '/market/searches', f)).body[0].newCount, 0, 'außerhalb des Umkreises');
  // Nach einer Stunde wieder Benachrichtigung
  run('UPDATE saved_searches SET last_notified_at = ? WHERE id = ?', now() - 2 * 3600_000, s.id);
  await call('POST', '/market/items', k, item(0, { title: 'Ecksofa', price: 99 }));
  assert.equal(all(`SELECT * FROM notifications WHERE user_id = ? AND type = 'saved_search'`, testAccountId(1)).length, 2);
  // Stummschalten
  await call('PATCH', `/market/searches/${s.id}`, f, { notify: false });
  run('UPDATE saved_searches SET last_notified_at = NULL WHERE id = ?', s.id);
  await call('POST', '/market/items', k, item(0, { title: 'Sofa mit Hocker', price: 80 }));
  assert.equal(all(`SELECT * FROM notifications WHERE user_id = ? AND type = 'saved_search'`, testAccountId(1)).length, 2, 'stumm');
  assert.equal((await call('GET', '/market/searches', f)).body[0].newCount, 2, 'Treffer werden trotzdem gezählt');
  // Fremde dürfen nichts ändern; Datenauskunft enthält Suchaufträge; Löschen
  assert.equal((await call('DELETE', `/market/searches/${s.id}`, firm)).status, 404);
  const exp = (await call('GET', '/me/export', f)).body;
  assert.equal(exp.marktplatz.suchauftraege[0].name, '„Sofa“');
  assert.equal((await call('DELETE', `/market/searches/${s.id}`, f)).status, 200);
  list = (await call('GET', '/market/searches', f)).body;
  assert.equal(list.length, 0);
  assert.ok(sofa.id);
});

test('Hintergrundaufgaben: laufen, werden protokolliert und sind in der Konsole sichtbar', async () => {
  const ran = runDueJobs(true);
  for (const name of ['orders.expire', 'market.tick', 'market.searches', 'email.digest', 'ratelimit.cleanup']) assert.ok(ran.includes(name), name);
  assert.deepEqual(runDueJobs(), [], 'nichts fällig direkt danach');
  const owner = await staff('chefin@test.de'), sup = await staff('sup@test.de');
  const jobs = (await call('GET', '/staff/jobs', owner)).body;
  assert.ok(jobs.every((j: any) => j.runs >= 1 && !j.lastError && !j.overdue));
  assert.equal((await call('GET', '/staff/jobs', sup)).status, 403, 'Statistik erst ab Administration');
  assert.equal((await call('POST', '/staff/jobs/run', owner)).status, 200);
});

test('Sammel-E-Mail für Konten ohne Push; nicht mit Push, nicht abbestellt, höchstens alle 3 Stunden', async () => {
  const uid = testAccountId(0);
  const mails = () => all(`SELECT * FROM email_outbox WHERE template = 'digest' AND to_email = ?`, TEST_ACCOUNTS[0].email);
  run('UPDATE notifications SET emailed_at = ?', now());
  const add = (title: string, minsAgo: number) => run('INSERT INTO notifications (id,user_id,type,title,body,data,important,created_at) VALUES (?,?,?,?,?,?,0,?)', id('n'), uid, 'message', title, 'Text', '{}', now() - minsAgo * 60_000);
  add('Neue Nachricht von Fahrer T.', 30); add('Neues Angebot', 20); add('Ganz frisch', 1);
  runDueJobs(true);
  assert.equal(mails().length, 1);
  assert.match(mails()[0].subject, /2 neue Benachrichtigungen/);
  assert.match(mails()[0].body_text, /Neue Nachricht von Fahrer T\./);
  assert.doesNotMatch(mails()[0].body_text, /Ganz frisch/, 'jünger als 15 Minuten');
  // Innerhalb von 3 Stunden keine zweite Mail; die frische Meldung wartet
  run('UPDATE notifications SET created_at = ? WHERE title = ?', now() - 20 * 60_000, 'Ganz frisch');
  runDueJobs(true);
  assert.equal(mails().length, 1);
  assert.ok(one('SELECT 1 FROM notifications WHERE title = ? AND emailed_at IS NULL', 'Ganz frisch'), 'bleibt für die nächste Sammel-E-Mail');
  // Gelesen → wird nicht mehr verschickt
  run('UPDATE email_outbox SET created_at = ? WHERE template = ?', now() - 4 * 3600_000, 'digest');
  run('UPDATE notifications SET read = 1 WHERE title = ?', 'Ganz frisch');
  runDueJobs(true);
  assert.equal(mails().length, 1, 'gelesene Meldungen lösen keine Mail aus');
  // Mit Push-Token oder abbestellt: keine Mail
  add('Mit Push', 30);
  run('INSERT INTO push_tokens (token, user_id, platform, created_at) VALUES (?,?,?,?)', 'ExponentPushToken[x]', uid, 'ios', now());
  runDueJobs(true);
  assert.equal(mails().length, 1);
  run('DELETE FROM push_tokens WHERE user_id = ?', uid);
  await call('PATCH', '/me', k, { settings: { emails: false } });
  assert.equal((await call('GET', '/me', k)).body.settings.emails, false);
  add('Abbestellt', 30);
  runDueJobs(true);
  assert.equal(mails().length, 1);
  await call('PATCH', '/me', k, { settings: { emails: true } });
  // Ansicht „Einfach & groß“ bleibt am Konto und lässt die übrigen Einstellungen stehen
  const easy = (await call('PATCH', '/me', k, { settings: { easy: true } })).body.settings;
  assert.deepEqual([easy.easy, easy.emails], [true, true]);
  assert.equal((await call('GET', '/me', k)).body.settings.easy, true);
  await call('PATCH', '/me', k, { settings: { easy: false } });
  assert.equal((await call('GET', '/me', k)).body.settings.easy, false);
  // Design der App: nur bekannte Namen, alles andere lässt die Einstellung unverändert
  await call('PATCH', '/me', k, { settings: { design: 'dunkel' } });
  assert.equal((await call('GET', '/me', k)).body.settings.design, 'dunkel');
  await call('PATCH', '/me', k, { settings: { design: 'neon' } });
  assert.equal((await call('GET', '/me', k)).body.settings.design, 'dunkel');
});

test('Chat-Filter vor der Buchung: Kontaktdaten, Links und Umgehungsversuche werden nicht zugestellt', async () => {
  const it = (await call('POST', '/market/items', k, item(0, { title: 'Bücherregal', category: 'moebel' }))).body;
  const thread = encodeURIComponent(`item:${it.id}:${testAccountId(1)}`);
  assert.equal((await call('POST', `/threads/${thread}/messages`, f, { body: 'Ist das Regal noch da?' })).status, 200);
  const r = await call('POST', `/threads/${thread}/messages`, f, { body: 'Ruf mich an: 0151 2345 6789 oder per WhatsApp' });
  assert.equal(r.body.error, 'contact_blocked'); assert.match(r.body.message, /Telefonnummer, Kontakt oder Zahlung/);
  assert.equal((await call('POST', `/threads/${thread}/messages`, k, { body: 'Überweis bitte vorab an DE89 3704 0044 0532 0130 00' })).body.error, 'contact_blocked');
  assert.equal(all('SELECT * FROM messages WHERE thread = ?', decodeURIComponent(thread)).length, 1, 'nur die harmlose Nachricht');
  // Support-Chat: kein Filter
  assert.equal((await call('POST', `/threads/${encodeURIComponent(`support:${testAccountId(0)}`)}/messages`, k, { body: 'Meine Nummer ist 0151 2345 6789' })).status, 200);
});

test('Foto-Metadaten: JPEG verliert Exif/GPS (Drehung bleibt), PNG verliert Textblöcke, Unbekanntes bleibt', () => {
  // JPEG: SOI, APP0 (JFIF), APP1 Exif (Little Endian, Orientierung 6 + GPS-Zeiger), Kommentar, SOS + Daten, EOI
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 2, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0x25, 0x88, 4, 0, 1, 0, 0, 0, 0x26, 0, 0, 0, 0, 0, 0, 0,
    ...Array.from('GPS 49.87N 8.65E', c => c.charCodeAt(0))];
  const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const jpeg = new Uint8Array([0xff, 0xd8, ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), ...seg(0xe1, exif), ...seg(0xfe, Array.from('Kamera XY', c => c.charCodeAt(0))),
    0xff, 0xda, 0, 2, 1, 2, 3, 4, 0xff, 0xd9]);
  const out = stripMetadata(jpeg), txt = String.fromCharCode(...out);
  assert.ok(!txt.includes('GPS') && !txt.includes('Kamera'), 'Standort und Kommentar entfernt');
  assert.ok(txt.includes('JFIF'), 'JFIF bleibt');
  assert.deepEqual([...out.slice(-10)], [...jpeg.slice(-10)], 'Bilddaten unverändert');
  // Orientierung 6 steht im neuen, minimalen Exif-Block
  const i = txt.indexOf('Exif');
  assert.ok(i > 0); assert.equal(out[i + 6], 0x4d, 'Big Endian'); assert.equal(out[i + 6 + 10], 0x01); assert.equal(out[i + 6 + 11], 0x12); assert.equal(out[i + 6 + 19], 6);
  // Ohne Orientierung (bzw. = 1) gar kein Exif mehr
  const plain = new Uint8Array([0xff, 0xd8, ...seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 0]), 0xff, 0xda, 0, 2, 9, 0xff, 0xd9]);
  assert.ok(!String.fromCharCode(...stripMetadata(plain)).includes('Exif'));
  // PNG: tEXt fällt weg, IHDR/IDAT/IEND bleiben
  const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...Array.from(type, c => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]), ...chunk('tEXt', Array.from('Author\0Max', c => c.charCodeAt(0))), ...chunk('IDAT', [1, 2]), ...chunk('IEND', [])]);
  const p = String.fromCharCode(...stripMetadata(png));
  assert.ok(!p.includes('tEXt') && !p.includes('Max') && p.includes('IHDR') && p.includes('IDAT') && p.includes('IEND'));
  // Kaputte/unbekannte Daten bleiben unverändert
  const junk = new Uint8Array([1, 2, 3, 4, 5]);
  assert.equal(stripMetadata(junk), junk);
  const broken = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x40, 0]);
  assert.equal(stripMetadata(broken), broken);
});

test('Servicegebiete: Darmstadt ist Gebiet 1; pausiert → keine neuen Aufträge und Inserate', async () => {
  const areas = (await call('GET', '/service-areas')).body;
  assert.equal(areas.length, 1); assert.equal(areas[0].id, 'darmstadt'); assert.ok(areas[0].districts.some((d: any) => d.zip === '64283'));
  const owner = await staff('chefin@test.de'), sup = await staff('sup@test.de');
  assert.equal((await call('POST', '/staff/service-areas/darmstadt/active', sup, { active: false })).status, 403, 'nur Inhaber');
  assert.equal((await call('POST', '/staff/service-areas/darmstadt/active', owner, { active: false })).status, 200);
  assert.equal((await call('GET', '/service-areas')).body.length, 0);
  const r = await call('POST', '/orders', k, order());
  assert.equal(r.body.error, 'service_area'); assert.match(r.body.message, /gerade keine neuen Aufträge/);
  assert.equal((await call('POST', '/market/items', k, item(0))).body.error, 'service_area');
  assert.equal((await call('POST', '/staff/service-areas/darmstadt/active', owner, { active: true })).status, 200);
  assert.equal((await call('POST', '/orders', k, order())).status, 200);
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'Servicegebiet pausiert'`));
});

test('Preisempfehlung mit Entfernung – unverbindlich, ohne Mindestpreis', async () => {
  // Bessungen → Pfungstadt (weiter als 4 km) kostet mehr als Bessungen → Mitte
  const near = (await call('POST', '/orders', k, order({ title: 'Kommode nah' }))).body;
  const far = (await call('POST', '/orders', k, order({ title: 'Kommode weit', dropZip: '64319', dropStreet: 'Eberstädter Straße 3' }))).body;
  await call('POST', '/driver/online', f, { online: true });
  const job = async (oid: string) => (await call('GET', `/orders/${oid}`, f)).body;
  const a = await job(near.id), b = await job(far.id);
  assert.ok(b.priceHint.km > a.priceHint.km);
  assert.equal(a.priceHint.min, 18 + Math.min(15, Math.round(Math.max(0, a.priceHint.km - 4))));
  assert.ok(b.priceHint.min > a.priceHint.min, JSON.stringify([a.priceHint, b.priceHint]));
  // Nur Empfehlung: kein Mindestpreis, der Kurier legt seinen Preis frei fest
  assert.equal(a.priceHint.floor, undefined);
  assert.equal((await call('POST', `/orders/${near.id}/offer`, f, { price: 4 })).status, 200);
  assert.equal((await call('POST', `/orders/${near.id}/offer`, f, { price: 350, helpers: 1 })).status, 200);
});

test('Support-Fälle werden automatisch eingeordnet (Kategorie für Textbausteine, Start-Priorität)', async () => {
  assert.deepEqual(classifyCase('Sonstiges', 'Mir wurde die Zahlung doppelt abgebucht, bitte erstatten.'), { category: 'Zahlung', priority: 'high' });
  assert.deepEqual(classifyCase('Gegenstand beschädigt', 'Die Tür ist zerkratzt.'), { category: 'Auftrag', priority: 'high' });
  assert.deepEqual(classifyCase('Fahrer nicht erschienen / zu spät', 'Niemand kam.'), { category: 'Fahrer', priority: 'normal' });
  assert.deepEqual(classifyCase('Sonstiges', 'Ich komme nicht in mein Konto, Passwort geht nicht.'), { category: 'Konto', priority: 'normal' });
  assert.deepEqual(classifyCase('Fahrer nicht erschienen / zu spät', 'Der Fahrer hat mich bedroht.'), { category: 'Fahrer', priority: 'urgent' }, 'Gefahr im Text hebt die Priorität');
  assert.deepEqual(classifyCase('Sonstiges', 'Nur eine Frage zur App.'), { category: 'Allgemein', priority: 'normal' });
  const c = (await call('POST', '/cases', k, { type: 'Sonstiges', description: 'Die Testzahlung wurde doppelt abgebucht.' })).body;
  const owner = await staff('chefin@test.de');
  const t = (await call('GET', `/staff/tickets/${c.id}`, owner)).body;
  assert.equal(t.category, 'Zahlung'); assert.equal(t.priority, 'high');
});
