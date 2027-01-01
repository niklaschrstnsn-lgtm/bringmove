/* End-to-End-Test: startet das echte Backend (mit temporärer Datenbank), das die gebaute Website ausliefert,
 * und prüft die Seiten im Browser (Chromium via Playwright) auf Desktop, Tablet und Smartphone.
 *   npm run test:e2e        (Screenshots landen in screenshots/) */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium, devices } from './pw.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4300 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}`;
const WAITLIST = process.env.LAUNCH_MODE === 'waitlist'; // Vorstart: bundesweite Warteliste, keine AGB
const DIRECT = process.env.PAYMENT_MODE !== 'platform'; // direkt untereinander bezahlen, ohne Gebühren
const OPEN = process.env.LAUNCH_MODE === 'open'; // App für alle offen, ohne AGB, mit Testzahlung
const SHOTS = join(ROOT, 'screenshots');
mkdirSync(SHOTS, { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'bm-e2e-'));
// Vorstart: kleine Ersatz-App, um den Zugangscode zu prüfen (appgate.ts)
if (WAITLIST) { mkdirSync(join(tmp, 'app')); writeFileSync(join(tmp, 'app/index.html'), '<!doctype html><html><head><title>App</title></head><body><div id="root">App</div></body></html>'); }
const api = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server.ts'], {
  cwd: join(ROOT, '../backend'),
  env: { ...process.env, ...(WAITLIST ? { WEBAPP_DIR: join(tmp, 'app'), BETA_CODE: 'e2e-code', LOCAL: 'off' } : {}), PORT: String(PORT), HOST: '127.0.0.1', DB_PATH: join(tmp, 'e2e.db'), UPLOAD_DIR: join(tmp, 'up'), WEBSITE_DIR: join(ROOT, 'dist'), NODE_ENV: 'development', DEV_OPEN_ADMIN: 'true' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let apiLog = ''; api.stdout.on('data', d => apiLog += d); api.stderr.on('data', d => apiLog += d);
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch { /* startet noch */ } await new Promise(r => setTimeout(r, 250)); }

const GUIDES = ['/ratgeber/', '/moebeltransport/', '/moebeltransport-darmstadt/', '/moebel-transportieren-ohne-auto/', '/sofa-transportieren/', '/schrank-transportieren/',
  '/waschmaschine-transportieren/', '/kuehlschrank-transportieren/', '/fahrrad-transportieren/', '/sperrgut-versenden/', '/kleinanzeigen-abholen-lassen/', '/transport-kosten/'];
const results = [];
async function t(name, fn) {
  try { await fn(); results.push(['✓', name]); } catch (e) { results.push(['✗', name, e.message.split('\n').slice(0, 9).join(' | ')]); }
}
/** Mehrere Seiten gleichzeitig prüfen (gleicher Umfang, schneller) */
async function each(list, fn, n = 3) { const rest = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (rest.length) await fn(rest.shift()); })); }
const browser = await chromium.launch();
const problems = [];
async function open(path, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') problems.push(`${path}: ${m.text()}`); });
  page.on('pageerror', e => problems.push(`${path}: ${e.message}`));
  const res = await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; }).catch(() => {});
  return { page, ctx, res };
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

