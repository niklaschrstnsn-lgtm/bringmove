/* App-Aufnahmen für die Filme (marketing/vorstellung): Jede Aufnahme ist eine Bildfolge mit 25 Bildern je Sekunde aus der laufenden Demo-App.
 * Ein weißer Punkt zeigt, wo getippt wird, wie bei einer Bildschirmaufnahme auf dem Handy. Zifferntasten und Kamera gehören zum Handy, nicht zur App;
 * sie sind hier nachgebaut. Alle Personen und Aufträge sind erfunden.
 * Start: cd e2e && [NUR=code,foto] npx playwright test -c werbung.config.ts film   → marketing/screenshots/film/<name>/NNN.jpg (nicht im Repo) */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { btn, email, fill, open, register, verifyCustomer } from '../tests/app/helpers';
import { IMG, ROOT, account, api, as, dataUrl, driver, go, upload } from './hilfen';

const OUT = ROOT + 'marketing/screenshots/film/', KARTEN = OUT + 'karten/', NUR = process.env.NUR?.split(',');
mkdirSync(KARTEN, { recursive: true });
const WERKTAG = new Date('2027-01-12T12:05:00Z'); // ein gewöhnlicher Dienstag, damit kein Feiertag im Bild steht
const seen = (page: Page, t: string | RegExp) => page.getByText(t, { exact: typeof t === 'string' }).filter({ visible: true });

/* ---------- Kamera der Aufnahme ---------- */
class Rolle {
  n = 0; dir: string;
  constructor(public page: Page, name: string) { this.dir = `${OUT}${name}/`; rmSync(this.dir, { recursive: true, force: true }); mkdirSync(this.dir, { recursive: true }); }
  pfad(i: number) { return `${this.dir}${String(i).padStart(3, '0')}.jpg`; }
  /** ein Bild aufnehmen */
  async bild() { await this.page.screenshot({ path: this.pfad(++this.n), type: 'jpeg', quality: 90 }); }
  /** letztes Bild stehen lassen (Sekunden) */
  async halt(sek: number) { await this.bild(); for (let i = 1; i < sek * 25; i++, this.n++) copyFileSync(this.pfad(this.n), this.pfad(this.n + 1)); }
  /** Bild für Bild etwas ändern; p läuft von 0 bis 1 */
  async lauf(sek: number, f: (p: number, i: number) => Promise<unknown>) { const n = Math.round(sek * 25); for (let i = 1; i <= n; i++) { await f(i / n, i); await this.bild(); } }
  /** Finger: kommt, drückt (dann passiert `tun`), geht */
  async tipp(ziel: Locator | [number, number], tun?: () => Promise<unknown>, tempo = 1) {
    let x: number, y: number;
    if (Array.isArray(ziel)) [x, y] = ziel; else { const b = (await ziel.boundingBox())!; x = b.x + b.width / 2; y = b.y + b.height / 2; }
    const punkt = (o: number, s: number) => this.page.evaluate(([a, b, c, d]) => {
      let e = document.getElementById('tipp'); if (!e) { e = document.createElement('div'); e.id = 'tipp'; document.body.appendChild(e); }
      e.style.cssText = `position:fixed;left:${a - 26}px;top:${b - 26}px;width:52px;height:52px;border-radius:50%;background:rgba(3,70,174,.38);border:3px solid #fff;box-shadow:0 3px 14px rgba(0,0,0,.4);z-index:99999;pointer-events:none;opacity:${c};transform:scale(${d})`;
    }, [x, y, o, s] as const);
    for (const [o, s] of (tempo > 1 ? [[.8, 1.1]] : [[.35, 1.5], [.75, 1.25], [1, 1.1]])) { await punkt(o, s); await this.bild(); }
    await punkt(1, .82); await this.bild();
    if (tun) await tun(); else if (!Array.isArray(ziel)) await ziel.click(); else await this.page.mouse.click(x, y);
    await this.bild();
    for (const [o, s] of (tempo > 1 ? [[.4, 1.1]] : [[.7, 1], [.3, 1.2]])) { await punkt(o, s); await this.bild(); }
    await punkt(0, 1);
  }
  /** weich scrollen (auch in der eingebetteten Geschäftsseite) */
  async scrollen(sek: number, um: number, wo: Locator) {
    const von = await wo.evaluate(e => (e as any).scrollTop as number);
    await this.lauf(sek, p => wo.evaluate((e, y) => { (e as HTMLElement).style.scrollBehavior = 'auto'; e.scrollTop = y; }, von + um * p * p * (3 - 2 * p)));
  }
}
/** der gerade sichtbare Scrollbereich der App */
const scroller = async (page: Page) => { const h = await page.evaluateHandle(() => {
  const l = [...document.querySelectorAll('div')].filter(e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 40 && b.width > 300 && b.left >= 0 && b.left < 40 && e.checkVisibility(); });
  document.querySelectorAll('[data-rolle]').forEach(e => e.removeAttribute('data-rolle')); l.at(-1)?.setAttribute('data-rolle', '1'); return !!l.length; });
  expect(await h.jsonValue(), 'kein Scrollbereich').toBe(true); return page.locator('[data-rolle]'); };

