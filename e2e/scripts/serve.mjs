// Statischer Server für die gebaute Browser-Demo (demo/dist) – nur für die Klicktests
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../demo/dist/', import.meta.url));
const port = Number(process.argv[2] ?? 4310);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json', '.webp': 'image/webp' };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  for (let f of [join(root, path), join(root, 'index.html')]) {
    if (f.endsWith('/')) f = join(f, 'index.html');
    try { const body = await readFile(f); res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); return res.end(body); } catch { /* nächster Versuch */ }
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`Demo unter http://localhost:${port}`));
