/* Vorstart: App unter /app nur mit Zugangscode; Geschäfte auf der Warteliste */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const web = mkdtempSync(join(tmpdir(), 'bm-webapp-')), site = mkdtempSync(join(tmpdir(), 'bm-site-'));
writeFileSync(join(web, 'index.html'), '<!doctype html><html><head><title>APP</title></head><body><div id="root"></div><script src="/app/_expo/static/js/web/entry-abc.js"></script></body></html>');
mkdirSync(join(web, '_expo/static/js/web'), { recursive: true }); writeFileSync(join(web, '_expo/static/js/web/entry-abc.js'), 'console.log(1)');
mkdirSync(join(web + '-laden', '_expo/static/js/web'), { recursive: true }); writeFileSync(join(web + '-laden', '_expo/static/js/web/entry-laden.js'), 'console.log(1)');
writeFileSync(join(web + '-laden', 'index.html'), '<!doctype html><html><head><title>LADEN-APP</title></head><body><div id="root"></div><script src="/laden/_expo/static/js/web/entry-laden.js"></script></body></html>');
mkdirSync(join(site, 'app-start')); writeFileSync(join(site, 'index.html'), 'START'); writeFileSync(join(site, '404.html'), 'FEHLT');
writeFileSync(join(site, 'app-start/index.html'), '<h1>Die App startet bald.</h1><!--code--><details data-code><form><p role="alert"><!--note--></p></form></details><!--/code--><!--laden--><a href="/app/login?ziel=webseite">Als Geschäft anmelden</a><!--/laden-->');
Object.assign(process.env, { DB_PATH: ':memory:', UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'bm-up-')), WEBAPP_DIR: web, WEBSITE_DIR: site, LAUNCH_MODE: 'waitlist', BETA_CODE: 'Test-Code 1', LOCAL: 'off' });
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { one, run, now } = await import('../src/db.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const app = await buildApp();
const get = (url: string, cookie?: string) => app.inject({ url, headers: cookie ? { cookie } : {} });
const isApp = (r: { body: string }) => /id="root"/.test(r.body);

test('ohne Code kommt niemand in die App, auch nicht über Umwege', async () => {
  for (const u of ['/app', '/app/', '/App/', '/app/login', '/app/register?role=driver', '/app/customer/order/o_1', '/%61pp/', '/app%2Flogin', '/app/?code=falsch', '/app/?x=1', '/app?code=']) {
    const r = await get(u); assert.equal(isApp(r), false, u);
  }
  const r = await get('/app/login'); assert.equal(r.headers['strict-transport-security'], undefined, 'ohne https kein HSTS'); assert.equal(r.statusCode, 200); assert.match(r.body, /startet bald/); assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal((await get('/app/_expo/static/js/web/entry-abc.js')).statusCode, 404);
  assert.equal((await get('/app/manifest.webmanifest')).statusCode, 200); // holt der Browser ohne Cookie
  assert.equal((await get('/app/', 'bm_app=falsch')).body.includes('startet bald'), true);
  // Website, Konsole und Server laufen normal weiter
  assert.equal((await get('/')).body, 'START'); assert.equal((await get('/api/health')).statusCode, 200); assert.equal((await get('/console/')).statusCode, 200);
});

test('mit Code einmal hinein, danach per Cookie; neuer Code sperrt alte Zugänge', async () => {
  const bad = await get('/app/?code=falsch'); assert.equal(bad.statusCode, 403); assert.match(bad.body, /stimmt nicht/); assert.match(bad.body, /data-code open/); assert.equal(bad.headers['set-cookie'], undefined);
  const r = await get('/app/?code=' + encodeURIComponent(' test-code 1 '));
  assert.equal(r.statusCode, 303); assert.equal(r.headers.location, '/app/');
  const c = String(r.headers['set-cookie']); assert.match(c, /HttpOnly/); assert.match(c, /Path=\/app;/); assert.doesNotMatch(c, /test-code/i);
  const cookie = c.split(';')[0];
  assert.ok(isApp(await get('/app/', cookie))); assert.ok(isApp(await get('/app/customer/order/o_1', 'a=b; ' + cookie)));
  assert.equal((await get('/app/_expo/static/js/web/entry-abc.js', cookie)).statusCode, 200);
  config.betaCode = 'neu'; assert.equal(isApp(await get('/app/', cookie)), false);
  config.betaCode = ''; const zu = await get('/app/?code='); assert.equal(isApp(zu), false); assert.doesNotMatch(zu.body, /data-code/);
  config.betaCode = 'Test-Code 1';
});

test('Eigener Eingang für Geschäfte: nur mit LOCAL, Kunden und Kuriere bleiben auf der Warteliste', async () => {
  const setDoor = (r: { headers: Record<string, unknown> }) => String(r.headers['set-cookie'] ?? '');
  assert.doesNotMatch((await get('/app/')).body, /Als Geschäft/); assert.equal((await app.inject('/api/meta')).json().shopOpen, false);
  const reg = async (b: any) => { const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: 'Test', ...b } }); return [r.statusCode, r.json().error ?? r.json().user?.shopAccount]; };
  assert.deepEqual(await reg({ role: 'shop', email: 'zu@test.de', phone: '0151 6000000' }), [403, 'beta_code']);
  config.local = true;
  try {
    assert.match((await get('/app/')).body, /Als Geschäft anmelden/); assert.equal((await app.inject('/api/meta')).json().shopOpen, true);
    for (const u of ['/app/login?ziel=webseite', '/app/register?role=shop&ziel=webseite', '/app/local', '/app/shop', '/app/forgot']) { const r = await get(u); assert.ok(isApp(r), u); assert.match(setDoor(r), /^bm_laden=1; Path=\/app;/, u); assert.doesNotMatch(setDoor(r), /HttpOnly/); }
    for (const u of ['/app', '/app/', '/app/register', '/app/register?role=driver', '/app/register?role=customer', '/app/customer', '/app/driver', '/app/market', '/app/loginx']) { const r = await get(u); assert.equal(isApp(r), false, u); assert.equal(setDoor(r), '', u); }
    assert.equal((await get('/app/_expo/static/js/web/entry-abc.js')).statusCode, 200);
    // Nach dem Eingang: Neuladen im eigenen Bereich geht, /app zeigt weiter „startet bald“, bis ein Geschäft angemeldet war
    assert.ok(isApp(await get('/app/market/business', 'bm_laden=1'))); assert.equal(isApp(await get('/app/', 'bm_laden=1')), false);
    assert.equal((await get('/app/', 'bm_laden=2')).headers.location, '/app/shop');
    // Registrieren: Geschäfte ohne Code, alle anderen nicht
    assert.deepEqual(await reg({ role: 'shop', email: 'offen@test.de', phone: '0151 6000001' }), [200, true]);
    for (const role of ['customer', 'driver', 'company']) assert.deepEqual(await reg({ role, email: role + '@test.de', phone: '0151 6000002' }), [403, 'beta_code'], role);
    config.betaCode = ''; assert.deepEqual(await reg({ role: 'customer', email: 'ohne@test.de', phone: '0151 6000003' }), [403, 'app_closed']); config.betaCode = 'Test-Code 1';
    // Wer die ganze App nutzen darf oder wenn sie offen ist: Merker weg
    const full = String((await get('/app/?code=Test-Code%201')).headers['set-cookie']).split(';')[0];
    assert.match(setDoor(await get('/app/', full + '; bm_laden=1')), /^bm_laden=; .*Max-Age=0/);
    config.appClosed = false; assert.match(setDoor(await get('/app/', 'bm_laden=2')), /Max-Age=0/); config.appClosed = true;
  } finally { config.local = false; config.appClosed = true; config.betaCode = 'Test-Code 1'; }
  assert.equal(isApp(await get('/app/login', 'bm_laden=2')), false, 'ausgeschaltet: auch mit Merker zu');
});

