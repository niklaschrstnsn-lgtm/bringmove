/* Erzeugt Social-Vorschaubilder (Open Graph) und App-Icons aus HTML/SVG – mit Playwright.
 *   npm run images
 * Ergebnis wird eingecheckt; der normale Build braucht Playwright nicht. */
import { chromium } from './pw.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`;
const font = f => data(join(ROOT, 'src/assets/fonts', f), 'font/woff2');
const img = f => data(join(ROOT, 'src/assets/img', f), f.endsWith('.webp') ? 'image/webp' : f.endsWith('.jpg') ? 'image/jpeg' : 'image/png');

const base = `<style>
@font-face{font-family:J;src:url(${font('bricolage.woff2')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('instrument.woff2')});font-weight:100 900}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;font-family:I;color:#fff;position:relative;background:#00185f}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ov{position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,24,95,.95) 0%,rgba(0,24,95,.85) 45%,rgba(0,24,95,.2) 80%)}
.wrap{position:absolute;inset:0;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;width:820px}
.brand{display:flex;align-items:center;gap:14px;font-family:J;font-weight:800;font-size:42px;letter-spacing:-.035em}
.brand img{height:50px;background:#fff;border-radius:12px;padding:6px 8px}.brand img.lw{height:58px;background:none;padding:0}
h1{font-family:J;font-weight:800;font-size:66px;line-height:1.02;letter-spacing:-.04em}h1 span{color:#7ea6ff}
p{font-size:28px;color:#d3dcf7;line-height:1.35;margin-top:22px}
.tag{display:inline-flex;align-items:center;gap:12px;font-size:23px;font-weight:600;padding:12px 22px;border-radius:99px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);width:max-content}
.tag i{width:12px;height:12px;border-radius:50%;background:#7ea6ff}
.phone{position:absolute;right:70px;top:70px;width:290px;filter:drop-shadow(0 30px 40px rgba(0,12,51,.5))}
</style>`;

const og = (title, text, tag, phone) => `<!doctype html><meta charset="utf-8">${base}<img class="bg" src="${img('photos/darmstadt.jpg')}"><div class="ov"></div>
${phone ? `<img class="phone" src="${img('app/' + phone)}">` : ''}<div class="wrap"><div class="brand"><img class="lw" src="${img('logo-white.png')}"></div><div><h1>${title}</h1><p>${text}</p></div><span class="tag"><i></i>${tag}</span></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const shots = {
  'og-home.png': og('Alles aus deiner Nähe&nbsp;– <span>gekauft, geliefert, aufgebaut.</span>', 'Zum Start: Lieferungen durch geprüfte Fahrer und ein Marktplatz. Mehr ist geplant.', 'Bald in ganz Deutschland', 'app-start.webp'),
  'og-partner.png': og('Plane BringMove <span>mit uns.</span>', 'Für Monteure, Dienstleister und Geschäfte aus deiner Region. Geplant, noch nicht buchbar.', 'Jetzt unverbindlich eintragen'),
  'og-fahrer.png': og('Dein Auto. Deine Zeit. <span>Dein Nebenverdienst.</span>', 'Übernimm Abholungen und Lieferungen in deiner Region – wann es dir passt.', 'Jetzt als Fahrer vormerken', 'app-fahrer.webp'),
};
for (const [name, html] of Object.entries(shots)) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(ROOT, 'src/assets/img', name), await page.screenshot({ type: 'png' }));
  console.log('✓', name);
}
for (const [name, size, radius] of [['favicon-32.png', 32, 7], ['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 40], ['icon-512.png', 512, 110]]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;display:grid;place-items:center;background:#fff;border-radius:${radius}px;overflow:hidden}img{width:${Math.round(size * .86)}px}</style><img src="${img('logo-mark.png')}">`, { waitUntil: 'load' });
  writeFileSync(join(ROOT, 'src/static', name), await p.screenshot({ type: 'png', omitBackground: true }));
  await p.close();
  console.log('✓', name);
}
await browser.close();