/* ---------- Teile des Handys ---------- */
/** Zifferntasten einblenden (wie auf jedem Handy) */
const tasten = (page: Page, an: boolean) => page.evaluate(on => {
  document.getElementById('tasten')?.remove(); if (!on) return;
  const d = document.createElement('div'); d.id = 'tasten'; d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:286px;background:#D3D6DD;z-index:9999;display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:8px 7px 34px;pointer-events:none';
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']) { const b = document.createElement('div'); b.id = 'taste' + k; b.textContent = k; b.style.cssText = `border-radius:6px;display:grid;place-items:center;font:400 25px system-ui,sans-serif;color:#000;${k && k !== '⌫' ? 'background:#fff;box-shadow:0 1px 0 #898A8D' : ''}`; d.appendChild(b); }
  document.body.appendChild(d);
}, an);
const ziffer = async (r: Rolle, z: string) => {
  const t = r.page.locator('#taste' + z);
  await r.tipp(t, async () => { await t.evaluate(e => { (e as HTMLElement).style.background = '#AEB3BE'; }); await r.page.keyboard.type(z); }, 2);
  await t.evaluate(e => { (e as HTMLElement).style.background = '#fff'; });
};
/** Kamera des Handys: Sucher zeigt einen Ausschnitt aus der Filmszene, dann auslösen; das Foto landet wirklich in der App */
const SUCHER = OUT + 'sucher/';
const sucher = (name: string, schnitt: string, ab: number, sek: number) => { const d = `${SUCHER}${name}/`; rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(ab), '-t', String(sek), '-i', ROOT + 'marketing/vorstellung/clips/einladen.mp4', '-vf', `crop=${schnitt},scale=1170:1560:flags=lanczos,fps=25`, '-q:v', '3', d + '%03d.jpg']); return (i: number) => `${d}${String(i).padStart(3, '0')}.jpg`; };
const kamera = (page: Page, src: string | null, o: { blitz?: number; druck?: boolean } = {}) => page.evaluate(async ([s, b, dr]) => {
  let k = document.getElementById('kamera'); if (!s) { k?.remove(); return; }
  if (!k) { k = document.createElement('div'); k.id = 'kamera'; k.style.cssText = 'position:fixed;inset:0;background:#000;z-index:9998'; k.innerHTML = '<img style="position:absolute;left:0;top:96px;width:100%;height:520px;object-fit:cover"><div class="r" style="position:absolute;left:50%;top:356px;width:150px;height:150px;margin:-75px 0 0 -75px;border:2px solid #FFD60A;border-radius:6px"></div><div style="position:absolute;left:0;right:0;top:640px;text-align:center;font:600 15px system-ui,sans-serif;color:#FFD60A">FOTO</div><div class="a" style="position:absolute;left:50%;top:680px;width:78px;height:78px;margin-left:-39px;border-radius:50%;border:4px solid #fff;display:grid;place-items:center"><i style="width:62px;height:62px;border-radius:50%;background:#fff;display:block"></i></div><div class="b" style="position:absolute;inset:0;background:#fff;opacity:0"></div>'; document.body.appendChild(k); }
  const i = k.querySelector('img')!; i.src = s as string; await i.decode(); (k.querySelector('.b') as HTMLElement).style.opacity = String(b); (k.querySelector('i') as HTMLElement).style.transform = `scale(${dr ? .84 : 1})`;
}, [src, o.blitz ?? 0, !!o.druck] as const);
async function fotografieren(r: Rolle, knopf: Locator, film: (i: number) => string, sek: number) {
  const wahl = r.page.waitForEvent('filechooser'); await r.tipp(knopf); const datei = await wahl;
  const n = Math.round(sek * 25); let letzte = '';
  for (let i = 1; i <= n; i++) { letzte = film(i); await kamera(r.page, dataUrl(letzte), { druck: i > n - 3 }); if (i > n - 7) await r.page.evaluate(q => { let e = document.getElementById('tipp')!; e.style.left = '169px'; e.style.top = '693px'; e.style.opacity = String(q); e.style.transform = 'scale(1)'; }, Math.min(1, (i - n + 7) / 3)); await r.bild(); }
  await r.page.evaluate(() => { document.getElementById('tipp')!.style.opacity = '0'; });
  for (const b of [1, .8, .5, .25]) { await kamera(r.page, dataUrl(letzte), { blitz: b }); await r.bild(); }
  await datei.setFiles(letzte); await r.page.waitForTimeout(700); await kamera(r.page, null); await r.bild();
}

