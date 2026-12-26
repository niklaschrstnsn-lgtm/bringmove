#!/usr/bin/env node
/* BringMove Website – Build ohne Abhängigkeiten
 *
 *   node build.mjs            → baut nach dist/
 *   node build.mjs --release  → bricht ab, wenn noch Pflichtangaben fehlen (Domain, Rechtstexte, Platzhalter)
 *
 * Fachliche Regeln (Servicegebiet, Kategorien, Warenwert, verbotene Gegenstände, Fahrzeugtypen)
 * werden direkt aus dem Backend gelesen, damit Website und App nie auseinanderlaufen.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, relative, extname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import config from './site.config.mjs';
import { icon } from './src/icons.mjs';
import { artwork } from './src/artwork.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src'), OUT = join(ROOT, 'dist');
const RELEASE = process.argv.includes('--release');
/* LAUNCH_MODE=waitlist: Vorstart nur mit Warteliste – ohne AGB-Seite, offene Hinweise werden ausgeblendet statt markiert */
const WAITLIST = process.env.LAUNCH_MODE === 'waitlist';
/* LAUNCH_MODE=open: App für alle offen, aber noch ohne AGB und nur mit Testzahlung (Entscheidung Eigentümer 22.12.2026).
 * {{#testpay}}…{{/testpay}} erscheint nur in diesem Modus – Kunden und Kuriere dürfen nicht über die Bezahlung getäuscht werden. */
const OPEN = process.env.LAUNCH_MODE === 'open';
const NO_TERMS = WAITLIST || OPEN;
/* Kunden zahlen direkt an den Kurier, ohne Gebühren (backend/src/directpay.ts, docs/DIREKT_BEZAHLEN.md). PAYMENT_MODE=platform zeigt wieder die Texte mit Servicegebühr und Provision.
 * Im Text: {{#direct}}direkt bezahlen{{else}}Zahlung über BringMove{{/direct}} */
const DIRECT = process.env.PAYMENT_MODE !== 'platform';
const todos = [];