test('Links aus E-Mails führen auf die Website, Raten wird gebremst, offen bleibt offen', async () => {
  let r = await get('/app/email-confirm?token=a.b-c'); assert.equal(r.statusCode, 302); assert.equal(r.headers.location, '/e-mail-bestaetigen/?token=a.b-c');
  r = await get('/app/reset?token=x%2By'); assert.equal(r.headers.location, '/passwort-zuruecksetzen/?token=x%2By');
  clearAllHits(); for (let i = 0; i < 10; i++) assert.equal((await get('/app/?code=nr' + i)).statusCode, 403);
  assert.equal((await get('/app/?code=Test-Code%201')).statusCode, 429); clearAllHits();
  config.appClosed = false; assert.ok(isApp(await get('/app/'))); config.appClosed = true;
});

test('Geschäft auf der Warteliste: eigene Gruppe, eigene Mail, bestehende Tabelle unverändert', async () => {
  const post = async (url: string, payload: any) => { const r = await app.inject({ method: 'POST', url, payload }); return { status: r.statusCode, body: r.json() }; };
  const base = { role: 'shop', email: 'laden@example.org', zip: '64283', consent: true, firstName: 'Kim' };
  assert.match((await post('/api/waitlist', base)).body.message, /Geschäfts/);
  assert.equal((await post('/api/waitlist', { ...base, companyName: 'Blumen Beispiel' })).status, 200);
  assert.equal((await post('/api/waitlist', { role: 'company', email: 'spedition@example.org', zip: '64283', consent: true, firstName: 'Ali', companyName: 'Umzug Beispiel' })).status, 200);
  const mail = one("SELECT * FROM email_outbox WHERE to_email = 'laden@example.org'")!; assert.match(mail.subject, /Geschäfts/);
  const token = decodeURIComponent(String(mail.body_text).match(/warteliste-bestaetigen\/\?token=([\w.%-]+)/)![1]);
  assert.equal((await post('/api/waitlist/confirm', { token })).body.role, 'shop');
  config.devOpenAdmin = true as never;
  const list = async (role: string) => (await app.inject({ url: '/api/admin/waitlist?role=' + role, headers: { 'x-admin-key': config.adminKey } })).json();
  const shops = await list('shop'); assert.deepEqual(shops.items.map((i: any) => [i.email, i.role, i.company_name]), [['laden@example.org', 'shop', 'Blumen Beispiel']]);
  assert.deepEqual(shops.byRole.shop, { total: 1, confirmed: 1 }); assert.deepEqual((await list('company')).items.map((i: any) => i.email), ['spedition@example.org']);
  // Start-Mail an Unternehmen geht nicht an Geschäfte
  const dry = (await app.inject({ method: 'POST', url: '/api/admin/waitlist/notify', headers: { 'x-admin-key': config.adminKey }, payload: { role: 'company', dryRun: true } })).json(); assert.equal(dry.wouldSend, 0);
});