/* ---------- Karte: Fahrt auf echten Straßen in Darmstadt (Rheinstraße, Neckarstraße, Hügelstraße) ---------- */
const PX: [number, number][] = [[33, 456], [200, 421], [330, 393], [410, 381.5], [430, 387], [443, 410], [458, 463], [475, 540], [490, 610], [573, 597], [673, 578], [757, 561], [857, 540], [957, 517]];
const punkte = PX.map(([x, y]) => { const n = 2 ** 16, X = 34340 + x / 256, Y = 22261 + y / 256; return { lng: X / n * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / n))) * 180 / Math.PI, x, y }; });
const weg = (q: number) => { const l = punkte.slice(1).map((p, i) => Math.hypot(p.x - punkte[i].x, p.y - punkte[i].y)), ganz = l.reduce((a, b) => a + b, 0); let s = q * ganz, i = 0; while (i < l.length - 1 && s > l[i]) s -= l[i++];
  const a = punkte[i], b = punkte[i + 1], f = Math.min(1, s / l[i]); return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, heading: Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI, km: (1 - q) * ganz * 1.57 / 1000 }; };
/** Kartenbilder doppelt so scharf: je Kachel die vier der nächsten Stufe (Nutzungsregeln: wenige Kacheln, Zwischenspeicher) */
async function karte(page: Page) {
  const kachel = (z: number, x: number, y: number) => { const f = `${KARTEN}${z}-${x}-${y}.png`; if (!existsSync(f)) execFileSync('curl', ['-sS', '--fail', '-A', 'map-preview/1.0', '-o', f, `https://tile.openstreetmap.org/${z}/${x}/${y}.png`]); return readFileSync(f).toString('base64'); };
  await page.route('https://tile.openstreetmap.org/**', r => { const [z, x, y] = r.request().url().match(/(\d+)\/(\d+)\/(\d+)\.png/)!.slice(1).map(Number);
    const teile = [0, 1, 2, 3].map(i => `<image x="${i % 2 * 256}" y="${(i >> 1) * 256}" width="256" height="256" href="data:image/png;base64,${kachel(z + 1, x * 2 + i % 2, y * 2 + (i >> 1))}"/>`).join('');
    return r.fulfill({ contentType: 'image/svg+xml', headers: { 'cache-control': 'max-age=86400', 'access-control-allow-origin': '*' }, body: `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${teile}</svg>` }); });
  // Position des Kuriers kommt sonst vom Handy (GPS); hier wird sie vorgegeben
  await page.evaluate(() => { const d = (globalThis as any).BringMoveDemo, alt = d.request.bind(d); d.request = async (m: string, u: string, h: any, b: any) => { const r = await alt(m, u, h, b), f = (globalThis as any).__fahrt;
    if (f && /\/track$/.test(u) && r.status === 200) { const s = Math.max(1, Math.round(f.km / 24 * 60)); r.body = { ...r.body, ...f.ziel, driverPosition: { lat: f.lat, lng: f.lng }, heading: f.heading, simulated: false, sharing: true, precise: true, locationAt: Date.now(), remainingKm: Math.max(.1, Math.round(f.km * 10) / 10), remainingMin: s, eta: Date.now() + s * 60_000, etaSource: 'estimate' }; } return r; }; });
}
const stelle = async (page: Page, q: number, ziel: 'pickup' | 'drop') => {
  const w = weg(q), a = weg(0), z = weg(1), o = { lat: a.lat, lng: a.lng }, e = { lat: z.lat, lng: z.lng };
  await page.evaluate(f => { (globalThis as any).__fahrt = f; }, { ...w, ziel: { pickup: ziel === 'pickup' ? e : o, drop: ziel === 'pickup' ? o : e, target: ziel } });
  await page.clock.runFor(5000); await page.waitForTimeout(90);
};

