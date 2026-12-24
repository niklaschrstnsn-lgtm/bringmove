/* Baut das Vorstellungsvideo aus film.html: jedes Einzelbild kommt aus dem Browser, ffmpeg macht daraus MP4 (ohne Ton).
 * Vorher App-Bilder aufnehmen: cd e2e && npx playwright test -c werbung.config.ts
 * Start: node marketing/vorstellung/bauen.mjs quer|hoch [--probe]   → marketing/werbevideo/export/ (nicht im Repo) */
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(new URL('../../e2e/', import.meta.url))('@playwright/test');
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), IMG = ROOT + 'website/src/assets/img/', PHOTOS = process.env.FOTOS || IMG + 'photos/';
const form = process.argv[2] === 'hoch' ? 'hoch' : 'quer', probe = process.argv.includes('--probe'), FPS = 30, PARTS = 4;
const [width, height] = form === 'hoch' ? [1080, 1920] : [1920, 1080];
const OUT = ROOT + 'marketing/werbevideo/export/', TMP = `${OUT}bilder-${form}/`; rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
const DIRS = { '/f/': ROOT + 'website/src/assets/fonts/', '/i/': IMG, '/p/': PHOTOS, '/s/': ROOT + 'marketing/screenshots/' };
const srv = createServer((q, r) => { const u = q.url, k = u.slice(0, 3); try { r.end(readFileSync(DIRS[k] ? DIRS[k] + u.slice(3) : ROOT + 'marketing/vorstellung/film.html')); } catch { console.error('fehlt:', u); r.writeHead(404).end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch();
const open = async () => { const p = await br.newPage({ viewport: { width, height } }); await p.goto(url, { waitUntil: 'networkidle' }); await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())])); return p; };
const first = await open(), dauer = await first.evaluate(() => DAUER), n = Math.round(dauer * FPS);
if (probe) { // ein Bild je Szene zum Ansehen
  const mids = await first.evaluate(() => S.map(s => s.a + s.len - .6));
  for (const [i, t] of mids.entries()) { await first.evaluate(x => seek(x), t); await first.screenshot({ path: `${TMP}p${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 88 }); }
} else {
  await first.close();
  await Promise.all(Array.from({ length: PARTS }, async (_, w) => { const p = await open(); for (let i = Math.ceil(n * w / PARTS); i < Math.ceil(n * (w + 1) / PARTS); i++) { await p.evaluate(t => seek(t), i / FPS); await p.screenshot({ path: `${TMP}${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 }); } }));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', TMP + '%05d.jpg', '-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}bringmove-${form}.mp4`]);
  rmSync(TMP, { recursive: true });
}
console.log(form, dauer.toFixed(1) + ' s', n + ' Bilder'); await br.close(); srv.close();
