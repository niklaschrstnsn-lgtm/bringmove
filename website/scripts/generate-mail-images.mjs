/* Erzeugt Kopf- und Fußbild der E-Mails (Logo, Wellen, Darmstädter Silhouette) – mit Playwright.
 *   npm run images:mail
 * Ergebnis wird eingecheckt. Die Dateien werden ein Jahr lang gespeichert (cache): Nach einer sichtbaren
 * Änderung die Nummer im Namen erhöhen – hier und in backend/src/email.ts (MAIL_IMAGES). */
import { chromium } from './pw.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/assets/img/mail');
const b64 = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`;
const logo = b64(join(ROOT, '../app/assets/images/brand/logo-full.png'), 'image/png');
const font = b64(join(ROOT, 'src/assets/fonts/instrument.woff2'), 'font/woff2');
const page = (h, body) => `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:I;src:url(${font});font-weight:400 700}
*{margin:0;box-sizing:border-box}body{width:600px;height:${h}px;background:#fff;position:relative;overflow:hidden;font-family:I}svg{position:absolute;inset:0}</style>${body}`;

/* Kopf: Welle oben links, Logo, Slogan. Deckend weiß, damit das dunkle Logo auch im Nachtmodus lesbar bleibt. */
const head = page(150, `<svg width="600" height="150" viewBox="0 0 600 150">
<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A9C6FB"/><stop offset="1" stop-color="#E6EFFE"/></linearGradient></defs>
<path d="M0 0H232C168 20 92 28 48 48 22 60 8 72 0 86Z" fill="#E6EFFE"/><path d="M0 0H196C140 18 80 22 38 40 18 49 7 58 0 68Z" fill="url(#a)"/></svg>
<img src="${logo}" style="position:absolute;left:32px;top:70px;width:270px">
<div style="position:absolute;left:334px;top:72px;height:54px;width:1.5px;background:#C9D6EE"></div>
<div style="position:absolute;left:356px;top:69px;font-size:21px;line-height:29px;font-weight:500;color:#3B4A73;white-space:nowrap">Menschen verbinden.<br>Dinge bewegen.</div>`);

/* Fuß: Darmstadt (Hochzeitsturm, Russische Kapelle, Langer Ludwig, Schloss, Stadtkirche) vor den Wellen */
const house = (x, w, h, roof = 0) => `<path d="M${x} 170V${170 - h}${roof ? `L${x + w / 2} ${170 - h - roof}L${x + w} ${170 - h}` : `H${x + w}`}V170Z"/>`;
const tree = (x, r) => `<circle cx="${x}" cy="${150 - r * .4}" r="${r}"/><rect x="${x - 1.5}" y="146" width="3" height="24"/>`;
const fingers = [[0, 9, 38], [9, 9, 28], [18, 10, 20], [28, 9, 28], [37, 9, 38]].map(([x, w, y]) => `<path d="M${372 + x} 170V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${372 + x + w} ${y + w / 2}V170Z"/>`).join('');
const onion = (x, y, s) => `<path d="M${x} ${y - 15 * s}C${x + 1 * s} ${y - 9 * s} ${x + 8 * s} ${y - 8 * s} ${x + 7 * s} ${y - 2 * s} ${x + 6.5 * s} ${y} ${x + 5 * s} ${y + 1 * s} ${x + 4.5 * s} ${y + 2 * s}H${x - 4.5 * s}C${x - 5 * s} ${y + 1 * s} ${x - 6.5 * s} ${y} ${x - 7 * s} ${y - 2 * s} ${x - 8 * s} ${y - 8 * s} ${x - 1 * s} ${y - 9 * s} ${x} ${y - 15 * s}Z"/><rect x="${x - .7}" y="${y - 22 * s}" width="1.4" height="${8 * s}"/><rect x="${x - 2.6 * s}" y="${y - 20 * s}" width="${5.2 * s}" height="1.3"/>`;
const foot = page(200, `<svg width="600" height="200" viewBox="0 0 600 200">
<defs><linearGradient id="s" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="172"><stop offset="0" stop-color="#B9CFFA"/><stop offset="1" stop-color="#DDE9FE"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1353D4"/><stop offset="1" stop-color="#2F7BFF"/></linearGradient>
<linearGradient id="n" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0A2F8F"/><stop offset="1" stop-color="#0A1E5C"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#DCE8FE"/><stop offset="1" stop-color="#EFF5FF"/></linearGradient></defs>
<g fill="url(#s)">
${house(84, 24, 34, 12)}${house(110, 20, 46)}${house(132, 26, 38, 14)}
${/* Stadtkirche */''}<path d="M166 170V84L174 40 182 84V170Z"/><rect x="173.3" y="30" width="1.4" height="12"/>${house(182, 40, 48, 16)}
${/* Langer Ludwig */''}<path d="M239 170V66H247V170Z"/><rect x="236" y="62" width="14" height="5"/><rect x="235" y="158" width="16" height="12"/><path d="M240.5 62V50A2.5 2.5 0 0 1 245.5 50V62Z"/><circle cx="243" cy="45" r="2.6"/>
${/* Schloss mit Glockenturm */''}${house(258, 96, 46)}<path d="M258 124 264 112H348L354 124Z"/><rect x="296" y="82" width="20" height="60"/><path d="M294 82C296 72 302 72 302 66H310C310 72 316 72 318 82Z"/><rect x="303" y="58" width="6" height="9"/><path d="M302 58 306 48 310 58Z"/><rect x="305.4" y="42" width="1.3" height="8"/>
${/* Hochzeitsturm */''}${fingers}
${/* Russische Kapelle */''}${house(440, 46, 40, 12)}<rect x="457" y="100" width="12" height="30"/>${onion(463, 98, 1.25)}<rect x="443" y="118" width="7" height="20"/>${onion(446.5, 117, .75)}<rect x="476" y="118" width="7" height="20"/>${onion(479.5, 117, .75)}
${house(494, 22, 36)}${house(518, 24, 30, 12)}
${tree(72, 12)}${tree(228, 9)}${tree(362, 11)}${tree(429, 12)}${tree(552, 12)}${tree(568, 9)}</g>
<path d="M0 158C90 134 190 146 290 154S470 172 600 150V200H0Z" fill="url(#l)"/>
<path d="M286 200C400 186 500 156 600 108V200Z" fill="url(#w)"/><path d="M330 200C440 192 520 172 600 138V200Z" fill="url(#n)"/></svg>`);

const swoosh = `<!doctype html><style>*{margin:0}body{background:transparent}</style><svg width="140" height="14" viewBox="0 0 140 14" style="display:block"><defs><linearGradient id="g"><stop offset="0" stop-color="#1353D4"/><stop offset=".75" stop-color="#4C8DFF"/><stop offset="1" stop-color="#FF7A00"/></linearGradient></defs><path d="M1 13C40 3 92 0 139 4 94 4 44 7 1 13Z" fill="url(#g)"/></svg>`;

mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
for (const [name, html, w, h, transparent] of [['kopf-1', head, 600, 150], ['fuss-1', foot, 600, 200], ['strich-1', swoosh, 140, 14, true]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  await p.screenshot({ path: join(OUT, `${name}.png`), omitBackground: !!transparent }); await p.close();
}
await b.close();
console.log('E-Mail-Bilder erzeugt: website/src/assets/img/mail/');