test('Bereich für Geschäfte unter /laden: eigene Adresse, ohne App-Manifest, nur mit LOCAL', async () => {
  config.local = false; assert.equal((await get('/laden/login')).headers.location, '/geschaeft-eintragen/');
  config.local = true;
  try {
    for (const u of ['/laden/', '/laden/login?ziel=webseite', '/laden/register?role=shop&ziel=webseite', '/laden/local/edit']) { const r = await get(u); assert.equal(r.statusCode, 200, u); assert.match(r.body, /LADEN-APP/, u); assert.doesNotMatch(r.body, /rel="manifest"/); assert.match(String(r.headers['x-robots-tag']), /noindex/); }
    assert.equal((await get('/laden/_expo/static/js/web/entry-laden.js')).statusCode, 200);
    const meta = (await app.inject('/api/meta')).json(); assert.match(meta.shopBundle, /entry-laden\.js$/); assert.match(meta.webBundle, /entry-abc\.js$/);
    // Bestätigungslink aus der Mail: Geschäfte bleiben im Browser unter /laden
    const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { role: 'shop', email: 'mail-laden@test.de', phone: '0151 6000011', password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: 'Test' } }); assert.equal(r.statusCode, 200, r.body);
    assert.match(one("SELECT body_text FROM email_outbox WHERE to_email = 'mail-laden@test.de' ORDER BY id DESC LIMIT 1")!.body_text, /\/laden\/email-confirm\?token=/);
  } finally { config.local = false; }
});

