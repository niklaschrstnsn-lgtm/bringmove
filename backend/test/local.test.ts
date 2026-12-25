/* BringMove Local (local.ts, localpage.ts): Rechte, Entwurf, Bestätigung, Prüfung, öffentliche Seite, Übersichten, Zählung, Sicherheit */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.PUBLIC_URL = 'https://test.example';
const { buildApp } = await import('../src/app.ts');
const { all, one, run, now } = await import('../src/db.ts');
const { config } = await import('../src/config.ts');
const { createStaff } = await import('../src/staff.ts');
const { localExport, slugify, sourceOf } = await import('../src/local.ts');
const { cockpit } = await import('../src/cockpit.ts');
const { exportUserData } = await import('../src/privacy.ts');
const { BRANCHES, PALETTES, SECTIONS, TOPICS, iconFor, orderOf } = await import('../src/localdesign.ts');
const { ICONS } = await import('../src/localicons.ts');
import type { Colors } from '../src/localdesign.ts';
const { confirmContact } = await import('./fixtures.ts');
const app = await buildApp();
const profile = { name: 'Testblumen', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 1234567', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true };
const UA = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari' };
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
const page = (url: string, headers: Record<string, string> = {}) => app.inject({ url, headers });
let n = 0;
async function user(confirmed = true) {
  const r = await call('POST', '/auth/register', undefined, { role: 'shop', email: `local${++n}@test.de`, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Lena', lastName: 'Test', phone: `0151 ${5000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  if (confirmed) { confirmContact(r.body.user.id); run('UPDATE users SET phone_verified = 1 WHERE id = ?', r.body.user.id); }
  return { token: r.body.token as string, id: r.body.user.id as string };
}
const upload = (uid: string, file = `f${++n}.jpg`) => { const u = `up_t${n}_${uid}`; run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', u, uid, file, 'image/jpeg', now()); return u; };
const mine = (t: string) => call('GET', '/local/mine', t).then(r => r.body.site);
const put = (t: string, doc: any) => call('PUT', '/local/mine', t, { doc });
const publish = (t: string, confirm: unknown = true) => call('POST', '/local/mine/publish', t, { confirm });
const full = (d: any, name: string, extra: any = {}) => ({ ...d, name, about: { text: 'Wir sind ein Geschäft für den Test und schreiben hier genug, damit die Seite etwas erzählt. Komm gern vorbei.', image: null },
  contact: { ...d.contact, street: 'Musterweg 1', phone: '06151 1234567', email: 'laden@test.de', website: '' }, hours: { mo: [['09:00', '18:00']], sa: [['10:00', '14:00']] },
  imprint: { company: name, legalForm: 'Einzelunternehmen', representative: 'Berta Test', registerCourt: '', registerNo: '', vatId: '' }, ...extra });
/** Fertig ausgefüllte Seite; go = veröffentlicht und vom Team freigegeben */
async function site(name: string, { branch = 'flowers', zip = '64283', extra = {}, go = true }: { branch?: string; zip?: string; extra?: any; go?: boolean } = {}) {
  const o = await user(), c = await call('POST', '/local/mine', o.token, { branch, name, zip }); assert.equal(c.status, 200, JSON.stringify(c.body));
  const p = await put(o.token, full(c.body.site.draft, name, extra)); assert.equal(p.status, 200, JSON.stringify(p.body)); assert.deepEqual(p.body.site.missing, []);
  if (go) { assert.equal((await publish(o.token)).body.site.status, 'review'); assert.ok(waitingInCockpit() > 0, 'Cockpit zeigt die wartende Seite'); const ok = await review(o.id, true); assert.equal(ok.status, 200); }
  const s = await mine(o.token); return { ...o, sid: one('SELECT id FROM local_sites WHERE owner_id = ?', o.id)!.id as string, slug: s.url?.split('/').pop() as string, s };
}
createStaff({ email: 'local-admin@test.de', password: 'Moderation!Test1', firstName: 'Ada', lastName: 'Test', role: 'admin' });
createStaff({ email: 'local-support@test.de', password: 'Moderation!Test1', firstName: 'Sam', lastName: 'Test', role: 'support' });
const login = async (email: string) => (await call('POST', '/staff/login', undefined, { email, password: 'Moderation!Test1' })).body.token as string;
const admin = await login('local-admin@test.de'), support = await login('local-support@test.de');
const review = (uid: string, ok: boolean, reason?: string, t = admin) => call('POST', `/staff/local/${one('SELECT id FROM local_sites WHERE owner_id = ?', uid)!.id}/review`, t, { ok, reason });

const waitingInCockpit = () => cockpit(['market.read']).todo.find(t => t.href === '#/market/sites')?.n ?? 0;

test('Gestaltung: Farben sind gut lesbar, Vorlagen sind vollständig', () => {
  const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const p of Object.values(PALETTES)) { assert.ok(ratio(p.main, '#ffffff') >= 4.5, p.name); assert.ok(ratio(p.main, p.soft) >= 4.5, p.name + ' auf hell'); assert.ok(ratio('#565d68', p.soft) >= 4.5, p.name + ' Nebentext');
    const c = p as Colors; for (const [a, b, what] of [[c.on, c.btn, 'Knopf'], ['#ffffff', c.deep, 'dunkle Fläche'], [c.onBan ?? '#ffffff', c.ban ?? c.deep, 'Banner']]) assert.ok(ratio(a, b) >= 4.5, `${c.name} ${what} ${ratio(a, b)}`);
    if (c.band && c.on !== '#FFFFFF') assert.ok(ratio(c.btn, c.deep) >= 3, c.name + ' Symbole'); }
  for (const b of Object.values(BRANCHES)) { for (const [text, icon] of [...b.ideas, ...b.perks]) assert.ok(text.length <= 40 && ICONS[icon], text); assert.ok(ICONS[b.icon] && b.headline.length <= 60 && b.tagline.length <= 90 && b.closing.length <= 60 && b.perks.length >= 4, b.name); assert.doesNotMatch(b.headline + b.tagline + b.closing, /seit \d|beste|günstigste|Nr\. ?1|garantiert/i); }
  for (const [k, b] of Object.entries(BRANCHES)) { assert.deepEqual([...orderOf(k)].sort(), Object.keys(SECTIONS).sort(), k); assert.ok(b.ideas.length >= 3); assert.equal(b.slug, slugify(b.slug)); }
  assert.equal(new Set(Object.values(BRANCHES).map(b => b.slug)).size, Object.keys(BRANCHES).length);
  assert.equal(new Set(TOPICS.map(t => t.slug)).size, TOPICS.length);
});

test('Anlegen, speichern, falsche Angaben gehen nicht verloren, aber auch nicht auf die Seite', async () => {
  const o = await user();
  assert.equal((await call('GET', '/local/mine')).status, 401);
  assert.equal((await call('GET', '/local/mine', o.token)).body.site, null);
  assert.equal((await call('POST', '/local/mine', o.token, { branch: 'nix', name: 'Test', zip: '64283' })).status, 400);
  assert.equal((await call('POST', '/local/mine', o.token, { branch: 'bakery', name: 'Test', zip: '00000' })).status, 400);
  const s = (await call('POST', '/local/mine', o.token, { branch: 'bakery', name: 'Backstube Test', zip: '64283' })).body.site;
  assert.equal(s.draft.contact.city, 'Darmstadt'); assert.equal(s.draft.palette, BRANCHES.bakery.palette); assert.equal(s.status, 'draft'); assert.equal(s.url, null);
  assert.deepEqual(s.draft.services, [], 'Vorschläge der Vorlage stehen nie von allein auf der Seite');
  assert.equal((await call('POST', '/local/mine', o.token, { branch: 'bakery', name: 'Zwei', zip: '64283' })).body.error, 'exists');
  const r = (await put(o.token, { ...s.draft, hours: { mo: [['18:00', '09:00']] }, contact: { ...s.draft.contact, website: 'javascript:alert(1)' }, social: { instagram: '@backstube.test', facebook: 'https://boese.example/x', whatsapp: '0151 2345678' }, palette: 'neon',
    services: [{ name: '' }, { name: 'Brot', text: 'x'.repeat(500) }], highlights: Array.from({ length: 20 }, (_, i) => ({ name: 'H' + i })), sections: [{ id: 'gallery', on: true, title: 'Bilder' }, { id: 'gallery', on: true }, { id: 'quatsch', on: true }] })).body.site;
  assert.deepEqual(Object.keys(r.issues).sort(), ['contact.website', 'hours', 'social.facebook']);
  assert.equal(r.draft.contact.website, ''); assert.equal(r.draft.social.instagram, 'https://www.instagram.com/backstube.test'); assert.equal(r.draft.palette, BRANCHES.bakery.palette);
  assert.equal(r.draft.services.length, 1); assert.equal(r.draft.services[0].text.length, 200); assert.equal(r.draft.highlights.length, 8);
  assert.equal(r.draft.sections[0].id, 'gallery'); assert.equal(r.draft.sections.length, Object.keys(SECTIONS).length);
});

test('Beim Anlegen passt das Design zur Branche, Vorteile werden nur vorgeschlagen, Angaben aus dem Laden kommen mit', async () => {
  const o = await user(); run(`INSERT INTO shops (id, owner_id, name, category, description, zip, hours, logo_id, created_at, updated_at) VALUES ('shp_t', ?, 'Salon Test', 'services', 'Wir schneiden Haare.', '64283', '{"mo":[["09:00","18:00"]]}', ?, ?, ?)`, o.id, upload(o.id), now(), now());
  const r = (await call('POST', '/local/mine', o.token, { branch: 'beauty', name: 'Salon Test', zip: '64283' })).body, d = r.site.draft;
  assert.deepEqual([d.palette, d.headline, d.perks, d.about.text, d.hours.mo[0][0]], ['pink', BRANCHES.beauty.headline, [], 'Wir schneiden Haare.', '09:00']); assert.ok(d.logo);
  assert.ok(r.options.branches.find((b: any) => b.id === 'beauty').perks.every((p: any) => r.options.icons[p.icon]), 'der Editor kennt jedes Symbol');
  const s = (await put(o.token, { ...d, headline: 'x'.repeat(90), action: { kind: 'route', label: 'So kommst du her' }, perks: [{ text: 'Parkplätze', icon: 'car' }, { text: '', icon: 'car' }, { text: 'Hübsch', icon: 'quatsch' }, { text: 'a' }, { text: 'b' }, { text: 'c' }], services: [{ name: 'Haarschnitt', image: d.logo }] })).body.site;
  assert.equal(s.draft.headline.length, 60); assert.deepEqual(s.draft.action, { kind: 'route', label: 'So kommst du her' }); assert.deepEqual(s.draft.perks.map((p: any) => p.icon), ['car', 'scissors', 'scissors']); assert.equal(s.draft.services[0].image, d.logo); assert.ok(s.images[d.logo]);
  assert.equal((await put(o.token, { ...d, action: { kind: 'buchen', label: '' } })).body.site.draft.action.kind, 'call', 'nur Knöpfe, die es gibt');
  assert.deepEqual([iconFor('Haarschnitt', 'beauty'), iconFor('Fahrradreparatur', 'other'), iconFor('Irgendwas', 'bakery')], ['scissors', 'wrench', 'croissant']);
});

test('Seiten aus der Zeit vor dem neuen Design bleiben online und lassen sich weiter bearbeiten', async () => {
  const o = await site('Blumen Alt'), old = JSON.parse(one('SELECT live FROM local_sites WHERE id = ?', o.sid)!.live); for (const k of ['headline', 'action', 'perks', 'closing']) delete old[k]; old.services = [{ name: 'Sträuße', text: '' }];
  run('UPDATE local_sites SET live = ?, draft = ? WHERE id = ?', JSON.stringify(old), JSON.stringify(old), o.sid);
  const r = await page(`/geschaefte/${o.slug}`); assert.equal(r.statusCode, 200); assert.match(r.body, /<h1>Blumen Alt/); assert.match(r.body, /Sträuße/);
  const m = await mine(o.token); assert.deepEqual([m.draft.headline, m.draft.perks, m.draft.services[0].image, m.needsReview], ['', [], null, false]); assert.equal((await put(o.token, { ...m.draft, headline: 'Neu' })).status, 200);
});

test('Knopf: zeigt nur Wege, für die es Angaben gibt', async () => {
  const o = await site('Blumen Knopf'), d = o.s.draft, html = async (x: any) => (await put(o.token, { ...d, ...x })).body.site.html as string;
  assert.match(await html({}), /class="btn on" href="tel:061511234567" data-tipp="call">Jetzt anrufen/);
  assert.match(await html({ action: { kind: 'whatsapp', label: 'Schreib uns' } }), /class="btn on" href="tel:/, 'ohne Nummer kein WhatsApp');
  assert.match(await html({ action: { kind: 'whatsapp', label: 'Schreib uns' }, social: { whatsapp: '0151 2345678' } }), /class="btn on" href="https:\/\/wa\.me\/491512345678"[^>]*>Schreib uns/);
  assert.match(await html({ action: { kind: 'route', label: '' } }), /data-tipp="route"[^>]*>Route planen/);
});

test('In der App: Liste, Suche, einzelne Seite, passend zum Laden, eigene Besuche zählen nicht', async () => {
  const o = await site('Blumen App', { extra: { offers: [] } }), x = await user(), app2 = (u: string, t?: string) => app.inject({ url: '/api' + u, headers: { ...UA, ...(t ? { authorization: `Bearer ${t}` } : {}) } });
  const list = (await app2('/local/sites?q=blumen+app')).json(); assert.deepEqual([list.length, list[0].slug, list[0].name, list[0].branch], [1, o.slug, 'Blumen App', 'Blumenladen']); assert.equal((await app2('/local/sites?q=gibtsnicht')).json().length, 0);
  run(`INSERT INTO shops (id, owner_id, name, category, zip, created_at, updated_at) VALUES ('shp_app', ?, 'Blumen App', 'flowers', '64283', ?, ?)`, o.id, now(), now());
  assert.deepEqual((await app2('/local/sites?shop=shp_app')).json().map((s: any) => s.slug), [o.slug]); assert.deepEqual((await app2('/local/sites?shop=gibtsnicht')).json(), []);
  const one1 = (await app2(`/local/sites/${o.slug}`, x.token)).json(); assert.match(one1.html, /<h1>/); assert.doesNotMatch(one1.html, /noch nicht veröffentlicht/); assert.equal(one1.share, o.s.url);
  await app2(`/local/sites/${o.slug}`, o.token);
  assert.equal((await app.inject({ method: 'POST', url: `/api/local/sites/${o.slug}/tap`, payload: { kind: 'call' }, headers: UA })).statusCode, 200);
  const st = (await call('GET', '/local/mine/stats', o.token)).body; assert.deepEqual([st.views.now, st.sources, st.taps.call, st.live], [1, [{ id: 'app', n: 1 }], 1, 1]);
  await call('POST', '/local/mine/pause', o.token, { paused: true }); assert.equal((await app2(`/local/sites/${o.slug}`)).statusCode, 404); assert.equal((await app2('/local/sites?q=blumen+app')).json().length, 0);
  assert.equal((await call('GET', '/local/mine/stats', x.token)).status, 404, 'fremde Zahlen sieht niemand');
});

test('Folgen: nur mit privatem Konto, Neues kommt als Mitteilung, höchstens einmal am Tag', async () => {
  const o = await site('Folge Laden', { extra: { offers: [] } }), other = await user();
  const c = await call('POST', '/auth/register', undefined, { role: 'customer', email: 'folgt@test.de', password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Mia', lastName: 'Test', phone: '0151 7000001' }), k = { token: c.body.token as string, id: c.body.user.id as string }; confirmContact(k.id);
  const url = `/local/sites/${o.slug}`, card = async (t?: string) => (await call('GET', url, t)).body, follow = (t: string | undefined, on = true) => call('POST', url + '/follow', t, { follow: on });
  assert.equal((await follow(undefined)).status, 401); assert.equal((await follow(other.token)).status, 403); assert.equal((await follow(o.token)).status, 403);
  assert.equal((await follow(k.token)).status, 200); assert.equal((await follow(k.token)).status, 200, 'zweimal ist nicht schlimm');
  let s = await card(k.token); assert.deepEqual([s.followers, s.following, s.mine], [1, true, false]); s = await card(o.token); assert.deepEqual([s.followers, s.following, s.mine], [1, false, true]); assert.equal((await card()).following, false);
  assert.deepEqual((await call('GET', '/local/sites?following=1', k.token)).body.map((x: any) => x.slug), [o.slug]); assert.deepEqual((await call('GET', '/local/sites?following=1')).body, []);
  assert.equal((await call('GET', '/local/mine/stats', o.token)).body.followers, 1);
  const news = () => all(`SELECT title, body, data FROM notifications WHERE user_id = ? AND type = 'shop'`, k.id), offers = async (...titles: string[]) => { const d = (await mine(o.token)).draft; await put(o.token, { ...d, offers: titles.map(title => ({ title, text: '', until: '', image: null })), sections: d.sections.map((x: any) => x.id === 'offers' ? { ...x, on: true } : x) }); await publish(o.token); };
  await publish(o.token); assert.equal(news().length, 0, 'ohne neues Angebot keine Mitteilung');
  await offers('Tulpen 5 €'); assert.deepEqual(news().map(x => [x.title, x.body]), [['Neu bei Folge Laden', 'Tulpen 5 €']]); assert.match(news()[0].data as string, new RegExp(`"local/site".*${o.slug}`));
  await offers('Tulpen 5 €', 'Rosen 9 €'); assert.equal(news().length, 1, 'höchstens eine am Tag');
  assert.equal(exportUserData(k.id).gefolgteGeschaefte[0].geschaeft, 'Folge Laden');
  await call('POST', '/local/mine/pause', o.token, { paused: true }); assert.equal((await follow(k.token, false)).status, 200, 'aufhören geht auch, wenn die Seite aus ist'); await call('POST', '/local/mine/pause', o.token, { paused: false }); assert.equal((await card(k.token)).followers, 0);
  // Seite gelöscht oder Konto gelöscht: nichts bleibt stehen
  await follow(k.token); await call('DELETE', '/local/mine', o.token); assert.equal(one('SELECT COUNT(*) n FROM local_follows')!.n, 0);
});

test('Öffentliche Seite: „Folgen“ führt in die App, aber erst, wenn Kunden hinein können', async () => {
  const o = await site('Folge Web'), html = async () => (await page(`/geschaefte/${o.slug}`)).body, was = [config.webAppDir, config.appClosed] as const;
  assert.doesNotMatch(await html(), />Folgen</);
  config.webAppDir = '/tmp'; config.appClosed = false; assert.match(await html(), new RegExp(`href="/app/site/${o.slug}"[^>]*>.*Folgen</a>`));
  config.appClosed = true; assert.doesNotMatch(await html(), /Folgen</); [config.webAppDir, config.appClosed] = was as any;
});

test('Titelbild: ohne eigenes Foto das Symbolbild der Branche, nie bei Google oder beim Teilen, eigenes Foto ersetzt es', async () => {
  for (const b of Object.keys(BRANCHES)) { const f = new URL(`../../website/src/assets/img/branchen/${b}.webp`, import.meta.url); assert.ok(existsSync(f), `Titelbild für ${b} fehlt`); assert.ok(statSync(f).size < 130_000, `Titelbild ${b} ist zu groß`); }
  const o = await site('Blumen Titel', { extra: { cover: null, layout: 'bild' } }), html = async (x: any) => (await put(o.token, { ...o.s.draft, ...x })).body.site.html as string;
  const live = (await page(`/geschaefte/${o.slug}`)).body; assert.match(live, /class="cover" src="\/assets\/img\/branchen\/flowers\.webp" alt=""/); assert.match(live, /Symbolbild, mit KI erstellt/);
  assert.equal(live.split('/branchen/flowers.webp').length, 2, 'nur im Titel, nicht in og:image oder den Google-Daten');
  assert.match(await html({ layout: 'geteilt' }), /Symbolbild/); assert.doesNotMatch(await html({ layout: 'ruhig' }), /Symbolbild|branchen\/flowers/);
  assert.doesNotMatch(await html({ cover: upload(o.id) }), /Symbolbild|branchen\/flowers/);
});

test('Nur eigene, öffentliche Bilder', async () => {
  const a = await user(), b = await user(), s = (await call('POST', '/local/mine', a.token, { branch: 'other', name: 'Bilder', zip: '64283' })).body.site;
  assert.equal((await put(a.token, { ...s.draft, cover: upload(a.id) })).status, 200);
  assert.equal((await put(a.token, { ...s.draft, cover: upload(b.id) })).body.error, 'photos', 'fremdes Bild');
  assert.equal((await put(a.token, { ...s.draft, gallery: [{ image: upload(a.id, 'private/ausweis.jpg'), alt: '' }] })).body.error, 'photos', 'Prüfunterlage');
});

test('Online geht nichts ohne Bestätigung, vollständige Angaben und Prüfung', async () => {
  const o = await user(), c = (await call('POST', '/local/mine', o.token, { branch: 'flowers', name: 'Blumen Prüfung', zip: '64283' })).body.site;
  assert.equal((await publish(o.token, 'ja')).body.error, 'confirm');
  const m = await publish(o.token); assert.equal(m.body.error, 'missing'); assert.match(m.body.message, /Impressum/);
  const gmbh = full(c.draft, 'Blumen Prüfung'); gmbh.imprint = { ...gmbh.imprint, legalForm: 'GmbH' };
  assert.match((await put(o.token, gmbh)).body.site.missing[0].text, /Registergericht/);
  await put(o.token, full(c.draft, 'Blumen Prüfung'));
  assert.equal((await page('/geschaefte/blumen-pruefung-darmstadt')).statusCode, 404);
  const p = (await publish(o.token)).body.site; assert.equal(p.status, 'review'); assert.equal(p.online, false); assert.equal(p.changed, false);
  assert.equal((await page('/geschaefte/blumen-pruefung-darmstadt')).statusCode, 404, 'während der Prüfung');
  assert.equal((await review(o.id, true, undefined, support)).status, 403, 'Support darf nicht freigeben');
  assert.equal((await review(o.id, false)).status, 400, 'Ablehnen nur mit Grund');
  await review(o.id, false, 'Bitte ergänze die Hausnummer.');
  assert.deepEqual([(await mine(o.token)).status, (await mine(o.token)).reason], ['rejected', 'Bitte ergänze die Hausnummer.']);
  await publish(o.token); await review(o.id, true);
  const s = await mine(o.token); assert.equal(s.status, 'live'); assert.equal(s.url, 'https://test.example/geschaefte/blumen-pruefung-darmstadt'); assert.ok(s.online);
  assert.ok(one(`SELECT 1 FROM notifications WHERE user_id = ? AND title = 'Deine Webseite ist online'`, o.id));
  assert.equal((await page('/geschaefte/blumen-pruefung-darmstadt')).statusCode, 200);
});

test('Ohne bestätigte Kontaktdaten keine Veröffentlichung', async () => {
  const before = config.contactCheck; (config as any).contactCheck = true;
  try {
    const o = await user(), s = (await call('POST', '/local/mine', o.token, { branch: 'other', name: 'Kontakt', zip: '64283' })).body.site; await put(o.token, full(s.draft, 'Kontakt'));
    run('UPDATE users SET phone_verified = 0 WHERE id = ?', o.id); const r = await publish(o.token); assert.equal(r.status, 403, JSON.stringify(r.body));
  } finally { (config as any).contactCheck = before; }
});

test('Änderungen: Texte sofort, Name und Impressum erst nach neuer Prüfung, die alte Fassung bleibt online', async () => {
  const o = await site('Blumen Wechsel'), d = o.s.draft;
  await put(o.token, { ...d, tagline: 'Neuer Spruch' });
  assert.equal((await mine(o.token)).changed, true); assert.doesNotMatch((await page(`/geschaefte/${o.slug}`)).body, /Neuer Spruch/, 'Entwurf ist nicht öffentlich');
  assert.equal((await publish(o.token)).body.site.status, 'live'); assert.match((await page(`/geschaefte/${o.slug}`)).body, /Neuer Spruch/);
  await put(o.token, { ...d, name: 'Ganz Anders', tagline: '' });
  assert.equal((await publish(o.token)).body.site.status, 'live-review'); assert.match((await page(`/geschaefte/${o.slug}`)).body, /<title>Blumen Wechsel/);
  const row = (await call('GET', '/staff/local', support)).body.find((x: any) => x.userId === o.id); assert.equal(row.before.name, 'Blumen Wechsel'); assert.equal(row.name, 'Ganz Anders');
  await review(o.id, true); const after = await page(`/geschaefte/${o.slug}`); assert.match(after.body, /<title>Ganz Anders/, 'Adresse bleibt gleich');
});

test('Freigegebenes Händlerprofil mit gleichen Angaben spart die zweite Prüfung', async () => {
  const o = await user(); await call('PUT', '/market/business', o.token, { ...profile, name: 'Radhaus Test', street: 'Musterweg 1' });
  if (!one('SELECT 1 FROM business_sellers WHERE user_id = ?', o.id)) return assert.fail('Händlerprofil fehlt');
  const s = (await call('POST', '/local/mine', o.token, { branch: 'bike', name: 'Radhaus Test', zip: '64283' })).body.site; assert.equal(s.draft.imprint.company, 'Radhaus Test', 'Impressum ist vorausgefüllt');
  await put(o.token, full(s.draft, 'Radhaus Test')); assert.equal((await mine(o.token)).needsReview, true);
  run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, o.id);
  assert.equal((await publish(o.token)).body.site.status, 'live');
});

test('Pausieren, Ausblenden durch das Team, Sperre und Löschen nehmen die Seite sofort weg', async () => {
  const o = await site('Blumen Pause'), get = () => page(`/geschaefte/${o.slug}`);
  await call('POST', '/local/mine/pause', o.token, { paused: true }); const p = await get(); assert.equal(p.statusCode, 404); assert.match(p.body, /macht gerade Pause/); assert.match(String(p.headers['x-robots-tag']), /noindex/);
  await call('POST', '/local/mine/pause', o.token, { paused: false }); assert.equal((await get()).statusCode, 200);
  await call('POST', `/staff/local/${o.sid}/visibility`, support, { hidden: true, reason: 'Falsche Angaben' });
  assert.equal((await get()).statusCode, 404); assert.equal((await mine(o.token)).status, 'hidden'); assert.equal((await publish(o.token)).body.error, 'hidden'); assert.equal((await page((await mine(o.token)).previewUrl.replace('https://test.example', ''))).statusCode, 404);
  await call('POST', `/staff/local/${o.sid}/visibility`, support, { hidden: false }); assert.equal((await get()).statusCode, 200);
  run('UPDATE users SET blocked_at = ? WHERE id = ?', now(), o.id); assert.equal((await get()).statusCode, 404); run('UPDATE users SET blocked_at = NULL WHERE id = ?', o.id);
  assert.match(JSON.stringify(localExport(o.id)), /Blumen Pause/);
  assert.equal((await call('DELETE', '/local/mine', o.token)).body.site, null); assert.equal((await get()).statusCode, 404); assert.equal(localExport(o.id), null);
});

test('Fremde kommen an nichts heran: kein Zugriff über andere Konten oder ohne Mitarbeiterrecht', async () => {
  const o = await site('Blumen Fremd'), x = await user();
  assert.equal((await put(x.token, o.s.draft)).status, 404); assert.equal((await publish(x.token)).status, 404); assert.equal((await call('DELETE', '/local/mine', x.token)).status, 404);
  for (const [m, u] of [['GET', '/staff/local'], ['POST', `/staff/local/${o.sid}/review`], ['POST', `/staff/local/${o.sid}/visibility`]]) assert.ok([401, 403].includes((await call(m, u, o.token, {})).status), u);
  assert.equal((await page('/geschaefte/vorschau/' + 'x'.repeat(24))).statusCode, 404);
});

test('Eingaben können keinen Code auf die Seite bringen', async () => {
  const bad = '"><script>alert(1)</script><img src=x onerror=alert(1)>', o = await site('Böse & Söhne', { extra: { tagline: bad.slice(0, 80), services: [{ name: bad, text: bad }], offers: [{ title: bad, text: bad, until: '' }], seo: '</title><script>1</script>' } });
  const r = await page(`/geschaefte/${o.slug}`); assert.equal(o.slug, 'boese-und-soehne-darmstadt');
  assert.doesNotMatch(r.body, /<script>alert|<img src=x|<script>1/); assert.match(r.body, /&lt;script&gt;/);
  const csp = String(r.headers['content-security-policy']); assert.match(csp, /default-src 'none'/); assert.doesNotMatch(csp, /unsafe/);
  // Der Prüfwert in der Richtlinie passt wirklich zu Stil und Skript, sonst bliebe die Seite im Browser nackt
  const { createHash } = await import('node:crypto'), h = (s: string) => createHash('sha256').update(s).digest('base64');
  assert.ok(csp.includes(h(/<style>([\s\S]*?)<\/style>/.exec(r.body)![1]))); assert.ok(csp.includes(h(/<script>([\s\S]*?)<\/script>/.exec(r.body)![1])));
});

test('Hochgeladene Dateien können nie als Seite ausgeführt werden', async () => {
  const o = await user(), b = '----t', body = `--${b}\r\nContent-Disposition: form-data; name="file"; filename="seite.html"\r\nContent-Type: image/jpeg\r\n\r\n<script>alert(1)</script>\r\n--${b}--\r\n`;
  const r = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${o.token}`, 'content-type': `multipart/form-data; boundary=${b}` } });
  const url = new URL(r.json().url).pathname; assert.match(url, /\.jpg$/);
  const f = await page(url); assert.match(String(f.headers['content-type']), /^image\/jpeg/); assert.equal(f.headers['x-content-type-options'], 'nosniff'); assert.match(String(f.headers['content-security-policy']), /sandbox/);
});

test('Suchmaschinen: Titel, Beschreibung, eine feste Adresse und geprüfte Unternehmensdaten', async () => {
  const o = await site('Florales Beispiel', { zip: '64283' }), r = await page(`/geschaefte/${o.slug}`), ld = JSON.parse(/ld\+json">(.*?)<\/script>/.exec(r.body)![1]);
  assert.match(r.body, /<title>Florales Beispiel – Blumenladen in Darmstadt<\/title>/); assert.match(r.body, /name="description" content="Sträuße und Pflanzen für jeden Anlass. Wir sind/); assert.match(r.body, new RegExp(`rel="canonical" href="https://test.example/geschaefte/${o.slug}"`)); assert.match(r.body, /content="index, follow/);
  assert.equal(ld['@type'], 'Florist'); assert.equal(ld.address.addressLocality, 'Darmstadt'); assert.equal(ld.openingHoursSpecification.length, 2); assert.equal(ld.aggregateRating, undefined, 'keine erfundenen Bewertungen');
  assert.equal((await page(`/geschaefte/${o.slug}/`)).headers.location, `/geschaefte/${o.slug}`);
  const pre = await page(o.s.previewUrl.replace('https://test.example', '')); assert.equal(pre.statusCode, 200); assert.match(pre.body, /noindex/); assert.doesNotMatch(pre.body, /ld\+json|canonical/); assert.match(pre.body, /noch nicht veröffentlicht/);
});

test('Angebote laufen von allein ab, leere und ausgeschaltete Abschnitte fehlen öffentlich', async () => {
  const o = await site('Blumen Angebot', { extra: { offers: [{ title: 'Alter Hut', text: '', until: '2020-01-01' }, { title: 'Läuft noch', text: '', until: '2099-12-31' }] } });
  const d = (await mine(o.token)).draft; await put(o.token, { ...d, sections: d.sections.map((x: any) => ({ ...x, on: x.id === 'offers' || x.id === 'gallery' || x.id === 'about' || x.id === 'hours' })) }); await publish(o.token);
  const r = (await page(`/geschaefte/${o.slug}`)).body; assert.match(r, /Läuft noch/); assert.doesNotMatch(r, /Alter Hut/); assert.doesNotMatch(r, /id="gallery"|id="contact"/); assert.match(r, /Impressum/, 'Impressum bleibt immer');
  assert.match((await mine(o.token)).html, /data-part="gallery"/, 'im Editor mit Hinweis');
});

test('Übersichten: nur echte Geschäfte, ab drei im Google-Index, Sitemap passt dazu', async () => {
  const zip = '60311', city = 'frankfurt-am-main';
  assert.equal((await page(`/geschaefte/${city}`)).statusCode, 404, 'leere Orte gibt es nicht');
  await site('Rosenrot', { zip, extra: { services: [{ name: 'Brautstrauß', text: '' }] } }); await site('Tulpenfein', { zip, extra: { services: [{ name: 'Blumensträuße', text: '' }] } });
  let r = await page(`/branchen/blumenlaeden/${city}`); assert.equal(r.statusCode, 200); assert.match(r.body, /noindex/); assert.doesNotMatch((await page('/sitemap-geschaefte.xml')).body, new RegExp(`branchen/blumenlaeden/${city}`));
  await site('Nelkenglück', { zip }); await site('Kornblume', { zip, branch: 'bakery' });
  r = await page(`/branchen/blumenlaeden/${city}`); assert.match(r.body, /content="index, follow/); assert.match(r.body, /<h1>Blumenläden in Frankfurt/); assert.match(r.body, /Rosenrot[\s\S]*Tulpenfein|Tulpenfein[\s\S]*Rosenrot/); assert.doesNotMatch(r.body, />Kornblume</);
  assert.match((await page(`/geschaefte/${city}`)).body, /Bäckereien/); const t = await page(`/themen/blumenstrauss/${city}`); assert.match(t.body, /Rosenrot/); assert.match(t.body, /Tulpenfein/); assert.doesNotMatch(t.body, /<h2>Nelkenglück/);
  for (const u of [`/branchen/metzgereien/${city}`, `/themen/quatsch/${city}`, `/branchen/quatsch/${city}`, '/branchen/blumenlaeden/nirgendwo']) assert.equal((await page(u)).statusCode, 404, u);
  const x = (await page('/sitemap-geschaefte.xml')).body; assert.match(x, new RegExp(`branchen/blumenlaeden/${city}<`)); assert.match(x, new RegExp(`geschaefte/${city}<`)); assert.match(x, /rosenrot-frankfurt/); assert.doesNotMatch(x, /themen\/blumenstrauss\/frankfurt|vorschau/);
  assert.equal((await page('/geschaefte')).statusCode, 200);
});

test('Alle Geschäfte: suchen nach Wort, Ort, Postleitzahl, Branche und Öffnungszeit, ohne Konto', async () => {
  const day = (from: string, to: string) => Object.fromEntries(['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'].map(d => [d, [[from, to]]])) as any;
  const always = day('00:00', '23:59'), a = await site('Suchrad Eins', { branch: 'bike', extra: { services: [{ name: 'Inspektion & Wartung', text: '', image: null }], hours: always } });
  const far = await site('Suchrad Fern', { branch: 'bike', zip: '10115', extra: { hours: day('03:00', '03:01') } }), shoe = await site('Suchschuh');
  const names = async (q: string) => [...(await page('/geschaefte?' + q)).body.matchAll(/<h2>(Such[^<]+)<\/h2>/g)].map(m => m[1]).sort();
  assert.deepEqual(await names('q=such'), ['Suchrad Eins', 'Suchrad Fern', 'Suchschuh']); assert.deepEqual(await names('q=such+wartung'), ['Suchrad Eins'], 'auch nach Leistungen'); assert.deepEqual(await names('q=such+fahrradl%C3%A4den'), ['Suchrad Eins', 'Suchrad Fern'], 'auch nach der Branche');
  assert.deepEqual(await names('q=such&ort=Darmstadt'), ['Suchrad Eins', 'Suchschuh']); assert.deepEqual(await names('q=such&ort=64293'), ['Suchrad Eins', 'Suchschuh'], 'Umkreis um die Postleitzahl'); assert.deepEqual(await names('q=such&ort=berlin'), ['Suchrad Fern']);
  assert.deepEqual(await names('q=such&branche=fahrradlaeden&ort=darmstadt'), ['Suchrad Eins']);
  const clock = Date.now; // feste Tage: an Feiertagen gilt kein Geschäft als geöffnet
  try {
    Date.now = () => Date.parse('2027-03-10T12:00:00+01:00'); assert.deepEqual(await names('q=suchrad&offen=1'), ['Suchrad Eins']);
    Date.now = () => Date.parse('2027-01-01T12:00:00+01:00'); assert.deepEqual(await names('q=suchrad&offen=1'), []);
  } finally { Date.now = clock; }
  const all1 = await page('/geschaefte'), some = await page('/geschaefte?q=such'); assert.match(some.body, /3 Geschäfte/); assert.match(some.headers['x-robots-tag'] as string, /noindex/); assert.match(all1.headers['content-security-policy'] as string, /form-action 'self'/);
  assert.match((await page('/geschaefte?q=gibtesnicht')).body, /Dazu haben wir noch kein Geschäft/); assert.match((await page('/geschaefte?ort=Quatschhausen')).body, /kennen wir nicht/); assert.equal((await page('/geschaefte?seite=99&q=such&q=x&branche=egal')).statusCode, 200);
  const evil = (await page('/geschaefte?q=' + encodeURIComponent('"><script>alert(1)</script>') + '&ort=' + encodeURIComponent('<img src=x>'))).body; assert.doesNotMatch(evil, /<script>alert|<img src=x/);
  assert.match((await page(`/geschaefte/darmstadt`)).body, /name="ort" value="Darmstadt"/); assert.equal((await app.inject('/api/meta')).json().localSites > 2, true);
  // „Folgen“ steht auf der Karte, sobald Kunden in die App können
  const was = [config.webAppDir, config.appClosed] as const; assert.doesNotMatch(some.body, />Folgen</); config.webAppDir = '/tmp'; config.appClosed = false;
  assert.match((await page('/geschaefte?q=such')).body, new RegExp(`href="/app/site/${a.slug}"[^>]*>Folgen<`)); [config.webAppDir, config.appClosed] = was as any;
  await call('POST', '/local/mine/pause', far.token, { paused: true }); assert.deepEqual(await names('q=suchrad'), ['Suchrad Eins']); void shoe;
});

test('Gleiche Namen bekommen eigene Adressen, Ortsnamen bleiben frei', async () => {
  const a = await site('Zwilling'), b = await site('Zwilling'); assert.deepEqual([a.slug, b.slug], ['zwilling-darmstadt', 'zwilling-darmstadt-2']);
  assert.notEqual((await site('Darmstadt')).slug, 'darmstadt');
});

test('Besucher werden gezählt, ohne etwas über sie zu speichern', async () => {
  const o = await site('Blumen Zahl'), get = (h = {}) => page(`/geschaefte/${o.slug}`, { ...UA, ...h });
  await get({ referer: 'https://www.google.de/' }); await get(); await page(`/geschaefte/${o.slug}`, { 'user-agent': 'Googlebot/2.1' });
  const tap = (kind: string, ua: Record<string, string> = UA) => app.inject({ method: 'POST', url: `/geschaefte/${o.slug}/tipp/${kind}`, headers: ua });
  for (let i = 0; i < 2; i++) assert.equal((await tap('route')).statusCode, 204); await tap('quatsch'); await tap('call', { 'user-agent': 'Googlebot/2.1' });
  const l = (await call('GET', '/local/mine/stats', o.token)).body; assert.deepEqual([l.taps, l.today, l.live, l.sources.map((x: any) => x.id)], [{ call: 0, whatsapp: 0, mail: 0, route: 2 }, { visitors: 1, views: 2 }, 2, ['google']]);
  const st = (await mine(o.token)).stats; assert.deepEqual([st.visitors.now, st.views.now, st.google.now, st.days.length, st.days[29].n], [1, 2, 1, 30, 1]);
  assert.deepEqual(Object.keys(all('SELECT * FROM local_stats LIMIT 1')[0]).sort(), ['day', 'kind', 'n', 'site_id', 'source']);
  assert.deepEqual([sourceOf('https://google.de/x', 'bringmove.de'), sourceOf('https://bringmove.de/a', 'bringmove.de'), sourceOf('', 'bringmove.de'), sourceOf('https://duckduckgo.com/', 'bringmove.de'), sourceOf('https://google.boese.example/', 'bringmove.de'), sourceOf('https://l.instagram.com/?u=x', 'bringmove.de')], ['google', 'bringmove', 'direct', 'search', 'other', 'social']);
});

test('Testseite: immer gekennzeichnet, nie bei Google, nie in Übersichten, im Live-Betrieb nicht vorhanden', async () => {
  const o = await user(), s = (await call('POST', '/local/sample', o.token, {})).body.site; assert.ok(s.test); assert.deepEqual(s.missing, []); assert.ok(s.stats.visitors.now > 0);
  const r = await page(new URL(s.url).pathname); assert.equal(r.statusCode, 200); assert.match(r.body, /frei erfunden/); assert.match(r.body, /noindex/); assert.doesNotMatch(r.body, /ld\+json|canonical/);
  assert.doesNotMatch((await page('/geschaefte/darmstadt')).body, /Blumenhaus Müller/); assert.doesNotMatch((await page('/sitemap-geschaefte.xml')).body, /blumenhaus-mueller/);
  const x = await user(); (config as any).dev = false; try { assert.equal((await call('POST', '/local/sample', x.token, {})).status, 404); } finally { (config as any).dev = true; }
});

test('Ausgeschaltet: nichts öffentlich, nur Vorschau-Konten bauen und zeigen über den geheimen Link', async () => {
  const o = await site('Blumen Vorschau'), x = await user(); const email = one('SELECT email FROM users WHERE id = ?', o.id)!.email as string;
  (config as any).local = false; (config as any).localPreviewEmails = [email];
  try {
    for (const u of [`/geschaefte/${o.slug}`, '/geschaefte', '/geschaefte/darmstadt', '/sitemap-geschaefte.xml', '/branchen/blumenlaeden/darmstadt', '/api/local/sites', `/api/local/sites/${o.slug}`]) assert.equal((await page(u)).statusCode, 404, u);
    assert.equal((await call('GET', '/local/sites', x.token)).status, 404); assert.equal((await call('GET', `/local/sites/${o.slug}`, o.token)).body.share, null, 'Vorschau-Konto sieht die Seite in der App, einen öffentlichen Link gibt es noch nicht');
    assert.equal((await call('GET', '/local/mine', x.token)).status, 404); assert.equal((await call('GET', '/me', x.token)).body.local, false);
    assert.equal((await call('GET', '/local/mine', o.token)).status, 200); assert.equal((await call('GET', '/me', o.token)).body.local, true);
    assert.equal((await page(o.s.previewUrl.replace('https://test.example', ''))).statusCode, 200);
  } finally { (config as any).local = true; (config as any).localPreviewEmails = []; }
});