/* ---------------- Fachliche Regeln aus dem Backend ---------------- */
export function readDomain() {
  const dom = readFileSync(join(ROOT, '../backend/src/domain.ts'), 'utf8');
  const wl = readFileSync(join(ROOT, '../backend/src/waitlist.ts'), 'utf8');
  const districts = [...dom.matchAll(/'(\d{5})': \{ name: '([^']+)', lat: ([\d.]+), lng: ([\d.]+) \}/g)].map(m => ({ zip: m[1], name: m[2], lat: +m[3], lng: +m[4] }));
  const categories = JSON.parse(dom.match(/CATEGORIES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const maxValue = Number(dom.match(/MAX_VALUE_CENTS = ([\d_]+)/)[1].replace(/_/g, '')) / 100;
  const vehicles = JSON.parse(wl.match(/VEHICLE_TYPES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const slots = JSON.parse(dom.match(/SLOTS = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const cfg = readFileSync(join(ROOT, '../backend/src/config.ts'), 'utf8');
  const feePercent = DIRECT ? 0 : Number(cfg.match(/PLATFORM_FEE_PERCENT \?\? (\d+)/)[1]);
  const minPayout = Number(cfg.match(/MIN_PAYOUT_EUR \?\? (\d+)/)[1]);
  const serviceFee = DIRECT ? 0 : Number(cfg.match(/SERVICE_FEE_CENTS \?\? (\d+)/)?.[1] ?? 0) / 100;
  // Einsatzgebiet der Fahrer (Umkreis-Stufen in km) – optional, falls area.ts (noch) fehlt
  let radius = [];
  try { radius = JSON.parse(readFileSync(join(ROOT, '../backend/src/area.ts'), 'utf8').match(/RADIUS_OPTIONS = (\[[^\]]+\])/)[1]); } catch { /* ohne Einsatzgebiet */ }
  // Unverbindlicher Preis-Richtwert – dieselben Werte wie priceHintFor() in orders.ts (Seite /transport-kosten/)
  const ord = readFileSync(join(ROOT, '../backend/src/orders.ts'), 'utf8');
  const num = re => { const m = ord.match(re); if (!m) throw new Error(`Richtwert nicht gefunden: ${re}`); return Number(m[1]); };
  const hint = {
    size: Object.fromEntries([...dom.match(/PRICE_HINT[^=]*= \{([^}]+)\}/)[1].matchAll(/(\w+): \[(\d+), (\d+)\]/g)].map(m => [m[1], [+m[2], +m[3]]])),
    freeKm: num(/FREE_KM = (\d+)/), perKm: num(/EURO_PER_KM = (\d+)/), maxKm: num(/MAX_KM_EXTRA = (\d+)/),
    helper: num(/helpers \* (\d+)/), floor: num(/stairs \* (\d+)/), assembly: num(/ASSEMBLY_HINT_EUR = (\d+)/),
  };
  if (districts.length < 3 || !categories.length || !vehicles.length) throw new Error('Regeln aus backend/src/domain.ts konnten nicht gelesen werden.');
  return { districts, categories, maxValue, vehicles, slots, feePercent, minPayout, radius, serviceFee, hint };
}
const D = readDomain();

/* ---------------- Hilfen ---------------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = p => readFileSync(p, 'utf8');
function walk(dir) { return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
const hash = buf => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const attrs = s => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const absUrl = p => config.siteUrl ? config.siteUrl + p : p;

/* ---------------- Assets kopieren (mit Hash für Langzeit-Caching) ---------------- */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const assetMap = {};
for (const file of walk(join(SRC, 'assets'))) {
  const rel = relative(SRC, file).split('\\').join('/');
  const buf = readFileSync(file);
  const ext = extname(file);
  const hashed = ['.css', '.js'].includes(ext) ? rel.replace(ext, `.${hash(buf)}${ext}`) : rel;
  mkdirSync(dirname(join(OUT, hashed)), { recursive: true });
  writeFileSync(join(OUT, hashed), buf);
  // Bilder behalten ihren Namen, bekommen aber eine Kennung an die Adresse – sonst zeigen Browser nach einem Austausch ein Jahr lang das alte Bild
  assetMap['/' + rel] = '/' + hashed + (/^assets\/(img|video)\//.test(rel) ? `?v=${hash(buf)}` : '');
}
const staticIcon = f => `/${f}?v=${hash(readFileSync(join(SRC, 'static', f)))}`;
for (const f of readdirSync(join(SRC, 'static'))) {
  if (/\.png$/.test(f)) assetMap['/' + f] = staticIcon(f);
  if (f === 'site.webmanifest') writeFileSync(join(OUT, f), read(join(SRC, 'static', f)).replace(/"\/([\w-]+\.png)"/g, (m, p) => `"${staticIcon(p)}"`));
  else copyFileSync(join(SRC, 'static', f), join(OUT, f));
}

/* ---------------- Fotos: vorhandene echte Fotos nutzen, sonst gestaltete Grafik ---------------- */
const PHOTO_DIR = join(SRC, 'assets/img/photos');
function photo(a) {
  const name = a.name, alt = a.alt || '';
  const found = ['webp', 'jpg', 'jpeg', 'avif'].map(e => `${name}.${e}`).filter(f => existsSync(join(PHOTO_DIR, f)));
  if (found.length) {
    const jpg = found.find(f => /jpe?g$/.test(f)) || found[0];
    const sources = found.filter(f => f !== jpg).map(f => `<source srcset="/assets/img/photos/${f}" type="image/${extname(f).slice(1)}">`).join('');
    const loading = a.priority ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
    return `<picture class="photo ${a.class || ''}">${sources}<img src="/assets/img/photos/${jpg}" alt="${esc(alt)}" width="${a.width || 1200}" height="${a.height || 900}" ${loading}></picture>`;
  }
  todos.push(`Foto fehlt: src/assets/img/photos/${name}.jpg (${a.brief || alt})`);
  return `<div class="photo photo--art ${a.class || ''}" role="img" aria-label="${esc(alt)}">${artwork(a.fallback || 'route', a)}</div>`;
}

/* ---------------- Store-Buttons ---------------- */
/* Nur echte Links: ohne Store-App keine Plakette (Wunsch Eigentümer 22.12.2026: nichts zeigen, was es noch nicht gibt). */
function storeBadges(variant = '') {
  const b = (url, ic, small, big, platform) => url
    ? `<a class="store ${variant}" href="${esc(url)}" rel="noopener" data-track="app_store_click" data-platform="${platform}">${icon(ic, { size: 24 })}<span><small>${small}</small>${big}</span></a>`
    : '';
  if (!config.apps.ios && !config.apps.android) return '';
  return `<div class="stores">${b(config.apps.ios, 'apple', 'Laden im', 'App Store', 'ios')}${b(config.apps.android, 'play', 'Jetzt bei', 'Google Play', 'android')}</div>`;
}
const appsLive = !!(config.apps.ios || config.apps.android);
if (!appsLive) todos.push('App-Store-Links fehlen (site.config.mjs → apps). Bis dahin läuft die Warteliste.');

/* ---------------- Servicegebiet als Karte (echte Koordinaten aus dem Backend) ---------------- */
function areaMap() {
  // Stilisierte Karte im Look einer Karten-App: Wald, Straßen, Autobahnen (A5, A67, B26), Umkreis um Darmstadt.
  // Orte und Postleitzahlen kommen aus backend/src/domain.ts – es erscheinen nur echte Orte des Startgebiets.
  const lat0 = 49.78, lat1 = 49.96, lng0 = 8.47, lng1 = 8.79, W = 640, H = 560;
  const x = lng => ((lng - lng0) / (lng1 - lng0)) * W, y = lat => ((lat1 - lat) / (lat1 - lat0)) * H;
  const P = (lng, lat) => `${x(lng).toFixed(1)} ${y(lat).toFixed(1)}`;
  const pts = D.districts.map(d => ({ ...d, x: x(d.lng), y: y(d.lat) }));
  const center = pts.find(p => p.zip === '64283') || pts[0];
  const label = p => p.name.replace('Darmstadt-', '');
  const far = pts.reduce((m, p) => Math.max(m, Math.hypot(p.x - center.x, p.y - center.y)), 0) + 26;
  const side = p => (p.x < center.x - 6 ? 'end' : 'start');
  const forest = [
    [8.66, 49.905, 60, 40], [8.70, 49.86, 70, 52], [8.68, 49.82, 64, 44], [8.53, 49.86, 48, 34],
    [8.57, 49.82, 40, 30], [8.74, 49.92, 46, 34], [8.50, 49.91, 40, 28], [8.61, 49.79, 54, 26],
  ];
  const roads = [
    `M${P(8.47, 49.874)} C ${P(8.56, 49.872)}, ${P(8.62, 49.874)}, ${P(8.65, 49.872)} S ${P(8.72, 49.885)}, ${P(8.76, 49.893)}`,
    `M${P(8.652, 49.94)} C ${P(8.651, 49.91)}, ${P(8.652, 49.89)}, ${P(8.651, 49.872)} S ${P(8.64, 49.83)}, ${P(8.635, 49.785)}`,
    `M${P(8.56, 49.92)} C ${P(8.60, 49.90)}, ${P(8.63, 49.885)}, ${P(8.651, 49.872)}`,
    `M${P(8.651, 49.872)} C ${P(8.68, 49.88)}, ${P(8.69, 49.90)}, ${P(8.70, 49.94)}`,
    `M${P(8.548, 49.785)} C ${P(8.58, 49.81)}, ${P(8.61, 49.84)}, ${P(8.651, 49.872)}`,
    `M${P(8.651, 49.872)} C ${P(8.69, 49.86)}, ${P(8.72, 49.84)}, ${P(8.76, 49.83)}`,
    `M${P(8.47, 49.83)} C ${P(8.53, 49.835)}, ${P(8.58, 49.85)}, ${P(8.62, 49.862)}`,
  ];
  const minor = Array.from({ length: 14 }, (_, i) => {
    const t = i / 13, la = 49.80 + t * 0.13, lo = 8.49 + ((i * 37) % 23) / 100;
    return `M${P(lo, la)} l ${(i % 2 ? 60 : -50)} ${(i % 3 - 1) * 24}`;
  });
  const a5 = `M${P(8.585, 49.94)} C ${P(8.60, 49.90)}, ${P(8.612, 49.87)}, ${P(8.615, 49.85)} S ${P(8.628, 49.81)}, ${P(8.632, 49.785)}`;
  const a67 = `M${P(8.585, 49.885)} C ${P(8.57, 49.86)}, ${P(8.55, 49.83)}, ${P(8.52, 49.785)}`;
  const b26 = `M${P(8.68, 49.878)} C ${P(8.71, 49.884)}, ${P(8.74, 49.89)}, ${P(8.76, 49.895)}`;
  const shield = (lng, lat, t) => `<g class="map-shield" transform="translate(${P(lng, lat)})"><rect x="-13" y="-10" width="26" height="20" rx="5"/><text y="5">${t}</text></g>`;
  return `<svg class="areamap" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="map-t map-d">
  <title id="map-t">Startgebiet von BringMove</title>
  <desc id="map-d">Stilisierte Karte von Darmstadt und Umgebung mit den Orten des Startgebiets: ${pts.map(p => p.name).join(', ')}.</desc>
  <defs>
    <radialGradient id="mapglow"><stop offset="0" stop-color="#2f6bff" stop-opacity=".34"/><stop offset=".55" stop-color="#2f6bff" stop-opacity=".14"/><stop offset="1" stop-color="#2f6bff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect class="map-land" width="${W}" height="${H}"/>
  ${forest.map(([lo, la, rx, ry], i) => `<ellipse class="map-forest" cx="${x(lo).toFixed(1)}" cy="${y(la).toFixed(1)}" rx="${rx}" ry="${ry}" transform="rotate(${(i * 23) % 50 - 25} ${x(lo).toFixed(1)} ${y(la).toFixed(1)})"/>`).join('')}
  ${minor.map(d => `<path class="map-street" d="${d}"/>`).join('')}
  ${roads.map(d => `<path class="map-road" d="${d}"/>`).join('')}
  <path class="map-hwy" d="${a5}"/><path class="map-hwy" d="${a67}"/><path class="map-hwy map-hwy--b" d="${b26}"/>
  ${shield(8.598, 49.915, '5')}${shield(8.565, 49.845, '67')}${shield(8.735, 49.889, '26')}
  <circle class="map-glow" cx="${center.x.toFixed(1)}" cy="${center.y.toFixed(1)}" r="${(far * 1.25).toFixed(0)}" fill="url(#mapglow)"/>
  <circle class="map-ring" cx="${center.x.toFixed(1)}" cy="${center.y.toFixed(1)}" r="${far.toFixed(0)}"/>
  ${pts.filter(p => p !== center).map(p => `<g class="map-pt" data-zip="${p.zip}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6"/><text x="${(p.x + (side(p) === 'end' ? -12 : 12)).toFixed(1)}" y="${(p.y + 5).toFixed(1)}" text-anchor="${side(p)}">${esc(label(p))}</text></g>`).join('')}
  <g class="map-pt map-pt--center" data-zip="${center.zip}"><path class="map-pin" d="M${center.x.toFixed(1)} ${(center.y + 2).toFixed(1)} c -4 -9 -16 -17 -16 -29 a 16 16 0 1 1 32 0 c 0 12 -12 20 -16 29 z"/><circle class="map-pin-dot" cx="${center.x.toFixed(1)}" cy="${(center.y - 27).toFixed(1)}" r="6"/><text class="map-city" x="${(center.x - 24).toFixed(1)}" y="${(center.y - 10).toFixed(1)}" text-anchor="end">Darmstadt</text></g>
</svg>`;
}
// „Darmstadt-Mitte“ → auf dem Handy nur „Mitte“ (Präfix per CSS ausgeblendet), damit PLZ und Name je in eine Zeile passen
const districtList = D.districts.map(d => { const m = /^Darmstadt-(.+)$/.exec(d.name); return `<li><span class="zip">${d.zip}</span><span class="dn">${m ? `<span class="dn-city">Darmstadt-</span>${esc(m[1])}` : esc(d.name)}</span></li>`; }).join('');

/* ---------------- Preis-Richtwerte (Ratgeberseiten) ---------------- */
const euro = n => `${n.toFixed(2).replace('.', ',')}&nbsp;€`;
const hintRange = (size, extra = 0) => { const [lo, hi] = D.hint.size[size]; return `${euro(lo + extra + D.serviceFee)} bis ${euro(hi + extra + D.serviceFee)}`; };
// Kurzform für die Startseite: ganze Euro ohne Nachkommastellen
const priceRange = size => D.hint.size[size].map(v => { const n = v + D.serviceFee; return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ','); }).join(' bis ') + '&nbsp;€';
const table = (head, rows) => `<div class="guide-table"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const H = D.hint;
const hintTable = table(['Größe', 'Richtwert gesamt'], [['Sehr klein, passt in einen Rucksack', hintRange('XS')], ['Klein, z. B. Karton', hintRange('S')], ['Mittel, z. B. Stuhl', hintRange('M')], ['Groß, z. B. Sofa oder Waschmaschine', hintRange('L')]]);
const extraTable = table(['Zuschlag', 'Betrag'], [['Je Helfer (höchstens zwei)', `+ ${H.helper}&nbsp;€`], ['Je Stockwerk ohne Aufzug', `+ ${H.floor}&nbsp;€`], [`Je Kilometer über ${H.freeKm}&nbsp;km`, `+ ${H.perKm}&nbsp;€, höchstens ${H.maxKm}&nbsp;€`], ['Abbau oder Aufbau, je Seite', `+ ${H.assembly}&nbsp;€`]]);
const exampleTable = table(['Transport', 'Richtwert gesamt'], [
  ['Karton, kurze Strecke', hintRange('S')],
  ['Waschmaschine aus dem 3. Stock ohne Aufzug ins Erdgeschoss, ein Helfer', hintRange('L', H.helper + 3 * H.floor)],
  [`Sofa vom Erdgeschoss in den 2. Stock ohne Aufzug, zwei Helfer, ${H.freeKm + 4}&nbsp;km`, hintRange('L', 2 * H.helper + 2 * H.floor + 4 * H.perKm)]]);
const listOf = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a.at(-1)}` : a.join('');

/* ---------------- Gemeinsame Variablen ---------------- */
const year = new Date().getFullYear();
const social = Object.entries(config.social).filter(([, u]) => u);
const vars = {
  year,
  maxValue: `${D.maxValue} €`,
  feePercent: `${D.feePercent}&nbsp;%`,
  minPayout: `${D.minPayout} €`,
  feeExample: `${(30 * D.feePercent / 100).toFixed(2).replace('.', ',')}&nbsp;€`,
  payoutExample: `${(30 - 30 * D.feePercent / 100).toFixed(2).replace('.', ',')}&nbsp;€`,
  serviceExample: `${(30 + D.serviceFee).toFixed(2).replace('.', ',')}&nbsp;€`,
  serviceFee: `${D.serviceFee.toFixed(2).replace('.', ',')}&nbsp;€`,
  categoryList: D.categories.join(', '),
  prohibitedList: 'Gefahrstoffe (z. B. Benzin, Gasflaschen), Tiere, Lebensmittel, Waffen und Munition, Feuerwerk sowie Medikamente',
  districtNames: D.districts.map(d => d.name.replace('Darmstadt-', '')).join(', '),
  darmstadtNames: listOf(D.districts.filter(d => d.name.startsWith('Darmstadt-')).map(d => d.name.replace('Darmstadt-', ''))),
  umlandNames: listOf(D.districts.filter(d => !d.name.startsWith('Darmstadt')).map(d => d.name)),
  priceXS: priceRange('XS'), priceM: priceRange('M'), priceL: priceRange('L'),
  hintS: hintRange('S'), hintL: hintRange('L'), hintTable, extraTable, exampleTable, freeKm: H.freeKm,
  districtCount: D.districts.length,
  maxValueNum: D.maxValue,
  feeNum: D.feePercent,
  slotCount: D.slots.length,
  radiusRange: D.radius.length ? `${D.radius[0]} bis ${D.radius.at(-1)} km` : 'einige Kilometer',
  radiusMax: D.radius.length ? D.radius.at(-1) : 25,
  districtList,
  areaMap: areaMap(),
  vehicleOptions: D.vehicles.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''),
  slotRange: `${D.slots[0].slice(0, 5)} bis ${D.slots.at(-1).slice(-5)} Uhr`,
  storeBadges: storeBadges(),
  storeBadgesLight: storeBadges('store--light'),
  appState: appsLive ? 'live' : 'soon',
  webApp: config.webApp || '/#app',
  webAppRegisterDriver: config.webApp ? `${config.webApp}register?role=driver` : '#anmelden',
  webAppRegisterCompany: config.webApp ? `${config.webApp}register?role=company` : '/fahrer/?rolle=company#anmelden',
  contactEmail: config.contact.email
    ? `<a href="mailto:${esc(config.contact.email)}">${esc(config.contact.email)}</a>`
    : '<bm-todo>E-Mail-Adresse für Anfragen eintragen (site.config.mjs → contact.email)</bm-todo>',
  socialLinks: social.length ? `<ul class="social" aria-label="BringMove in sozialen Netzwerken">${social.map(([k, u]) => `<li><a href="${esc(u)}" rel="noopener me" aria-label="${k[0].toUpperCase() + k.slice(1)}">${icon(k, { size: 20 })}</a></li>`).join('')}</ul>` : '',
  consentLink: Object.values(config.tracking).some(Boolean) ? '<li><button type="button" class="linklike" data-consent-open>Cookie-Einstellungen</button></li>' : '',
};
if (!social.length) todos.push('Social-Media-Profile fehlen (site.config.mjs → social). Footer blendet die Icons aus.');
if (!config.contact.email) todos.push('Kontakt-E-Mail fehlt (site.config.mjs → contact.email).');
if (!config.siteUrl) todos.push('SITE_URL fehlt: Canonical-URLs, Sitemap und Social-Vorschau brauchen die endgültige Domain.');

/* ---------------- Seiten rendern ---------------- */
const partial = n => read(join(SRC, 'partials', n + '.html'));
const runtimeConfig = JSON.stringify({ apiBase: config.apiBase, shopApp: config.shopApp, tracking: config.tracking, appsLive, waitlist: WAITLIST, webApp: WAITLIST ? '' : config.webApp, districts: D.districts.map(d => [d.zip, d.name]) });
const pages = [];

function render(html, page) {
  for (let i = 0; i < 4; i++) html = html.replace(/\{\{> ([\w-]+)\}\}/g, (_, n) => partial(n));
  // Vorstart-Texte: {{#waitlist}}Text im Vorstart{{else}}Text ab App-Start{{/waitlist}}
  html = html.replace(/\{\{#waitlist\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{\/waitlist\}\}/g, (_, w, l) => WAITLIST ? w : l);
  html = html.replace(/\{\{#direct\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{\/direct\}\}/g, (_, d, p) => DIRECT ? d : p);
  // Vorstellungsvideo: nennt Warteliste und direkte Bezahlung, deshalb nur in genau diesem Stand (marketing/vorstellung/)
  html = html.replace(/\{\{#film\}\}([\s\S]*?)\{\{\/film\}\}/g, (_, t) => WAITLIST && DIRECT ? t : '');
  html = html.replace(/\{\{#testpay\}\}([\s\S]*?)\{\{\/testpay\}\}/g, (_, t) => OPEN && !DIRECT ? t : '');
  html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in page ? page[k] : k in vars ? vars[k] : (() => { throw new Error(`Unbekannte Variable ${m} in ${page.path}`); })()));
  html = html.replace(/<bm-photo ([^>]*)><\/bm-photo>/g, (_, a) => photo(attrs(a)));
  html = html.replace(/<bm-icon ([^>]*)><\/bm-icon>/g, (_, a) => { const o = attrs(a); return icon(o.name, { size: +(o.size || 24), cls: o.class || '', label: o.label || '' }); });
  html = html.replace(/<bm-todo>([\s\S]*?)<\/bm-todo>/g, (_, t) => { todos.push(`${page.path}: ${t.replace(/<[^>]+>/g, '')}`); return NO_TERMS ? '' : `<span class="todo" title="Offener Inhalt – vor Veröffentlichung ergänzen">${t}</span>`; });
  if (NO_TERMS) html = html.replace(/\s*<li><a href="\/agb\/">AGB<\/a><\/li>/g, '');
  html = html.replace(/(href|src)="(\/(?:assets\/[^"]+|[\w-]+\.png))"/g, (m, k, p) => assetMap[p] ? `${k}="${assetMap[p]}"` : m);
  html = html.replace(/srcset="([^"]+)"/g, (m, v) => `srcset="${v.replace(/\/assets\/img\/[\w./-]+/g, p => assetMap[p] ?? p)}"`);
  return html;
}

function faqSchema(html) {
  const items = [...html.matchAll(/<details class="faq-item"[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>\s*<div class="faq-a">([\s\S]*?)<\/div>\s*<\/details>/g)]
    .map(m => ({ q: m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), a: m[2].replace(/<span class="todo"[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/[ \t\n\r]+/g, ' ').trim() }));
  if (!items.length) return null;
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(i => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) };
}

/* Ratgeber: Übersicht und „Mehr zum Thema“ entstehen aus den Angaben „guide“ und „related“ der Seiten – so fehlt nirgends ein Link */
const pageFiles = walk(join(SRC, 'pages')).filter(f => f.endsWith('.html'));
const guides = new Map(pageFiles.flatMap(f => { const g = JSON.parse(read(f).match(/^<!--(\{[\s\S]*?\})-->/)?.[1] ?? '{}').guide; return g ? [['/' + relative(join(SRC, 'pages'), dirname(f)).split('\\').join('/') + '/', g]] : []; }).sort((a, b) => a[1].order - b[1].order));
const guideLink = p => { const g = guides.get(p); if (!g) throw new Error(`Unbekannter Ratgeber ${p}`); return `<a href="${p}">${esc(g.label)}</a>`; };
const guideGroups = [...new Set([...guides.values()].map(g => g.group))];
vars.guideList = guideGroups.map(n => `<section class="guide-group"><h2>${esc(n)}</h2><ul>${[...guides].filter(([, g]) => g.group === n).map(([p, g]) => `<li>${guideLink(p)}<span>${esc(g.teaser)}</span></li>`).join('')}</ul></section>`).join('\n    ');

for (const file of pageFiles) {
  const raw = read(file);
  const m = raw.match(/^<!--(\{[\s\S]*?\})-->\n?/);
  if (!m) throw new Error(`Front-Matter fehlt in ${file}`);
  const meta = JSON.parse(m[1]);
  const rel = relative(join(SRC, 'pages'), file).split('\\').join('/');
  const path = rel === 'index.html' ? '/' : rel === '404.html' ? '/404.html' : '/' + rel.replace(/index\.html$/, '');
  if (NO_TERMS && path === '/agb/') continue;
  const legalKey = meta.legal;
  const noindex = meta.noindex || (legalKey && !config.legalReady[legalKey]) || path === '/404.html';
  if (legalKey && !config.legalReady[legalKey]) todos.push(`${path}: Rechtstext ist ein Entwurf (legalReady.${legalKey} = false)`);
  const page = { ...meta, path, canonical: absUrl(path), noindex, guideMore: (meta.related ?? []).map(p => `<li>${guideLink(p)}</li>`).join('\n        ') };
  let body = render(raw.slice(m[0].length), page);

  const schemas = [];
  if (meta.schema?.includes('org')) schemas.push({ '@context': 'https://schema.org', '@type': 'Organization', name: 'BringMove', ...(config.siteUrl ? { url: config.siteUrl + '/', logo: config.siteUrl + '/icon-512.png' } : {}), areaServed: WAITLIST ? { '@type': 'Country', name: 'Deutschland' } : { '@type': 'City', name: 'Darmstadt' }, ...(social.length ? { sameAs: social.map(([, u]) => u) } : {}), description: meta.description });
  if (meta.schema?.includes('website') && config.siteUrl) schemas.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'BringMove', url: config.siteUrl + '/', inLanguage: 'de-DE' });
  if (meta.schema?.includes('service') && config.siteUrl) schemas.push({ '@context': 'https://schema.org', '@type': 'Service', name: meta.serviceName, description: meta.description, url: absUrl(path), provider: { '@type': 'Organization', name: 'BringMove', url: config.siteUrl + '/' }, areaServed: ['Darmstadt', ...D.districts.filter(d => !d.name.startsWith('Darmstadt')).map(d => d.name)].map(name => ({ '@type': 'City', name })) });
  if (meta.schema?.includes('article') && config.siteUrl) {
    const pic = body.match(/<img class="guide-photo" src="([^"]+)"/)?.[1], org = { '@type': 'Organization', name: 'BringMove', url: config.siteUrl + '/', logo: { '@type': 'ImageObject', url: config.siteUrl + '/icon-512.png' } };
    schemas.push({ '@context': 'https://schema.org', '@type': 'Article', headline: meta.ogTitle, description: meta.description, inLanguage: 'de-DE', mainEntityOfPage: absUrl(path), ...(pic ? { image: absUrl(pic) } : {}), datePublished: meta.published, dateModified: meta.updated, author: org, publisher: org });
  }
  if (meta.schema?.includes('collection') && config.siteUrl) schemas.push({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: meta.ogTitle, description: meta.description, url: absUrl(path), inLanguage: 'de-DE', mainEntity: { '@type': 'ItemList', itemListElement: [...guides].map(([p, g], i) => ({ '@type': 'ListItem', position: i + 1, name: g.label, url: absUrl(p) })) } });
  const faq = faqSchema(body); if (faq) schemas.push(faq);
  if (meta.breadcrumb && config.siteUrl) schemas.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['BringMove', '/'], ...(meta.guide ? [['Ratgeber', '/ratgeber/']] : []), [meta.breadcrumb, path]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absUrl(p) })) });

  const og = absUrl(assetMap['/assets/img/' + (meta.ogImage || 'og-home.png')] || '/assets/img/og-home.png');
  const head = render(partial('head'), {
    ...page,
    robots: noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">',
    canonicalTag: config.siteUrl && !noindex ? `<link rel="canonical" href="${page.canonical}">` : '',
    verification: path === '/' && config.googleVerification ? `<meta name="google-site-verification" content="${esc(config.googleVerification)}">` : '',
    ogUrl: config.siteUrl ? `<meta property="og:url" content="${page.canonical}">` : '',
    ogImage: og,
    ogImageAlt: esc(meta.ogImageAlt || 'BringMove – private Abholung und Lieferung'),
    title: esc(meta.title), description: esc(meta.description),
    schemaTags: schemas.map(s => `<script type="application/ld+json">${JSON.stringify(s).replace(/</g, '\\u003c')}</script>`).join('\n'),
    runtimeConfig: runtimeConfig.replace(/</g, '\\u003c'),
  });
  const out = `<!doctype html>\n<html lang="de" data-app="${vars.appState}" data-webapp="${config.webApp ? 'on' : 'off'}">\n<head>\n${head}\n</head>\n${body.trim()}\n</html>\n`;
  const dest = join(OUT, rel);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, out);
  pages.push({ path, noindex, priority: meta.priority ?? 0.5, updated: meta.updated });
}

/* ---------------- Sitemap, robots.txt ---------------- */
// lastmod nur mit echtem Änderungsdatum („updated“ in der Seite) – ein Datum, das sich bei jedem Bau ändert, ignoriert Google
const indexable = pages.filter(p => !p.noindex).sort((a, b) => b.priority - a.priority);
if (config.siteUrl) {
  writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(p => `  <url><loc>${config.siteUrl}${p.path}</loc>${p.updated ? `<lastmod>${p.updated}</lastmod>` : ''}<priority>${p.priority}</priority></url>`).join('\n')}\n</urlset>\n`);
}
writeFileSync(join(OUT, 'robots.txt'), `# BringMove\nUser-agent: *\nAllow: /\nDisallow: /api/\n${config.siteUrl ? `\nSitemap: ${config.siteUrl}/sitemap.xml\n${process.env.LOCAL === 'on' ? `Sitemap: ${config.siteUrl}/sitemap-geschaefte.xml\n` : ''}` : ''}`);

/* ---------------- Bericht ---------------- */
const uniq = [...new Set(todos)];
console.log(`✓ ${pages.length} Seiten gebaut → ${relative(process.cwd(), OUT) || 'dist'}  (indexierbar: ${indexable.map(p => p.path).join(', ') || '–'})`);
if (uniq.length) {
  console.log(`\nOffene Punkte vor Veröffentlichung (${uniq.length}):`);
  for (const t of uniq) console.log('  • ' + t);
}
writeFileSync(join(ROOT, '.open-items.json'), JSON.stringify(uniq, null, 2));
const blocking = NO_TERMS ? uniq.filter(t => t.startsWith('/impressum/') || t.startsWith('/datenschutz/') || t.startsWith('SITE_URL') || t.startsWith('Kontakt-E-Mail')) : uniq;
if (RELEASE && NO_TERMS) console.log(`\n${OPEN ? 'Offen ohne AGB' : 'Wartelisten-Start'}: geprüft werden nur Impressum und Datenschutz (${blocking.length} offen).`);
if (RELEASE && blocking.length) { console.error('\n✗ Release-Build abgebrochen: Bitte die offenen Punkte erledigen.' + (NO_TERMS ? '\n  ' + blocking.join('\n  ') : '')); process.exit(1); }