/* ---------- Aufnahmen ---------- */
test('Filmaufnahmen', async ({ page }) => {
  test.setTimeout(1_500_000);
  const will = (n: string) => !NUR || NUR.includes(n);
  await page.clock.install({ time: WERKTAG });
  await page.goto('/'); await page.waitForFunction(() => (globalThis as any).BringMoveDemo); await page.evaluate(() => (globalThis as any).BringMoveDemo.ready);
  const meta = await api(page, 'GET', '/meta'), day = (n: number) => { const d = new Date(meta.today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const lena = await account(page, 'customer', 'Lena', 'Becker'), tarek = await driver(page, 'Tarek', 'Sahin', 'mercedes-sprinter', 'DA-TS 330'), jonas = await driver(page, 'Jonas', 'Weber', 'vw-crafter', 'DA-JW 77'), mira = await driver(page, 'Mira', 'Hoffmann', 'ford-transit-custom', 'DA-MH 512');
  const pic = (t: string, f: string) => upload(page, t, `kategorien/${f}.webp`), base = { category: 'Möbel', size: 'M', pickupStreet: 'Hügelstraße 40', pickupZip: '64283', dropStreet: 'Heidelberger Straße 80', dropZip: '64285', slot: '14:00–16:00', date: day(0) };
  // Nachttisch: gebucht, Tarek holt ihn ab
  const nacht = await api(page, 'POST', '/orders', lena, { ...base, title: 'Nachttisch', photoIds: [await upload(page, lena, 'photos/nachttisch-kombi-1024.webp')] });
  await api(page, 'POST', `/orders/${nacht.id}/offer`, tarek, { price: 25 });
  const [a1] = await api(page, 'GET', `/orders/${nacht.id}/offers`, lena), gebucht = await api(page, 'POST', `/orders/${nacht.id}/offers/${a1.id}/accept`, lena, { withdrawalConsent: true });
  // Sofa: offen mit drei Angeboten
  const sofa = await api(page, 'POST', '/orders', lena, { ...base, title: 'Graues 3-Sitzer-Sofa', size: 'L', weight: 'heavy', helpers: 1, pickupStreet: 'Rheinstraße 45', date: day(2), slot: '16:00–18:00', photoIds: [await pic(lena, 'k-sofa')] });
  for (const [t, p] of [[jonas, 42], [tarek, 39], [mira, 45]] as const) await api(page, 'POST', `/orders/${sofa.id}/offer`, t, { price: p, helpers: 1, carryTo: 'flat' });
  // offene Aufträge für die Kurier-Liste
  const tim = await account(page, 'customer', 'Tim', 'Fischer');
  for (const [title, size, f, from, zip, to, dzip, d, slot] of [
    ['Waschmaschine', 'L', 'k-waschmaschine', 'Kasinostraße 40', '64293', 'Heidelberger Straße 80', '64285', 2, '12:00–14:00'], ['Damenfahrrad', 'M', 'k-fahrrad', 'Rheinstraße 12', '64283', 'Karlstraße 60', '64285', 3, '10:00–12:00'],
    ['Esstisch', 'M', 'k-tisch', 'Pallaswiesenstraße 30', '64293', 'Landgraf-Georg-Straße 4', '64283', 4, '10:00–12:00'], ['Sessel', 'M', 'k-sessel', 'Bessunger Straße 25', '64285', 'Pallaswiesenstraße 8', '64289', 5, '16:00–18:00'],
  ] as const) await api(page, 'POST', '/orders', tim, { ...base, title, size, pickupStreet: from, pickupZip: zip, dropStreet: to, dropZip: dzip, date: day(d), slot, photoIds: [await pic(tim, f)] });
  for (const t of [lena, tarek, jonas, mira, tim]) await api(page, 'POST', '/notifications/read-all', t);

  /* ----- Kurier ----- */
  if (['auftraege', 'preis', 'navi', 'code', 'foto', 'live'].some(will)) {
    await as(page, tarek, '/'); await expect(seen(page, 'Hallo Tarek!').first()).toBeVisible();
    if (will('auftraege') || will('preis')) {
      await seen(page, 'Aufträge').last().click(); await expect(seen(page, /Damenfahrrad/).first()).toBeVisible(); await page.waitForTimeout(6000);
      const r = new Rolle(page, 'auftraege'); await r.halt(.5); await r.scrollen(1.3, 330, await scroller(page)); await r.halt(.3);
      await r.tipp(seen(page, /^Damenfahrrad/).first()); await expect(seen(page, 'Dein Angebot').first()).toBeAttached(); await page.waitForTimeout(500); await r.halt(1.2);
      const feld = page.getByLabel('Dein Preis in Euro').filter({ visible: true }).last(); await feld.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
      const p = new Rolle(page, 'preis'); await p.halt(.3); await p.tipp(feld, async () => { await feld.click(); await tasten(page, true); }); await p.halt(.1); for (const z of '24') await ziffer(p, z); await p.halt(.2);
      await feld.blur(); await tasten(page, false); await p.halt(.2); await p.tipp(btn(page, 'Angebot abgeben')); await page.waitForTimeout(500); await p.halt(1.4);
    }
    if (will('navi')) {
      await karte(page); await stelle(page, .02, 'pickup'); await go(page, `/driver/nav/${nacht.id}`); await expect(seen(page, 'Hügelstraße 40').first()).toBeVisible(); await stelle(page, .02, 'pickup');
      await btn(page, 'Kurier zeigen').click(); for (let i = 0; i <= 20; i++) await stelle(page, .02 + i * .02, 'pickup'); // Kartenbilder vorher laden
      const r = new Rolle(page, 'navi'); await r.lauf(4.4, q => stelle(page, .02 + q * .4, 'pickup'));
      await page.evaluate(() => { (globalThis as any).__fahrt = null; });
    }
    if (will('code') || will('foto')) {
      await api(page, 'POST', `/orders/${nacht.id}/arrive-pickup`, tarek); await go(page, `/driver/pickup/${nacht.id}`); await expect(seen(page, 'Abholcode eingeben').first()).toBeVisible(); await page.waitForTimeout(6000);
      const c = new Rolle(page, 'code'); await c.halt(.3); await c.tipp(page.getByLabel('6-stelliger Code').filter({ visible: true }).last(), async () => { await page.getByLabel('6-stelliger Code').filter({ visible: true }).last().focus(); await tasten(page, true); });
      for (const z of gebucht.pickupCode as string) await ziffer(c, z); await c.halt(.3); await tasten(page, false); await c.halt(1);
      await btn(page, 'Abholung bestätigen').scrollIntoViewIfNeeded();
      const f = new Rolle(page, 'foto'); await f.halt(.3); await fotografieren(f, page.getByRole('button', { name: 'Foto Gegenstand gesamt' }).filter({ visible: true }).last(), sucher('ganz', '700:933:880:120', 4.4, 1.6), 1.3); await f.halt(.5);
      await fotografieren(f, page.getByRole('button', { name: /^Foto Zustand/ }).filter({ visible: true }).last(), sucher('nah', '420:560:1010:250', 4.4, 1.6), .7); await f.halt(.5);
      await f.tipp(btn(page, 'Abholung bestätigen')); await page.waitForTimeout(900); await f.halt(1.6);
    }
    if (will('live')) {
      const st = await api(page, 'GET', `/orders/${nacht.id}`, tarek);
      if (st.status === 'confirmed') await api(page, 'POST', `/orders/${nacht.id}/arrive-pickup`, tarek);
      if (st.status !== 'in_transit') await api(page, 'POST', `/orders/${nacht.id}/confirm-pickup`, tarek, { code: gebucht.pickupCode, photoIds: [await pic(tarek, 'k-handy'), await pic(tarek, 'k-handy')] });
      const sh = await api(page, 'GET', '/driver/location-sharing', tarek); await api(page, 'POST', `/orders/${nacht.id}/location-sharing`, tarek, { share: true, version: sh.consent.version });
      await api(page, 'POST', '/notifications/read-all', lena); await as(page, lena, '/'); await karte(page); await stelle(page, .45, 'drop'); await go(page, `/customer/track/${nacht.id}`); await expect(seen(page, 'Lieferung verfolgen').first()).toBeVisible();
      for (let i = 0; i <= 24; i++) await stelle(page, .45 + i * .022, 'drop');
      const r = new Rolle(page, 'live'); await r.lauf(5.6, q => stelle(page, .45 + q * .5, 'drop')); await page.evaluate(() => { (globalThis as any).__fahrt = null; });
    }
  }
  /* ----- Kundin ----- */
  if (['angebote', 'anfrage', 'anzeige'].some(will)) {
    await as(page, lena, '/'); await expect(seen(page, /Transport anfragen/).first()).toBeVisible(); await page.waitForTimeout(6000);
    if (will('angebote')) {
      await go(page, `/customer/offers/${sofa.id}`); await expect(seen(page, /Tarek/).first()).toBeVisible(); await page.waitForTimeout(500);
      const r = new Rolle(page, 'angebote'), s = await scroller(page); await r.halt(.4); await r.scrollen(1.2, 380, s); await r.halt(.2); await r.scrollen(.7, -300, s);
      await r.tipp(page.getByRole('button', { name: /Angebot wählen/ }).filter({ visible: true }).first()); await expect(seen(page, /Buchung abschließen/).first()).toBeVisible(); await page.waitForTimeout(500);
      const b = new Rolle(page, 'buchen'); await b.halt(.9); await b.tipp(page.getByRole('checkbox').filter({ visible: true }).last()); await b.halt(.25); await b.tipp(btn(page, 'Zahlungspflichtig buchen')); await page.waitForTimeout(900); await b.halt(1.4);
    }
    if (will('anfrage')) {
      await go(page, '/'); await page.waitForTimeout(500); const r = new Rolle(page, 'anfrage'); await r.halt(.2); await r.tipp(seen(page, /^Transport anfragen$/).last()); await expect(seen(page, 'Schritt 1 von 4').first()).toBeVisible(); await page.waitForTimeout(400); await r.halt(.2);
      const tippe = async (feld: string, text: string, sek: number) => { const f = page.getByLabel(feld, { exact: true }).filter({ visible: true }).last(); await f.evaluate(e => e.scrollIntoView({ block: 'center' })); let da = 0; await r.lauf(sek, async p => { const n = Math.round(text.length * p); if (n > da) { da = n; await f.fill(text.slice(0, n)); } }); };
      await tippe('Bezeichnung', 'Samtsessel', .8); await r.halt(.2); await r.tipp(btn(page, /Weiter/), undefined, 2); await expect(seen(page, 'Schritt 2 von 4').first()).toBeVisible(); await page.waitForTimeout(300);
      await tippe('Straße und Hausnummer', 'Rheinstraße 45', .5); await tippe('PLZ', '64283', .2); await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click(); await r.halt(.12); await r.tipp(btn(page, /Weiter/), undefined, 2);
      await expect(seen(page, 'Schritt 3 von 4').first()).toBeVisible(); await page.waitForTimeout(300); await fill(page, 'Straße und Hausnummer', 'Karlstraße 60'); await fill(page, 'PLZ', '64285');
      const slot = page.getByRole('button', { name: /^\d\d:\d\d–\d\d:\d\d$/, disabled: false }).filter({ visible: true }).nth(1); await slot.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await r.halt(.2); await r.tipp(slot); await r.halt(1);
    }
    if (will('anzeige')) {
      await as(page, tim, '/'); await go(page, '/customer/request'); await expect(seen(page, 'Schritt 1 von 4').first()).toBeVisible(); await fill(page, 'Bezeichnung', 'Samtsessel'); const plus = seen(page, /Fotos\s*hinzufügen/).last(); await plus.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(6000);
      const r = new Rolle(page, 'anzeige'); await r.halt(.2); const w = page.waitForEvent('filechooser'); await r.tipp(plus); await (await w).setFiles([IMG + 'kategorien/k-sessel.webp']); await page.waitForTimeout(900); await r.halt(.7);
      const auf = seen(page, 'Online gekauft? Link einfügen').last(); const s = await scroller(page); await r.scrollen(.4, -(await s.evaluate(e => e.scrollTop)), s); await r.tipp(auf); await page.waitForTimeout(300);
      const f = page.getByLabel('Link zur Anzeige (optional)').filter({ visible: true }).last(); await f.fill('https://www.beispiel-anzeigen.de/samtsessel-blau'); await r.halt(1.6);
    }
  }
  expect(true).toBe(true);
});

test('Einfache Ansicht', async ({ page }) => {
  test.skip(!!NUR && !NUR.includes('einfach') && !NUR.includes('sprechen')); test.setTimeout(600_000);
  await page.addInitScript(() => {
    const w = window as any; w.SpeechRecognition = w.webkitSpeechRecognition = class { start() { w.__rec = this; } stop() {} abort() {} };
    w.__sagt = (t: string) => w.__rec.onresult({ results: [[{ transcript: t }]] }); w.__fertig = () => w.__rec.onend();
    w.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
    Object.defineProperty(w, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u: any) { setTimeout(() => u.onend?.(), 700); } } });
  });
  await open(page); await register(page, 'customer', { first: 'Gerda', last: 'Klein', email: email('gerda') }, { easy: true }); await verifyCustomer(page); await page.waitForTimeout(9000);
  const e = new Rolle(page, 'einfach'); await e.halt(.9); await e.scrollen(1.1, 260, await scroller(page)); await e.halt(.3); await e.scrollen(.6, -260, page.locator('[data-rolle]')); await e.halt(.3);
  await page.getByRole('button', { name: 'Sprache' }).filter({ visible: true }).last().click(); await page.getByRole('button', { name: /Gespräch beginnen/ }).filter({ visible: true }).last().click();
  await expect(seen(page, /Ich höre Ihnen zu/).last()).toBeVisible(); await page.waitForTimeout(500);
  const r = new Rolle(page, 'sprechen'), satz = 'Bitte einen Sessel bei meiner Schwester abholen'.split(' '); await r.halt(.5); let da = 0;
  await r.lauf(1.9, async p => { const n = Math.ceil(p * satz.length); if (n > da) { da = n; await page.evaluate(t => (window as any).__sagt(t), satz.slice(0, n).join(' ')); } });
  await r.halt(.3); await page.evaluate(() => (window as any).__fertig()); await page.waitForTimeout(250); await r.halt(1.8);
});