try {
  await t('Seiten liefern Status 200 bzw. 404', async () => {
    for (const p of ['/', '/fahrer/', '/geschaeft-eintragen/', ...GUIDES, '/kontakt/', '/impressum/', '/datenschutz/', '/datenschutz/app/', '/konto-loeschen/', ...(WAITLIST || OPEN ? [] : ['/agb/']), '/app-start/', '/e-mail-bestaetigen/', '/passwort-zuruecksetzen/', '/warteliste-bestaetigen/', '/abmelden/', '/robots.txt', '/site.webmanifest']) assert.equal((await fetch(BASE + p)).status, 200, p);
    assert.equal((await fetch(BASE + '/gibt-es-nicht')).status, 404);
  });

  await t('Suchmaschinen: Titel, Beschreibung, eine Überschrift, Adresse und strukturierte Daten je Seite', async () => {
    const urls = [...(await (await fetch(BASE + '/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map(m => m[1]);
    for (const g of GUIDES) assert.ok(urls.includes(g), `${g} fehlt in der Sitemap`);
    const titles = new Set(), texts = new Set();
    for (const p of urls) {
      const html = await (await fetch(BASE + p)).text();
      const title = html.match(/<title>([^<]+)/)[1].replace(/&amp;/g, '&'), text = html.match(/name="description" content="([^"]+)"/)[1];
      assert.ok(title.length <= 65, `${p}: Titel zu lang (${title.length})`); assert.ok(text.length <= 165, `${p}: Beschreibung zu lang (${text.length})`);
      assert.ok(!titles.has(title) && !texts.has(text), `${p}: Titel oder Beschreibung doppelt`); titles.add(title); texts.add(text);
      assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, `${p}: h1`);
      assert.ok(html.match(/rel="canonical" href="([^"]+)"/)[1].endsWith(p), `${p}: canonical`); assert.doesNotMatch(html, /name="robots" content="noindex/);
      for (const [, j] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(j);
      for (const [, href] of html.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) if (!href.startsWith('/app')) assert.equal((await fetch(BASE + href)).status, 200, `${p} → ${href}`);
    }
    // Ratgeber: von der Übersicht aus erreichbar, mit Artikel-Daten und eigenem Text (keine Kopien voneinander)
    const hub = await (await fetch(BASE + '/ratgeber/')).text(), sentences = new Map();
    for (const g of GUIDES.slice(1)) {
      const html = await (await fetch(BASE + g)).text(); assert.ok(hub.includes(`href="${g}"`), `${g} fehlt in der Übersicht`);
      assert.match(html, /"@type":"Article"/); assert.match(html, /"name":"Ratgeber"/); assert.ok(html.includes('href="/ratgeber/"'));
      const prose = html.match(/<div class="prose">([\s\S]*?)<section class="guide-faq"/)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      assert.ok(prose.split(' ').length > 250, `${g}: zu wenig eigener Inhalt`);
      for (const s of prose.split(/[.!?] /).map(x => x.trim()).filter(x => x.length > 60)) { assert.ok(!sentences.has(s), `${g} und ${sentences.get(s)}: gleicher Satz „${s}“`); sentences.set(s, g); }
    }
    const r = await fetch(BASE + '/transport-kosten/index.html', { redirect: 'manual' });
    assert.equal(r.status, 301); assert.equal(r.headers.get('location'), '/transport-kosten/');
  });

  await t('Kostenseite: Richtwerte stimmen mit der App überein', async () => {
    const html = (await (await fetch(BASE + '/transport-kosten/')).text()).replace(/&nbsp;/g, ' ');
    const est = async b => (await fetch(BASE + '/api/orders/estimate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pickupZip: '64283', dropZip: '64283', category: 'Möbel', ...b }) })).json();
    const e = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
    for (const b of [{ size: 'XS' }, { size: 'S' }, { size: 'M' }, { size: 'L' }, { size: 'L', helpers: 1, pickupFloor: 3 }]) {
      const x = await est(b); assert.ok(html.includes(`${e(x.min)} bis ${e(x.max)}`), JSON.stringify([b, x]));
    }
  });

  await t('Keine horizontale Scrollbar (320–1920 px)', async () => {
    await each(['/', '/fahrer/', '/geschaeft-eintragen/', ...GUIDES, '/kontakt/', '/datenschutz/'], async path => { for (const width of [320, 360, 390, 768, 1024, 1280, 1920]) {
      const { page, ctx } = await open(path, { viewport: { width, height: 900 } });
      assert.equal(await noOverflow(page), 0, `${path} @ ${width}px`);
      await ctx.close();
    } });
  });

  await t('Mobile Navigation öffnet, schließt per Link und Escape', async () => {
    const { page, ctx } = await open('/', { ...devices['iPhone 13'] });
    const btn = page.locator('[data-nav-toggle]');
    await btn.click();
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('#nav').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    await btn.click(); await page.locator('#nav a[href="/#faq"]').click();
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    await page.waitForTimeout(600);
    assert.ok(await page.evaluate(() => document.querySelector('#faq').getBoundingClientRect().top < 200));
    await ctx.close();
  });

  await t('FAQ klappt auf und enthält FAQ-Schema', async () => {
    const { page, ctx } = await open('/');
    const item = page.locator('#faq .faq-item').nth(6);
    await item.locator('summary').click();
    assert.ok(await item.evaluate(d => d.open));
    const ld = await page.$$eval('script[type="application/ld+json"]', s => s.map(x => JSON.parse(x.textContent)['@type']));
    assert.ok(ld.includes('FAQPage') && ld.includes('Organization'));
    await ctx.close();
  });

  await t('Aufs Handy holen: Anleitung für iPhone und Android, nicht im FAQ-Schema', async () => {
    const { page, ctx } = await open('/', { ...devices['iPhone 13'] });
    const box = page.locator('#handy');
    for (const [name, step] of [['iPhone (Safari)', 'Zum Home-Bildschirm'], ['Android (Chrome)', 'App installieren']]) {
      await box.locator('summary', { hasText: name }).click();
      await box.locator('li', { hasText: step }).waitFor();
    }
    assert.equal(/Zugangscode/.test(await box.innerText()), WAITLIST);
    assert.equal(await noOverflow(page), 0);
    const ld = await page.$$eval('script[type="application/ld+json"]', s => s.map(x => x.textContent).join(' '));
    assert.ok(!/Zum Home-Bildschirm/.test(ld));
    await ctx.close();
  });

  if (WAITLIST) await t('Vorstart: PLZ-Check bundesweit, PLZ wird ins Formular übernommen', async () => {
    const { page, ctx } = await open('/');
    assert.equal(await page.locator('.region-map').count(), 0);
    const ort = re => page.locator('#zip-result', { hasText: re }).waitFor();
    // Knopf ohne vollständige PLZ: Hinweis statt weiterer Felder
    await page.click('[data-waitlist] button[type="submit"]');
    assert.match(await page.textContent('[data-err="zip"]'), /fünfstellige/); assert.equal(await page.locator('#wl-email').isVisible(), false);
    // echtes Tippen: Ziffern stehen in den Kästchen, Buchstaben nicht; nach der fünften Ziffer kommen Ort und Felder
    await page.locator('#wl-zip').pressSequentially('1a0115');
    assert.equal(await page.inputValue('#wl-zip'), '10115'); assert.equal(await page.locator('.plz-cells').innerText().then(x => x.replace(/\s/g, '')), '10115');
    await ort(/Berlin: Je mehr sich hier eintragen/); assert.ok(await page.locator('#wl-email').isVisible());
    await page.fill('#wl-zip', '64283'); await ort(/Darmstadt-Mitte: Hier starten wir zuerst/);
    await page.fill('#wl-zip', '00000');
    await page.waitForFunction(() => /kennen wir nicht/.test(document.querySelector('[data-err="zip"]').textContent));
    assert.equal(await page.textContent('#zip-result'), '');
    await page.click('[data-waitlist] button[type="submit"]'); assert.match(await page.textContent('[data-err="zip"]'), /kennen wir nicht/);
    await page.locator('.start').screenshot({ path: join(SHOTS, 'start-plz-unbekannt.png') });
    await ctx.close();
  });

  if (OPEN) await t('Offen für alle: App-Knöpfe statt Warteliste, Testzahlung klar benannt, keine AGB', async () => {
    const { page, ctx } = await open('/', { ...devices['Pixel 7'] });
    assert.equal(await page.locator('[data-cta="hero_app"]').getAttribute('href'), '/app/');
    assert.match(await page.textContent('[data-cta="hero_app"]'), /Jetzt Lieferung buchen/);
    if (DIRECT) { assert.equal(await page.locator('.hero-test').count(), 0); assert.doesNotMatch(await page.textContent('main'), /Servicegebühr|Testzahlung/); }
    else assert.ok(await page.locator('.hero-test', { hasText: 'kein echtes Geld' }).isVisible());
    assert.equal(await page.locator('header', { hasText: 'Warteliste' }).count(), 0);
    assert.equal(await page.locator('a[href="/agb/"]').count(), 0);
    await page.goto(BASE + '/fahrer/');
    assert.equal(await page.locator('[data-cta="driver_hero"]').getAttribute('href'), '/app/register?role=driver');
    if (DIRECT) assert.doesNotMatch(await page.textContent('main'), /Provision ab|Testzahlung/);
    else assert.ok(await page.locator('.hero-test', { hasText: 'noch kein echtes Geld' }).isVisible());
    await page.screenshot({ path: join(SHOTS, 'offen-kurier.png') });
    await page.goto(BASE + '/datenschutz/'); await page.click('main a[href="/datenschutz/app/"]');
    assert.match(await page.textContent('h1'), /für die App/); assert.equal(await noOverflow(page), 0);
    const meta = await (await fetch(BASE + '/api/meta')).json();
    assert.equal(meta.terms, false); assert.equal(meta.beta, false); assert.equal(meta.paymentTest, !DIRECT); assert.equal(meta.paymentMode, DIRECT ? 'direct' : 'platform');
    await ctx.close();
  });

  if (!WAITLIST) await t('PLZ-Check erkennt Startgebiet und markiert die Karte', async () => {
    const { page, ctx } = await open('/');
    await page.fill('#zip-check', '64285'); await page.click('[data-zipcheck] button');
    assert.match(await page.textContent('#zip-check-result'), /Bessungen liegt im Startgebiet/);
    assert.equal(await page.locator('.map-pt.is-hit').getAttribute('data-zip'), '64285');
    await page.fill('#zip-check', '60311'); await page.click('[data-zipcheck] button');
    assert.match(await page.textContent('#zip-check-result'), /noch nicht dabei/);
    await page.fill('#zip-check', '12'); await page.click('[data-zipcheck] button');
    assert.match(await page.textContent('#zip-check-result'), /fünfstellige/);
    await page.locator('.region-map').screenshot({ path: join(SHOTS, 'karte.png') });
    await ctx.close();
  });

  await t('Kunden-Warteliste: Fehlermeldungen, dann erfolgreiche Eintragung', async () => {
    const { page, ctx } = await open('/');
    const form = page.locator('[data-waitlist]');
    assert.ok(await form.locator('input[name="role"][value="customer"]').isChecked());
    await page.fill('#wl-zip', '64283'); await page.locator('#wl-email').waitFor();
    assert.equal(await page.locator('#wl-name').isVisible(), false); // Privat: nur PLZ, E-Mail, Zustimmung
    await form.locator('button[type="submit"]').click();
    assert.match(await form.locator('[data-err="email"]').textContent(), /gültige E-Mail/);
    assert.match(await form.locator('[data-err="consent"]').textContent(), /bestätige/);
    assert.equal(await page.locator('#wl-email').getAttribute('aria-invalid'), 'true');
    await page.fill('#wl-email', 'e2e-kunde@example.de');
    // Datenschutz und Impressum sind vor dem Absenden sichtbar verlinkt
    for (const l of ['Datenschutzerklärung', 'Impressum']) assert.ok(await form.locator('.wl-privacy').getByRole('link', { name: l }).isVisible(), l);
    await form.locator('input[name="consent"]').check();
    await form.locator('button[type="submit"]').click();
    await page.locator('.form-done').waitFor();
    assert.match(await page.textContent('.form-done'), /Darmstadt-Mitte/);
    await page.locator('.form-done').screenshot({ path: join(SHOTS, 'start-fertig.png') });
    // Tippfehler in der Adresse: zurück ins ausgefüllte Formular
    await page.locator('.form-done button').click(); assert.equal(await page.inputValue('#wl-email'), 'e2e-kunde@example.de'); assert.ok(await page.locator('#wl-email').evaluate(e => e === document.activeElement));
    await ctx.close();
  });

  await t('Fahrer-Warteliste speichert Kampagnen-Parameter (Mobil)', async () => {
    const { page, ctx } = await open('/fahrer/?utm_source=instagram&utm_medium=paid_social&utm_campaign=fahrer_start&utm_content=reel_a', { ...devices['Pixel 7'] });
    await page.locator('#anmelden').scrollIntoViewIfNeeded();
    await page.fill('#wl-name', 'Lea'); await page.fill('#wl-email', 'e2e-fahrer@example.de'); await page.fill('#wl-zip', '64347');
    await page.selectOption('#wl-vehicle', 'Kombi');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.locator('.form-done').waitFor();
    assert.match(await page.textContent('.form-done'), /Fast geschafft, Lea!/);
    const list = await (await fetch(BASE + '/api/admin/waitlist?role=driver')).json();
    const row = list.items.find(r => r.email === 'e2e-fahrer@example.de');
    assert.ok(row, 'Eintrag fehlt in der Datenbank');
    assert.equal(row.utm_source, 'instagram'); assert.equal(row.utm_content, 'reel_a'); assert.equal(row.vehicle_type, 'Kombi'); assert.equal(row.in_area, 1);
    await ctx.close();
  });

  await t('Seite für Geschäfte: zeigt die Beispielseite, Eintrag landet immer bei den Geschäften', async () => {
    for (const device of [devices['Pixel 7'], devices['iPhone SE']]) {
      const { page, ctx } = await open('/geschaeft-eintragen/', { ...device });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seite scrollt seitlich');
      await ctx.close();
    }
    const ctx = await browser.newContext({ ...devices['Pixel 7'] }), page = await ctx.newPage();
    await page.route('**/api/meta', r => r.fulfill({ json: { shopSignup: false, shopOpen: false, beta: false } })); // Registrierung für Geschäfte noch zu: Warteliste
    await page.goto(BASE + '/geschaeft-eintragen/?rolle=kunde&utm_source=flyer');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.shop-demo img')].every(i => i.complete && i.naturalWidth > 0)), 'Beispielbild fehlt');
    assert.match(await page.textContent('.shop-demo figcaption'), /erfunden/);
    assert.equal(await page.locator('.role-pick').isVisible(), false);
    await page.locator('.shop-intro .btn').click();
    await page.fill('#wl-company', 'Rad Beispiel'); await page.fill('#wl-name', 'Kim'); await page.fill('#wl-email', 'radladen@example.de'); await page.fill('#wl-zip', '80331');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.locator('.form-done').waitFor();
    const row = (await (await fetch(BASE + '/api/admin/waitlist?role=shop')).json()).items.find(r => r.email === 'radladen@example.de');
    assert.equal(row?.company_name, 'Rad Beispiel'); assert.equal(row.utm_source, 'flyer');
    await ctx.close();
  });

  await t('Seite für Geschäfte: Ist ihr Eingang offen, führt der Knopf direkt zu „Als Geschäft“ (auch im Vorstart), sonst bleibt die Warteliste', async () => {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const visit = async meta => { const page = await ctx.newPage(); await page.route('**/api/meta', r => r.fulfill({ json: meta })); await Promise.all([page.waitForResponse('**/api/meta'), page.goto(BASE + '/geschaeft-eintragen/')]); await page.waitForTimeout(200); return page; };
    const on = await visit({ shopSignup: true, shopOpen: true, beta: true });
    assert.equal(await on.locator('[data-waitlist]').isVisible(), false); assert.equal(await noOverflow(on), 0);
    for (const a of await on.locator('[data-shop-cta]').all()) { assert.ok(await a.isVisible()); assert.match(await a.getAttribute('href'), /\/laden\/register\?role=shop&ziel=webseite$/); }
    assert.match(await on.locator('[data-shop-login]').getAttribute('href'), /\/laden\/login\?ziel=webseite$/);
    await on.locator('#eintragen').screenshot({ path: join(SHOTS, 'geschaeft-registrierung-offen.png') });
    for (const meta of [{ shopSignup: true, shopOpen: false, beta: true }, { shopSignup: false, beta: false }]) { const off = await visit(meta); assert.ok(await off.locator('[data-waitlist]').isVisible()); assert.equal(await off.locator('.shop-intro [data-shop-cta]').getAttribute('href'), '#eintragen'); }
    await ctx.close();
  });

  await t('Rollenwahl: Geschäft vor Ort hat eigene Felder und eine eigene Gruppe', async () => {
    const { page, ctx } = await open('/?rolle=geschaeft', { ...devices['Pixel 7'] });
    assert.ok(await page.locator('input[name="role"][value="shop"]').isChecked());
    await page.fill('#wl-zip', '64283'); await page.locator('#wl-email').waitFor();
    assert.match(await page.locator('label[for="wl-company"]').innerText(), /Name des Geschäfts/);
    assert.match(await page.locator('label[for="wl-name"]').innerText(), /Ansprechperson/);
    // Formular bleibt innerhalb der Karte (ragte am Handy rechts heraus)
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('[data-waitlist] *')].every(e => e.getBoundingClientRect().right <= document.querySelector('[data-waitlist]').getBoundingClientRect().right)), 'Formular ragt aus der Karte');
    await page.fill('#wl-name', 'Kim'); await page.fill('#wl-email', 'laden@example.de');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    assert.match(await page.textContent('[data-err="companyName"]'), /Namen deines Geschäfts/);
    await page.fill('#wl-company', 'Blumen Beispiel');
    await page.locator('[data-waitlist]').screenshot({ path: join(SHOTS, 'geschaeft-formular.png') });
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.locator('.form-done').waitFor(); assert.match(await page.textContent('.form-done'), /Geschäfte aus deiner Region/);
    const list = await (await fetch(BASE + '/api/admin/waitlist?role=shop')).json();
    assert.equal(list.items.find(r => r.email === 'laden@example.de')?.company_name, 'Blumen Beispiel');
    if (WAITLIST) {
      await page.goto(BASE + '/'); await page.click('#tab-geschaefte');
      await page.locator('#geschaefte').screenshot({ path: join(SHOTS, 'geschaeft-abschnitt.png') });
      await page.locator('#geschaefte a.btn').click(); await page.waitForURL(/\/geschaeft-eintragen\//); assert.ok(await page.locator('input[name="role"][value="shop"]').isChecked());
    }
    await ctx.close();
  });

  if (WAITLIST && process.env.PAYMENT_MODE !== 'platform') await t('Videos auf Startseite und Kurier-Seite laden erst nach dem Tippen, auch auf dem Handy im Querformat', async () => {
    for (const [path, file, label] of [['/', 'bringmove-quer', 'BringMove in einer Minute'], ['/fahrer/', 'kurier-quer', 'Kurier werden']]) for (const width of [1280, 390]) {
      const { page, ctx } = await open(path, { viewport: { width, height: 844 } }); const got = []; page.on('request', r => { if (r.url().includes('.mp4')) got.push(r.url()); });
      await page.locator('[data-film]').scrollIntoViewIfNeeded(); assert.equal(got.length, 0);
      await page.locator('[data-film]').click(); const src = await page.locator('.film video').getAttribute('src'); assert.equal(await page.locator('.film video').evaluate(v => v.muted), false);
      assert.ok(src.includes(file + '.mp4?v='), src); assert.ok((await page.locator('.film video').getAttribute('aria-label')).includes(label)); const b = await page.locator('.film').boundingBox(); assert.ok(Math.abs(b.width / b.height - 16 / 9) < .03 && b.x >= 0 && b.x + b.width <= width, JSON.stringify(b)); const r = await fetch(BASE + src); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'video/mp4'); await ctx.close();
    }
  });
  else await t('Ohne Vorstart oder mit Plattform-Zahlung keine Videos (Inhalt würde nicht stimmen)', async () => {
    for (const path of ['/', '/fahrer/']) { const { page, ctx } = await open(path); assert.equal(await page.locator('[data-film]').count(), 0); await ctx.close(); }
  });
  if (WAITLIST) await t('Startseite: Link zu allen Geschäften erst, wenn dort jemand steht', async () => {
    for (const n of [0, 3]) {
      const { page, ctx } = await open('/robots.txt'); await page.route('**/api/meta', r => r.fulfill({ json: { localSites: n } }));
      const got = page.waitForResponse(/\/api\/meta/); await page.goto(BASE + '/'); await got; await page.waitForTimeout(200); await page.click('#tab-geschaefte');
      const a = page.locator('[data-sites] a[href="/geschaefte"]'); assert.equal(await a.count(), n ? 1 : 0); assert.equal(await page.locator('[data-sites]').isVisible(), n > 0); await ctx.close();
    }
  });

  if (WAITLIST) await t('Vorstart: /app zeigt „startet bald“, kein Knopf führt in die App, Zugangscode öffnet sie', async () => {
    const { page, ctx } = await open('/app/login', { ...devices['Pixel 7'] });
    assert.match(await page.textContent('h1'), /startet bald/); assert.equal(await noOverflow(page), 0);
    await page.screenshot({ path: join(SHOTS, 'app-startet-bald.png') });
    await page.locator('summary').click(); await page.fill('#app-code', 'falsch');
    await page.route('**/app/?code=falsch', r => r.continue());
    await page.locator('details button').click(); await page.locator('[role="alert"]', { hasText: 'stimmt nicht' }).waitFor();
    problems.splice(0, problems.length, ...problems.filter(p => !/403/.test(p))); // falscher Code: gewollte Antwort 403
    await page.screenshot({ path: join(SHOTS, 'app-code-falsch.png') });
    await page.fill('#app-code', 'E2E-Code'); await page.locator('details button').click(); await page.locator('#root').waitFor({ state: 'attached' });
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/app/');
    await page.goto(BASE + '/app/login'); assert.equal(await page.locator('#root').count(), 1);
    for (const p of ['/', '/fahrer/', '/kontakt/']) { await page.goto(BASE + p); assert.equal(await page.locator('a[href^="/app"]').count(), 0, p); }
    await ctx.close();
  });

  await t('Rollenwahl: Unternehmen zeigt Firmenfelder und wird gespeichert', async () => {
    const { page, ctx } = await open('/fahrer/?rolle=company');
    assert.ok(await page.locator('input[name="role"][value="company"]').isChecked());
    assert.ok(await page.locator('#wl-company').isVisible());
    assert.equal(await page.locator('#wl-vehicle').isVisible(), false);
    await page.fill('#wl-name', 'Ali'); await page.fill('#wl-email', 'firma@example.de'); await page.fill('#wl-zip', '64295');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    assert.match(await page.textContent('[data-err="companyName"]'), /Namen deines Unternehmens/);
    await page.fill('#wl-company', 'Muster Transporte GmbH');
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.locator('.form-done').waitFor();
    assert.match(await page.textContent('.form-done'), /Transportunternehmen/);
    const list = await (await fetch(BASE + '/api/admin/waitlist?role=company')).json();
    assert.equal(list.items.find(r => r.email === 'firma@example.de')?.company_name, 'Muster Transporte GmbH');
    // Startseite: Kunde ist vorausgewählt und braucht keinen Namen, Kuriere geben den Vornamen an, Firmen auch den Firmennamen
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.fill('#wl-zip', '64283'); await page.locator('#wl-email').waitFor();
    for (const [who, name, company] of [['Kurier', true, false], ['firma', true, true], ['liefern lassen', false, false]]) {
      await page.locator('label.who-opt', { hasText: who }).click();
      assert.equal(await page.locator('#wl-name').isVisible(), name, who); assert.equal(await page.locator('#wl-company').isVisible(), company, who);
    }
    await ctx.close();
  });

  await t('Server-Fehler und fehlende Verbindung werden verständlich angezeigt', async () => {
    const { page, ctx } = await open('/fahrer/');
    await page.route('**/api/waitlist', r => r.abort());
    await page.fill('#wl-name', 'Max'); await page.fill('#wl-email', 'max@example.de'); await page.fill('#wl-zip', '64283');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('[data-waitlist] [data-status]').textContent.length > 0);
    assert.match(await page.textContent('[data-waitlist] [data-status]'), /Keine Verbindung/);
    assert.equal(await page.locator('[data-waitlist] button[type="submit"]').isDisabled(), false);
    await page.unroute('**/api/waitlist');
    await page.route('**/api/waitlist', r => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'zip', message: 'Bitte gib eine gültige fünfstellige PLZ ein.' }) }));
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('[data-err="zip"]').textContent.length > 0);
    await ctx.close();
  });

  await t('UTM-Parameter werden von der Startseite zur Fahrer-Seite weitergegeben', async () => {
    const { page, ctx } = await open('/?utm_source=tiktok&utm_campaign=test');
    const href = await page.locator('#fahrer .aud-more').getAttribute('href');
    assert.match(href, /^\/fahrer\/\?utm_source=tiktok&utm_campaign=test/);
    await ctx.close();
  });

  await t('Mobile Sticky-CTA auf der Fahrer-Seite erscheint nach dem Hero', async () => {
    const { page, ctx } = await open('/fahrer/', { ...devices['iPhone 13'] });
    assert.equal(await page.locator('[data-sticky-cta]').evaluate(e => e.classList.contains('is-visible')), false);
    await page.evaluate(() => window.scrollTo(0, 1600)); await page.waitForTimeout(500);
    assert.ok(await page.locator('[data-sticky-cta]').evaluate(e => e.classList.contains('is-visible')));
    await page.evaluate(() => document.querySelector('#anmelden').scrollIntoView()); await page.waitForTimeout(500);
    assert.equal(await page.locator('[data-sticky-cta]').evaluate(e => e.classList.contains('is-visible')), false);
    await ctx.close();
  });

  await t('Gestenleiste: kein weißer Balken unten, Knopf und Fußzeile nicht verdeckt', async () => {
    const NAVY = 'rgb(21, 86, 220)', FOOT = 'rgb(18, 71, 184)', WHITE = 'rgb(255, 255, 255)';
    for (const path of ['/', '/fahrer/']) {
      const { page, ctx } = await open(path, { viewport: { width: 393, height: 780 }, isMobile: true, hasTouch: true });
      const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 48, bottomMax: 48 } });
      const root = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      await page.waitForTimeout(400); assert.equal(await root(), NAVY, path + ' oben');
      await page.evaluate(() => window.scrollTo({ top: 1800, behavior: 'instant' })); await page.waitForTimeout(700);
      const bar = await page.locator('[data-sticky-cta]').evaluate(e => ({ bg: getComputedStyle(e).backgroundColor, bottom: e.getBoundingClientRect().bottom, btn: e.firstElementChild.getBoundingClientRect().bottom }));
      assert.equal(bar.bg, NAVY); assert.equal(await root(), NAVY, path + ' Knopfleiste'); assert.equal(Math.round(bar.bottom), 780); assert.ok(bar.btn <= 780 - 48, 'Knopf über der Gestenleiste');
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })); await page.waitForTimeout(700);
      assert.equal(await root(), FOOT, path + ' Fußzeile'); assert.equal(await page.locator('[data-sticky-cta]').evaluate(e => e.classList.contains('is-visible')), false);
      const foot = await page.locator('.site-footer').evaluate(e => ({ bottom: e.getBoundingClientRect().bottom, text: Math.max(...[...e.querySelectorAll('p,a')].map(x => x.getBoundingClientRect().bottom)) }));
      assert.ok(Math.abs(foot.bottom - 780) < 1.5, 'Fußzeile bis zum Rand'); assert.ok(foot.text <= 780 - 48, 'Text über der Gestenleiste');
      await ctx.close();
    }
    const { page, ctx } = await open('/kontakt/', { viewport: { width: 393, height: 780 }, isMobile: true });
    await page.waitForTimeout(400); assert.ok([WHITE, FOOT].includes(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)));
    await ctx.close();
  });

  await t('Sicherheits-Header und keine externen Anfragen', async () => {
    const res = await fetch(BASE + '/');
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const { page, ctx } = await open('/');
    const external = [];
    page.on('request', r => { if (!r.url().startsWith(BASE)) external.push(r.url()); });
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepEqual(external, []);
    await ctx.close();
  });

  await t('Tastatur: Skip-Link und sichtbarer Fokus', async () => {
    const { page, ctx } = await open('/');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
    assert.ok(await page.evaluate(() => document.activeElement.getBoundingClientRect().top >= 0));
    await ctx.close();
  });

  const mailToken = async (to, template) => {
    const list = await (await fetch(BASE + '/api/admin/emails')).json();
    const m = list.find(x => x.to_email === to && x.template === template);
    assert.ok(m, `keine Mail ${template} an ${to}`);
    return decodeURIComponent(m.body_text.match(/\?token=([\w.%-]+)/)[1]);
  };
  const api = (path, body) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

  await t('Warteliste: Bestätigungsmail → Bestätigungsseite → Abmeldeseite', async () => {
    const { page, ctx } = await open('/?rolle=kunde');
    await page.fill('#wl-zip', '64289'); await page.fill('#wl-email', 'doi@example.de');
    await page.locator('[data-waitlist] input[name="consent"]').check();
    await page.locator('[data-waitlist] button[type="submit"]').click();
    await page.locator('.form-done').waitFor();
    assert.match(await page.textContent('.form-done'), /Bitte bestätige noch deine Anmeldung/);
    const token = await mailToken('doi@example.de', 'waitlistConfirm');
    await page.goto(`${BASE}/warteliste-bestaetigen/?token=${encodeURIComponent(token)}`, { waitUntil: 'networkidle' });
    await page.locator('[data-state="ok"]:not([hidden])').waitFor();
    assert.ok(await page.locator('[data-ok-customer]').isVisible());
    assert.equal(new URL(page.url()).search, '', 'Token wird aus der Adresszeile entfernt');
    await page.goto(`${BASE}/warteliste-bestaetigen/?token=${encodeURIComponent(token)}`, { waitUntil: 'networkidle' });
    assert.match(await page.locator('[data-state="error"]').textContent(), /bereits verwendet/);
    const list = await (await fetch(BASE + '/api/admin/emails')).json();
    const unsub = decodeURIComponent(list.find(x => x.to_email === 'doi@example.de').body_text.match(/abmelden\/\?token=([\w.%-]+)/)[1]);
    await page.goto(`${BASE}/abmelden/?token=${encodeURIComponent(unsub)}`, { waitUntil: 'networkidle' });
    await page.click('[data-token-page] button[type="submit"]');
    await page.locator('[data-state="ok"]:not([hidden])').waitFor();
    const rows = await (await fetch(BASE + '/api/admin/waitlist')).json();
    assert.ok(!rows.items.some(r => r.email === 'doi@example.de'), 'Eintrag ist gelöscht');
    await ctx.close();
  });

  await t('Werbe-Link: Formular steht am Handy direkt unter dem Kopfbereich', async () => {
    const top = async path => {
      const { page, ctx } = await open(path, { ...devices['iPhone 13'] });
      const y = await page.locator('[data-waitlist]').first().evaluate(e => e.getBoundingClientRect().top + scrollY);
      const h = page.viewportSize().height; await ctx.close(); return y / h;
    };
    const ad = await top('/?rolle=kunde&utm_source=facebook&utm_campaign=kunden');
    assert.ok(ad < 4, `Formular erst nach ${ad.toFixed(1)} Bildschirmen`);
    if (WAITLIST) assert.ok(await top('/') < .5, 'im Vorstart steht das Formular immer im Kopf');
    else assert.ok(await top('/') > ad, 'ohne Werbe-Link bleibt das Formular unten');
  });

  await t('Startseite: vier Reiter für Zielgruppen, auch per Tastatur und Link, ohne JavaScript alles sichtbar', async () => {
    const { page, ctx } = await open('/', { ...devices['Pixel 7'] });
    const ids = ['privat', 'fahrer', 'firmen', 'geschaefte'], shown = () => page.evaluate(x => x.filter(i => !document.getElementById(i).hidden), ids);
    assert.deepEqual(await shown(), ['privat']);
    for (const id of ids) { await page.click('#tab-' + id); assert.deepEqual(await shown(), [id]); assert.equal(await page.getAttribute('#tab-' + id, 'aria-selected'), 'true'); assert.equal(await noOverflow(page), 0, id); await page.locator('#fuer-wen').screenshot({ path: join(SHOTS, `start-${id}.png`) }); }
    await page.keyboard.press('ArrowRight'); assert.deepEqual(await shown(), ['privat']);
    await page.keyboard.press('ArrowLeft'); assert.deepEqual(await shown(), ['geschaefte']); await page.keyboard.press('Home'); assert.deepEqual(await shown(), ['privat']);
    if (WAITLIST) { // Knopf im Reiter stellt das Formular passend ein und führt hin
      await page.click('#tab-fahrer'); await page.click('#fahrer a.btn');
      assert.ok(await page.locator('input[name="role"][value="driver"]').isChecked()); assert.ok(await page.locator('#wl-zip').evaluate(e => e === document.activeElement));
      await page.waitForTimeout(900); assert.ok(await page.locator('#app').evaluate(e => { const y = e.getBoundingClientRect().top; return y >= 0 && y < innerHeight / 2; }));
    }
    await ctx.close();
    const link = await open('/#fahrer'); assert.ok(await link.page.locator('#fahrer').isVisible()); assert.equal(await link.page.locator('#privat').isVisible(), false); await link.ctx.close();
    const plain = await open('/', { javaScriptEnabled: false }); for (const id of ids) assert.ok(await plain.page.locator('#' + id).isVisible(), id + ' ohne JavaScript'); assert.ok(await plain.page.locator('#wl-email').isVisible()); await plain.ctx.close();
  });

  if (WAITLIST) await t('Startseite: Hinweis für Geschäfte nur, wenn ihr Eingang offen ist; Knopfleiste verdeckt das Formular nicht', async () => {
    for (const shopOpen of [true, false]) {
      const { page, ctx } = await open('/robots.txt', { ...devices['Pixel 7'] }); await page.route('**/api/meta', r => r.fulfill({ json: { shopOpen, localSites: 0 } }));
      const got = page.waitForResponse(/\/api\/meta/); await page.goto(BASE + '/'); await got; await page.waitForTimeout(200);
      assert.equal(await page.locator('[data-shop-now]').isVisible(), false);
      await page.locator('label.who-opt', { hasText: 'Geschäft' }).click(); assert.equal(await page.locator('[data-shop-now]').isVisible(), shopOpen);
      await page.fill('#wl-zip', '64283'); await page.locator('#wl-email').waitFor();
      await page.locator('[data-waitlist] button[type="submit"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
      assert.equal(await page.locator('[data-sticky-cta]').evaluate(e => e.classList.contains('is-visible')), false);
      await ctx.close();
    }
  });

  await t('Marktplatz nur ein Satz „zum Start dabei“, keine Auswahl, alter Link zählt als Kunde; frühere Einträge bleiben bestätigbar', async () => {
    const { page, ctx } = await open('/?rolle=marktplatz&utm_source=fb&utm_campaign=markt');
    assert.equal(await page.locator('input[name="role"][value="market"]').count(), 0);
    assert.ok(await page.locator('input[name="role"][value="customer"]').isChecked());
    const home = await (await fetch(BASE + '/')).text(), soon = 'Zum Start sind auch ein Marktplatz und eine Community mit Gruppen dabei.'; // angekündigt, solange Kunden noch nicht in die App kommen
    assert.equal(home.split(soon).length, WAITLIST ? 2 : 1); assert.doesNotMatch(home.replace(soon, ''), /Marktplatz|App Store|Google Play|Demnächst/);
    for (const path of ['/fahrer/', '/kontakt/', '/warteliste-bestaetigen/']) assert.doesNotMatch(await (await fetch(BASE + path)).text(), /Marktplatz|App Store|Google Play|Demnächst/, path);
    await api('/api/waitlist', { role: 'market', email: 'markt@example.de', zip: '64289', consent: true });
    const token = await mailToken('markt@example.de', 'waitlistConfirm');
    await page.goto(`${BASE}/warteliste-bestaetigen/?token=${encodeURIComponent(token)}`, { waitUntil: 'networkidle' });
    await page.locator('[data-ok-customer]:not([hidden])').waitFor();
    await ctx.close();
  });

  await t('Passwort vergessen: Link aus der Mail → neues Passwort → Login klappt', async () => {
    await api('/api/auth/register', { role: 'customer', email: 'reset@example.de', password: 'Alt!Passwort11', firstName: 'Rita', lastName: 'Test', phone: '+4915100000077', acceptTerms: true, betaCode: 'e2e-code' });
    await api('/api/auth/password/forgot', { email: 'reset@example.de' });
    const token = await mailToken('reset@example.de', 'passwordReset');
    const { page, ctx } = await open(`/passwort-zuruecksetzen/?token=${encodeURIComponent(token)}`, { ...devices['iPhone 13'] });
    await page.fill('#pw-new', 'kurz'); await page.click('[data-token-page] button[type="submit"]');
    assert.match(await page.textContent('[data-err="password"]'), /Mindestens 10 Zeichen/);
    await page.fill('#pw-new', 'Neu!Passwort22'); await page.fill('#pw-repeat', 'Neu!Passwort2X');
    await page.click('[data-token-page] button[type="submit"]');
    assert.match(await page.textContent('[data-err="repeat"]'), /stimmen nicht überein/);
    await page.fill('#pw-repeat', 'Neu!Passwort22');
    await page.click('[data-token-page] button[type="submit"]');
    await page.locator('[data-state="ok"]:not([hidden])').waitFor();
    await page.screenshot({ path: join(SHOTS, 'passwort-zuruecksetzen-mobil.png') });
    const login = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'reset@example.de', password: 'Neu!Passwort22' }) });
    assert.equal(login.status, 200);
    await ctx.close();
  });

  await t('E-Mail bestätigen: gültiger und ungültiger Link', async () => {
    const token = await mailToken('reset@example.de', 'verifyEmail');
    const { page, ctx } = await open(`/e-mail-bestaetigen/?token=${encodeURIComponent(token)}`);
    await page.locator('[data-state="ok"]:not([hidden])').waitFor();
    await page.goto(`${BASE}/e-mail-bestaetigen/?token=${'x'.repeat(43)}`, { waitUntil: 'networkidle' });
    await page.locator('[data-state="error"]:not([hidden])').waitFor();
    assert.match(await page.textContent('[data-error-text]'), /ungültig/);
    await page.goto(`${BASE}/passwort-zuruecksetzen/`, { waitUntil: 'networkidle' });
    assert.match(await page.textContent('[data-error-text]'), /fehlt ein Teil/);
    await ctx.close();
  });

  await t('Screenshots (Desktop, Tablet, Smartphone)', async () => {
    await each([['/', 'start'], ['/fahrer/', 'fahrer'], ['/kontakt/', 'kontakt'], ...['/geschaeft-eintragen/', ...GUIDES].map(p => [p, p.replaceAll('/', '')])], async ([path, name]) => { for (const [vp, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['tablet', { ...devices['iPad Mini'] }], ['mobil', { ...devices['iPhone 13'] }]]) {
      const { page, ctx } = await open(path, opts);
      await page.evaluate(() => document.querySelectorAll('.reveal').forEach(e => e.classList.add('is-in')));
      await page.waitForTimeout(1300);
      await page.screenshot({ path: join(SHOTS, `${name}-${vp}.png`), fullPage: vp !== 'desktop' || name !== 'start' ? true : false });
      if (name === 'start' && vp === 'desktop') await page.screenshot({ path: join(SHOTS, `${name}-${vp}-voll.png`), fullPage: true });
      await ctx.close();
    } });
  });

  await t('Keine Konsolenfehler oder CSP-Verstöße', async () => {
    const relevant = problems.filter(p => !/net::ERR_FAILED|Failed to load resource|status of 4\d\d/.test(p));
    assert.deepEqual(relevant, []);
  });
} finally {
  await browser.close();
  api.kill();
}

for (const [s, n, e] of results) console.log(`${s} ${n}${e ? `\n    → ${e}` : ''}`);
const failed = results.filter(r => r[0] === '✗').length;
console.log(`\n${results.length - failed}/${results.length} bestanden`);
if (failed) { console.log('\nAPI-Log (Ende):\n' + apiLog.split('\n').slice(-15).join('\n')); process.exit(1); }
