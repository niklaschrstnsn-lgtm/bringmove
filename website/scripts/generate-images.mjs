/* Erzeugt Social-Vorschaubilder (Open Graph) und App-Icons aus HTML/SVG – mit Playwright.
 *   npm run images
 * Ergebnis wird eingecheckt; der normale Build braucht Playwright nicht. */
import { chromium } from './pw.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const font = f => pathToFileURL(join(ROOT, 'src/assets/fonts', f)).href;
const favicon = readFileSync(join(ROOT, 'src/static/favicon.svg'), 'utf8');
const logo = readFileSync(join(ROOT, 'src/partials/logo.html'), 'utf8');

const base = `<style>
@font-face{font-family:B;src:url(${font('bricolage.woff2')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('inter.woff2')});font-weight:100 900}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;font-family:I;background:#0b1f5b;color:#fff;position:relative}
.glow{position:absolute;width:900px;height:900px;right:-300px;top:-420px;background:radial-gradient(closest-side,rgba(255,79,139,.55),transparent)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:40px 40px}
.wrap{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:14px;font-family:B;font-weight:700;font-size:40px;letter-spacing:-.03em}.brand b{color:#ff4f8b}
.brand svg{width:56px;height:44px;color:#fff}.brand svg path[stroke="#fff"]{stroke:#0b1f5b}
h1{font-family:B;font-weight:750;font-size:92px;line-height:.98;letter-spacing:-.045em;max-width:900px}h1 span{color:#ff4f8b}
p{font-size:30px;color:#cfd5ee;max-width:820px;line-height:1.35}
.tag{display:inline-flex;align-items:center;gap:12px;font-size:24px;font-weight:600;padding:12px 22px;border-radius:99px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);width:max-content}
.tag i{width:12px;height:12px;border-radius:50%;background:#ff4f8b}
</style>`;

const og = (title, text, tag) => `<!doctype html><meta charset="utf-8">${base}<div class="grid"></div><div class="glow"></div>
<div class="wrap"><div class="brand">${logo}<span>Bring<b>Move</b></span></div><div><h1>${title}</h1><p style="margin-top:26px">${text}</p></div><span class="tag"><i></i>${tag}</span></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const shots = {
  'og-home.png': og('Gekauft. Abgeholt. <span>Bei dir.</span>', 'Private Fahrer aus deiner Region holen deinen Einkauf ab und bringen ihn zu dir.', 'Startet in Darmstadt & Umgebung'),
  'og-fahrer.png': og('Dein Auto. Deine Zeit. <span>Dein Nebenverdienst.</span>', 'Übernimm Abholungen und Lieferungen in Darmstadt – wann es dir passt.', 'Jetzt als Fahrer vormerken'),
};
for (const [name, html] of Object.entries(shots)) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(ROOT, 'src/assets/img', name), await page.screenshot({ type: 'png' }));
  console.log('✓', name);
}
for (const [name, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  const svg = name === 'apple-touch-icon.png' ? favicon.replace('rx="16"', 'rx="0"') : favicon;
  await p.setContent(`<style>*{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`);
  writeFileSync(join(ROOT, 'src/static', name), await p.screenshot({ type: 'png', omitBackground: true }));
  await p.close();
  console.log('✓', name);
}
await browser.close();