test('Geschäftsseite', async ({ page }) => {
  test.skip(!!NUR && !NUR.includes('laden')); test.setTimeout(600_000);
  await page.clock.install({ time: WERKTAG }); await open(page, { contact: false, autoBusiness: true }); await register(page, 'shop', { first: 'Erika', last: 'Muster', email: email('laden') });
  await btn(page, 'Eigene Webseite (freiwillig)').click(); await btn(page, 'Testseite öffnen').click(); await expect(seen(page, 'Beispielzahlen der Testseite, letzte 30 Tage').first()).toBeVisible();
  await go(page, '/shops'); await expect(seen(page, 'Geschäfte stellen sich vor').first()).toBeVisible(); await page.waitForTimeout(6000);
  await btn(page, 'Webseite von Blumenhaus Müller').click(); const site = page.frameLocator('iframe[title="Webseite von Blumenhaus Müller"]'); await expect(site.locator('h1')).toBeVisible();
  // die Seite läuft ohne Skripte (Schutz), deshalb wird von außen gescrollt und gewartet; einmal durch, damit alle Bilder geladen sind
  const wurzel = site.locator('html'), hoehe = await wurzel.evaluate(h => h.scrollHeight - h.clientHeight);
  for (let y = 0; y <= hoehe + 400; y += 400) { await wurzel.evaluate((h, t) => { (h as HTMLElement).style.scrollBehavior = 'auto'; h.scrollTop = t; }, y); await page.waitForTimeout(100); }
  await wurzel.evaluate(h => { h.scrollTop = 0; }); await page.waitForTimeout(500);
  const r = new Rolle(page, 'laden'); await r.halt(.4); await r.scrollen(4.2, hoehe * .78, wurzel); await r.halt(.4);
});

