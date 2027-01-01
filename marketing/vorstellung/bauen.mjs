/* Baut die Filme aus film.html + szenen/<film>.js: jedes Einzelbild kommt aus dem Browser, ffmpeg macht daraus MP4 mit der Sprecherstimme (szenen/<film>.mp3).
 * Filme: vorstellung (Startseite, Standard), kurier (Seite /fahrer/) und bewegt (Werbespot, 22 s), Auswahl mit --film=kurier.
 * Neue Stimme: Text steht in SPRECHERTEXT.md; danach die Zeiten in szenen/<film>.js und geraeusche.mjs anpassen.
 * Vorher die App aufnehmen: cd e2e && npx playwright test -c werbung.config.ts film
 * Hintergrundmusik: MUSIK=Datei.mp3 (nicht im Repo, gehört dem Eigentümer). Sie wird leiser, solange gesprochen wird.
 * Start: node marketing/vorstellung/bauen.mjs quer|hoch [--film=kurier] [--probe | --probe=21.5,63]   → marketing/werbevideo/export/ (nicht im Repo)
 * Nur den Ton der fertigen Website-Videos neu mischen, Bild unverändert: MUSIK=… node marketing/vorstellung/bauen.mjs quer|hoch --ton */
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { geraeusche } from './geraeusche.mjs';
const { chromium } = createRequire(new URL('../../e2e/', import.meta.url))('@playwright/test');
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), IMG = ROOT + 'website/src/assets/img/';
const form = process.argv[2] === 'hoch' ? 'hoch' : 'quer', probe = process.argv.some(a => a.startsWith('--probe')), FPS = 30, PARTS = 4;
const film = process.argv.find(a => a.startsWith('--film='))?.slice(7) ?? 'vorstellung', NAME = `${{ vorstellung: 'bringmove', kurier: 'kurier', bewegt: 'bewegt' }[film]}-${form}`;
const [width, height] = form === 'hoch' ? [1080, 1920] : [1920, 1080];
// Ton: Stimme ab 0,5 s, Geräusche auf den Schnitten (geraeusche.mjs), darunter leise die Musik (weicher Anfang und Schluss)
const STIMME = ROOT + `marketing/vorstellung/szenen/${film}.mp3`, MUSIK = process.env.MUSIK, EFFEKTE = `${tmpdir()}/${NAME}-geraeusche.wav`;
const tonIn = dauer => { geraeusche(EFFEKTE, dauer, film); return ['-i', STIMME, '-i', EFFEKTE, ...(MUSIK ? ['-i', MUSIK] : [])]; };
const ton = dauer => { const voice = '[1:a]adelay=500:all=1,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000,aformat=channel_layouts=stereo,apad';
  return !MUSIK ? `${voice}[v];[v][2:a]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.84:level=false[t]` : `${voice},asplit[v][k];[3:a]aresample=48000,aformat=channel_layouts=stereo,volume=-8dB,afade=t=in:d=0.6,afade=t=out:st=${(dauer - 2).toFixed(2)}:d=2,apad[m];`
    + '[m][k]sidechaincompress=threshold=0.02:ratio=3:attack=60:release=450[l];[v][l][2:a]amix=inputs=3:duration=longest:normalize=0,alimiter=limit=0.84:level=false[t]'; };