test('QR-Code eines Ladens: führt zum Geschäft statt auf „startet bald“, die App bleibt zu', async () => {
  config.local = true;
  try {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { role: 'shop', email: 'qr@test.de', phone: '0151 6000021', password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: 'Privatname' } });
    const uid = r.json().user.id as string, qr = '/app/shops/sh_qr1';
    run("INSERT INTO shops (id, owner_id, name, category, description, zip, hours, created_at, updated_at) VALUES ('sh_qr1', ?, 'Blumen <b>QR</b>', 'flowers', 'Frische Sträuße.', '64283', ?, ?, ?)", uid, JSON.stringify({ mo: [['09:00', '18:00']] }), now(), now());
    // Noch nicht freigegeben: Hinweis, keine Angaben zum Geschäft
    let p = await get(qr); assert.equal(p.statusCode, 404); assert.match(p.body, /gerade nicht zu sehen/); assert.doesNotMatch(p.body, /startet bald|Blumen|id="root"/);
    const cols = { user_id: uid, status: 'approved', company_name: 'Blumen QR', legal_form: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'qr-laden@test.de', phone: '06151 1234567', representative: 'Berta Test', small_business: 1, withdrawal: 'x', created_at: now() };
    run(`INSERT INTO business_sellers (${Object.keys(cols).join(', ')}) VALUES (${Object.keys(cols).map(() => '?').join(', ')})`, ...Object.values(cols));
    for (const [i, title, on] of [['sp_1', 'Rosenstrauß', 1], ['sp_2', 'Pausierter Artikel', 1], ['sp_3', 'Ausverkaufter Artikel', 0]]) run("INSERT INTO shop_products (id, shop_id, title, price_cents, available, paused, created_at, updated_at) VALUES (?, 'sh_qr1', ?, 2490, ?, ?, ?, ?)", i, title, on, i === 'sp_2' ? 1 : 0, now(), now());
    // Freigegeben, ohne eigene Webseite: Seite im Design der Geschäftsseiten mit Adresse, Öffnungszeiten und Impressum, auch mit dem Merker für Geschäfte
    for (const cookie of [undefined, 'bm_laden=2']) {
      p = await get(qr, cookie); assert.equal(p.statusCode, 200); assert.match(p.body, /Blumen &lt;b&gt;QR&lt;\/b&gt;/); assert.match(p.body, /Musterweg 1/); assert.match(p.body, /09:00 – 18:00/); assert.match(p.body, /Impressum/);
      assert.doesNotMatch(p.body, /startet bald|id="root"|Privatname|qr@test\.de/); assert.match(String(p.headers['x-robots-tag']), /noindex/); assert.ok(p.headers['content-security-policy']);
      assert.match(p.body, /branchen\/flowers\.webp/); assert.match(p.body, /Blumen &amp; Pflanzen in Darmstadt/); assert.match(p.body, /Rosenstrauß/); assert.match(p.body, /24,90 €/); assert.doesNotMatch(p.body, /Pausierter Artikel|Ausverkaufter|data-tipp="\//);
    }
    // Mit veröffentlichter Webseite: direkt dorthin; pausiert zählt nicht
    run("INSERT INTO local_sites (id, owner_id, slug, status, draft, live, preview_key, name, branch, city, city_slug, created_at, updated_at, published_at) VALUES ('ls_qr1', ?, 'blumen-qr-darmstadt', 'live', '{}', '{}', 'k_qr1', 'Blumen QR', 'flowers', 'Darmstadt', 'darmstadt', ?, ?, ?)", uid, now(), now(), now());
    p = await get(qr); assert.equal(p.statusCode, 302); assert.match(String(p.headers.location), /\/geschaefte\/blumen-qr-darmstadt$/); assert.equal(p.headers['cache-control'], 'no-store');
    run("UPDATE local_sites SET status = 'paused' WHERE id = 'ls_qr1'"); assert.equal((await get(qr)).statusCode, 200);
    // Alles andere bleibt zu; mit Zugangscode oder nach dem Start führt der Code in die App
    for (const u of ['/app/shops', '/app/shops/gibtsnicht', '/app/shops/mine', qr + '/mehr']) { const x = await get(u); assert.match(x.body, /startet bald/, u); assert.equal(isApp(x), false, u); }
    const full = String((await get('/app/?code=Test-Code%201')).headers['set-cookie']).split(';')[0]; assert.ok(isApp(await get(qr, full)));
    config.appClosed = false; assert.ok(isApp(await get(qr)));
  } finally { config.local = false; config.appClosed = true; }
});
