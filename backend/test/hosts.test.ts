/* Eigene Adressen: Website, app.… und laden.… auf einem Server (src/hosts.ts) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const web = mkdtempSync(join(tmpdir(), 'bm-web-')), site = mkdtempSync(join(tmpdir(), 'bm-site-'));
const index = (base: string) => writeFileSync(join(web, 'index.html'), `<!doctype html><html><head><link rel="icon" href="${base}/favicon.ico"></head><body><div id="root"></div><script src="${base}/_expo/static/js/web/entry-abc.js"></script></body></html>`);
index(''); mkdirSync(join(web, '_expo/static/js/web'), { recursive: true }); writeFileSync(join(web, '_expo/static/js/web/entry-abc.js'), 'console.log(1)');
mkdirSync(join(web, 'assets/assets'), { recursive: true }); writeFileSync(join(web, 'assets/assets/logo.png'), 'APPBILD'); writeFileSync(join(web, 'icon-192.png'), 'APPSYMBOL');
for (const d of ['impressum', 'geschaeft-eintragen', 'app-start', 'assets/css']) mkdirSync(join(site, d), { recursive: true });
writeFileSync(join(site, 'index.html'), 'START'); writeFileSync(join(site, '404.html'), 'FEHLT'); writeFileSync(join(site, 'impressum/index.html'), 'IMPRESSUM'); writeFileSync(join(site, 'assets/css/site.css'), 'SEITENSTIL'); writeFileSync(join(site, 'icon-192.png'), 'SEITENSYMBOL');
writeFileSync(join(site, 'app-start/index.html'), '<a class="btn" href="/">Zur Warteliste</a><!--code--><form action="/app/"></form><!--/code--><!--laden--><a href="/laden/login?ziel=webseite">Anmelden</a><!--/laden-->');
Object.assign(process.env, { DB_PATH: ':memory:', UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'bm-up-')), WEBAPP_DIR: web, WEBSITE_DIR: site, LAUNCH_MODE: 'waitlist', BETA_CODE: 'Test-Code 1', LOCAL: 'on', PUBLIC_URL: 'https://seite.test', APP_HOST: 'app.seite.test', SHOP_HOST: 'https://laden.seite.test/', ALLOW_DEV_ON_PUBLIC_URL: 'true' });
const { buildApp } = await import('../src/app.ts');
const { config } = await import('../src/config.ts');
const { one } = await import('../src/db.ts');
const { appBase, shopBase } = await import('../src/hosts.ts');
let app = await buildApp();
const get = (host: string, url: string, cookie?: string) => app.inject({ url, headers: { host, ...(cookie ? { cookie } : {}) } });
const W = 'seite.test', A = 'app.seite.test', L = 'laden.seite.test';
const isApp = (r: { body: string }) => /id="root"/.test(r.body);

test('Geschäfte: eigener Bereich ganz oben, ohne Manifest, mit Fotos der Website', async () => {
  for (const u of ['/', '/login?ziel=webseite', '/register?role=shop', '/local/edit']) { const r = await get(L, u); assert.equal(r.statusCode, 200, u); assert.ok(isApp(r), u); assert.match(r.body, /name="bm-laden"/); assert.doesNotMatch(r.body, /rel="manifest"/); assert.match(String(r.headers['content-security-policy']), /img-src 'self' https:\/\/seite\.test /); }
  assert.equal((await get(L, '/_expo/static/js/web/entry-abc.js')).statusCode, 200);
  config.local = false; assert.equal((await get(L, '/')).headers.location, 'https://seite.test/geschaeft-eintragen/'); config.local = true;
});

test('App: Sperre im Vorstart gilt auch hier, Code und Manifest passen zur Adresse', async () => {
  const zu = await get(A, '/customer/order/1'); assert.equal(isApp(zu), false);
  assert.match(zu.body, /href="https:\/\/seite\.test\/">Zur Warteliste/); assert.match(zu.body, /href="\/login\?ziel=webseite"/); assert.match(zu.body, /action="\/"/);
  assert.equal((await get(A, '/_expo/static/js/web/entry-abc.js', 'x=1')).statusCode, 200, 'Geschäfte brauchen die Dateien');
  assert.equal(isApp(await get(A, '/%6Cocal')), true); assert.equal(isApp(await get(A, '//customer')), false);
  const code = await get(A, '/?code=Test-Code%201'); assert.equal(code.statusCode, 303); assert.equal(code.headers.location, '/'); assert.match(String(code.headers['set-cookie']), /Path=\/;/);
  const c = String(code.headers['set-cookie']).split(';')[0], r = await get(A, '/customer', c); assert.ok(isApp(r)); assert.match(r.body, /href="\/manifest\.webmanifest"/); assert.doesNotMatch(r.body, /bm-laden/);
  const m = (await get(A, '/manifest.webmanifest')).json(); assert.deepEqual([m.id, m.scope, m.start_url], ['/', '/', '/']); assert.match(m.icons[0].src, /^\/icon-192\.png\?v=/);
  // Geschäft in der App: eigener Eingang mit Merker ganz oben
  assert.match(String((await get(A, '/login?ziel=webseite')).headers['set-cookie']), /^bm_laden=1; Path=\/;/); assert.equal((await get(A, '/', 'bm_laden=2')).headers.location, '/shop');
});

test('Dateien, Schnittstelle und Seiten der Website auf den eigenen Adressen', async () => {
  assert.equal((await get(L, '/assets/assets/logo.png')).body, 'APPBILD'); assert.equal((await get(L, '/assets/css/site.css')).body, 'SEITENSTIL'); assert.equal((await get(L, '/icon-192.png')).body, 'APPSYMBOL');
  for (const h of [W, A, L]) assert.equal((await get(h, '/api/health')).json().ok, true);
  for (const h of [A, L]) { assert.equal((await get(h, '/impressum/?x=1')).headers.location, 'https://seite.test/impressum/?x=1'); assert.equal((await get(h, '/console/')).headers.location, 'https://seite.test/console/'); assert.equal((await get(h, '/geschaefte/blumen')).headers.location, 'https://seite.test/geschaefte/blumen'); }
  assert.equal((await get(W, '/')).body, 'START'); assert.equal((await get(W, '/impressum/')).body, 'IMPRESSUM');
});

test('Alte Links leiten weiter, auch mit Code; fremde Ziele nie', async () => {
  for (const [h, u, to] of [[W, '/app', 'https://app.seite.test/'], [W, '/App/?code=a%20b', 'https://app.seite.test/?code=a%20b'], [W, '/app/shops/s1', 'https://app.seite.test/shops/s1'], [W, '/laden/login?ziel=webseite', 'https://laden.seite.test/login?ziel=webseite'],
    [A, '/app/login', 'https://app.seite.test/login'], [A, '/laden/', 'https://laden.seite.test/'], [W, '/app//boese.test', 'https://app.seite.test//boese.test']]) { const r = await get(h, u); assert.equal(r.statusCode, 302, u); assert.equal(r.headers.location, to); assert.equal(r.headers['cache-control'], 'no-store'); }
  assert.equal((await get(W, '/apple')).statusCode, 404);
});

test('HSTS auf allen Adressen: Seiten, Dateien, Schnittstelle, Weiterleitungen, Fehler', async () => {
  for (const [h, u] of [[W, '/'], [W, '/impressum/'], [W, '/gibtesnicht'], [W, '/app'], [W, '/api/health'], [W, '/assets/css/site.css'], [A, '/'], [A, '/login'], [L, '/'], [L, '/_expo/static/js/web/entry-abc.js']]) assert.equal((await get(h, u)).headers['strict-transport-security'], 'max-age=31536000', h + u);
});

test('Links in E-Mails: Geschäfte nach laden.…, alle anderen in die App', async () => {
  const mail = async (role: string, email: string, phone: string, beta?: string) => { const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { role, email, phone, betaCode: beta, password: 'Sicher!Passwort1', acceptTerms: true, firstName: 'Kim', lastName: 'Test' } }); assert.equal(r.statusCode, 200, r.body); return one('SELECT body_text FROM email_outbox WHERE to_email = ? ORDER BY id DESC LIMIT 1', email)!.body_text as string; };
  assert.match(await mail('shop', 'l@test.de', '0151 6000021'), /https:\/\/laden\.seite\.test\/email-confirm\?token=/);
  assert.match(await mail('customer', 'k@test.de', '0151 6000022', 'Test-Code 1'), /https:\/\/app\.seite\.test\/email-confirm\?token=/);
  assert.equal((await get(A, '/email-confirm?token=abc')).headers.location, 'https://seite.test/e-mail-bestaetigen/?token=abc');
});

test('Passt der Bau nicht oder fehlt eine Angabe, bleibt alles unter /app und /laden', async () => {
  const warn = console.warn; let said = ''; console.warn = (m: string) => { said += m; };
  try {
    index('/app'); app = await buildApp(); assert.match(said, /neu bauen/); assert.equal(appBase(), 'https://seite.test/app'); assert.equal(shopBase(), 'https://seite.test/laden'); assert.equal(isApp(await get(W, '/app/login')), true); assert.equal((await get(A, '/')).body, 'START');
    index(''); config.shopHost = ''; app = await buildApp(); assert.match(said, /beide/); assert.equal(appBase(), 'https://seite.test/app');
  } finally { console.warn = warn; }
});