/* ---------- Werbespot „Bewegt“: Marktplatz und Gruppen ---------- */
test('Spot: Marktplatz und Gruppen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.market', '1'));
  await page.goto('/'); await page.waitForFunction(() => (globalThis as any).BringMoveDemo); await page.evaluate(() => (globalThis as any).BringMoveDemo.ready);
  const lena = await account(page, 'customer', 'Lena', 'Becker'), tim = await account(page, 'customer', 'Tim', 'Fischer'), sophie = await account(page, 'customer', 'Sophie', 'Klein');
  const pic = (t: string, f: string) => upload(page, t, `kategorien/${f}.webp`);
  for (const [t, title, description, category, price, f, size] of [
    [tim, 'Esstisch aus Holz', 'Massiv, mit leichten Spuren.', 'moebel', 90, 'k-tisch', 'M'], [sophie, 'Damenfahrrad, 28 Zoll', 'Fährt gut, Licht geht.', 'fahrrad', 120, 'k-fahrrad', 'M'],
    [tim, 'Waschmaschine', 'Läuft einwandfrei.', 'haushalt', 110, 'k-waschmaschine', 'L'], [sophie, 'Blauer Samtsessel', 'Sehr bequem.', 'moebel', 65, 'k-sessel', 'M'],
    [tim, 'Sofa, 3-Sitzer', 'Aus einem Haushalt ohne Haustiere.', 'moebel', 180, 'k-sofa', 'L'],
  ] as const) await api(page, 'POST', '/market/items', t, { title, description, category, condition: 'good', priceType: 'negotiable', price, zip: '64285', size, pickup: true, bringmove: true, imageIds: [await pic(t, f)] });
  for (const t of [tim, sophie, lena]) await api(page, 'POST', '/groups/darmstadt/join', t, { adult: true });
  for (const [t, kind, title, text, topic, f] of [
    [tim, 'help', 'Wer kennt eine gute Fahrradwerkstatt?', 'Meine Schaltung springt. Habt ihr einen Tipp in Darmstadt?', 'bike', ''],
    [tim, 'gift', 'Esstisch zu verschenken', 'Wir ziehen um und brauchen ihn nicht mehr.', 'furniture', 'k-tisch'],
    [sophie, 'wanted', 'Tausche Sessel gegen Schreibtisch', 'Der Sessel ist gut erhalten. Ich suche einen kleinen Schreibtisch.', 'furniture', 'k-sessel'],
  ] as const) { await api(page, 'POST', '/groups/darmstadt/posts', t, { kind, title, text, topic, place: 'Darmstadt', photoIds: f ? [await pic(t, f)] : [] }); await page.waitForTimeout(40); }
  for (const t of [lena, tim, sophie]) await api(page, 'POST', '/notifications/read-all', t);
  await as(page, lena, '/');
  const will = (n: string) => !NUR || NUR.includes(n);
  if (will('transport')) { // Startseite: „Kleiderschrank“ eintippen, dann geht die Anfrage auf
    await page.waitForTimeout(5000); const r = new Rolle(page, 'transport'), f = page.getByRole('textbox').filter({ visible: true }).first(), wort = 'Kleiderschrank'; await r.halt(.2); await r.tipp(f, undefined, 2); let da = 0;
    await r.lauf(.7, async p => { const n = Math.round(wort.length * p); if (n > da) { da = n; await f.fill(wort.slice(0, n)); } }); await r.halt(.1);
    await f.press('Enter'); await btn(page, /^Transport für/).click(); await expect(seen(page, 'Schritt 1 von 4').first()).toBeVisible(); await page.waitForTimeout(900); await r.halt(1.4);
  }
  if (will('markt')) {
    await page.getByRole('tab', { name: 'Markt' }).filter({ visible: true }).last().click(); await expect(seen(page, 'Sofa, 3-Sitzer').first()).toBeVisible(); await page.waitForTimeout(6000);
    const r = new Rolle(page, 'markt'); await r.halt(.3); await r.scrollen(1.5, 420, await scroller(page)); await r.halt(.2);
    await r.tipp(page.getByText('Blauer Samtsessel').filter({ visible: true }).last()); await page.waitForTimeout(1500); await r.halt(1);
  }
  if (will('gruppe')) {
    await as(page, lena, '/groups/darmstadt'); await expect(seen(page, 'Esstisch zu verschenken').first()).toBeVisible(); await page.waitForTimeout(6000);
    const r = new Rolle(page, 'gruppe'), s = await scroller(page), h = await s.evaluate(e => e.scrollHeight - e.clientHeight); await r.halt(.4); await r.scrollen(3.2, h, s); await r.halt(.6);
  }
});
