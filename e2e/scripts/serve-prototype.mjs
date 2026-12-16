// Statischer Server für den gebauten All-in-One-Prototyp (demo/prototype-dist) – nur zum Ansehen und für die Klicktests.
// Jeder unbekannte Pfad liefert index.html (Expo Router im Browser); js/ und assets/ werden auch unter Unterpfaden gefunden.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../demo/prototype-dist/', import.meta.url));
const port = Number(process.argv[2] ?? 4320);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json', '.webp': 'image/webp' };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const tail = path.match(/\/(js|assets)\/.*$/)?.[0];
  for (let f of [join(root, path), tail ? join(root, tail) : null, join(root, 'index.html')].filter(Boolean)) {
    if (f.endsWith('/')) f = join(f, 'index.html');
    try { const body = await readFile(f); res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); return res.end(body); } catch { /* nächster Versuch */ }
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`Prototyp unter http://localhost:${port}/prototype/all-in-one`));