if (process.argv.includes('--ton')) {
  const file = ROOT + `website/src/assets/video/${NAME}.mp4`, neu = file.replace('.mp4', '.neu.mp4'), dauer = +execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=duration', '-of', 'csv=p=0', file]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, ...tonIn(dauer), '-filter_complex', ton(dauer), '-map', '0:v', '-map', '[t]', '-t', String(dauer), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', neu]);
  renameSync(neu, file); console.log(form, 'Ton neu', MUSIK ? 'mit Musik' : 'ohne Musik'); process.exit(0);
}
const OUT = ROOT + 'marketing/werbevideo/export/', TMP = `${OUT}bilder-${NAME}/`; rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true }); mkdirSync(OUT + 'web/', { recursive: true });
const CLIPS = TMP + 'clips/', AUFNAHMEN = ROOT + 'marketing/screenshots/film/', DIRS = { '/f/': ROOT + 'website/src/assets/fonts/', '/i/': IMG, '/a/': AUFNAHMEN, '/e/': ROOT + 'marketing/vorstellung/ebenen/', '/c/': CLIPS };
// Bilder je App-Aufnahme
const AUF = Object.fromEntries(readdirSync(AUFNAHMEN).map(d => [d, readdirSync(AUFNAHMEN + d).filter(f => f.endsWith('.jpg')).length]));
// Filmszenen in Einzelbilder zerlegen, dabei die Bilder zählen
const BILDER = {}, SZENEN = readFileSync(ROOT + `marketing/vorstellung/szenen/${film}.js`, 'utf8'); // nur die Clips, die der Film braucht, gleichzeitig
await Promise.all(readdirSync(ROOT + 'marketing/vorstellung/clips/').filter(x => x.endsWith('.mp4') && SZENEN.includes(`'${x.slice(0, -4)}'`)).map(async f => { const d = CLIPS + f.slice(0, -4) + '/'; mkdirSync(d, { recursive: true });
  await promisify(execFile)('ffmpeg', ['-y', '-loglevel', 'error', '-i', ROOT + 'marketing/vorstellung/clips/' + f, '-q:v', '2', d + '%03d.jpg']); BILDER[f.slice(0, -4)] = readdirSync(d).length; }));
const srv = createServer((q, r) => { const u = q.url, d = DIRS[u.slice(0, 3)]; try { r.end(d ? readFileSync(d + u.slice(3)) : u === '/szenen.js' ? readFileSync(ROOT + `marketing/vorstellung/szenen/${film}.js`, 'utf8') + `;const AUF = ${JSON.stringify(AUF)}, CLIPS = ${JSON.stringify(BILDER)};` : readFileSync(ROOT + 'marketing/vorstellung/film.html')); } catch { console.error('fehlt:', u); r.writeHead(404).end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch();
const open = async () => { const p = await br.newPage({ viewport: { width, height } }); await p.goto(url, { waitUntil: 'networkidle' }); await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())])); return p; };
const first = await open(), dauer = await first.evaluate(() => DAUER), n = Math.round(dauer * FPS);
if (probe) { // ein Bild je Szene zum Ansehen
  const zeiten = process.argv.find(a => a.startsWith('--probe='))?.slice(8).split(',').map(z => +z + .5);
  const mids = zeiten ?? await first.evaluate(() => S.map((s, i) => (i ? s[0] : 0) + VOR + Math.min(1.3, (s.bis - s[0]) * .75)));
  for (const [i, t] of mids.entries()) { await first.evaluate(x => seek(x), t); await first.screenshot({ path: `${TMP}p${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 88 }); }
} else {
  await first.close();
  await Promise.all(Array.from({ length: PARTS }, async (_, w) => { const p = await open(); for (let i = Math.ceil(n * w / PARTS); i < Math.ceil(n * (w + 1) / PARTS); i++) { await p.evaluate(t => seek(t), i / FPS); await p.screenshot({ path: `${TMP}${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 }); } }));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', TMP + '%05d.jpg', ...tonIn(dauer),
    '-filter_complex', ton(dauer), '-map', '0:v', '-map', '[t]', '-t', String(dauer), '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}${NAME}.mp4`]);
  // kleinere Fassung für die Website
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${OUT}${NAME}.mp4`, '-vf', form === 'hoch' ? 'scale=720:1280:flags=lanczos' : 'scale=1280:720:flags=lanczos',
    '-c:v', 'libx264', '-crf', '28', '-preset', 'slower', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', `${OUT}web/${NAME}.mp4`]);
  rmSync(TMP, { recursive: true });
}
console.log(film, form, dauer.toFixed(1) + ' s', n + ' Bilder'); await br.close(); srv.close();
