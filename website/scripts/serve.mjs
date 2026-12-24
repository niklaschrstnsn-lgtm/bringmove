/* Lokaler Server für dist/ – saubere URLs, 404-Seite, Sicherheits-Header und /api-Weiterleitung ans Backend.
 *   PORT=8080 API_URL=http://localhost:4000 node scripts/serve.mjs */
import { createServer, request } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT || 8080);
const API = new URL(process.env.API_URL || 'http://localhost:4000');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.avif': 'image/avif', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
export const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'x-frame-options': 'DENY',
};

async function file(p) { try { const s = await stat(p); return s.isFile() ? p : null; } catch { return null; } }

export function startServer(port = PORT) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      const up = request({ hostname: API.hostname, port: API.port, path: req.url, method: req.method, headers: { ...req.headers, host: API.host } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', () => { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'api_unreachable', message: 'Die API ist nicht erreichbar. Läuft das Backend (cd backend && npm run dev)?' })); });
      return req.pipe(up);
    }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (!path.endsWith('/') && !extname(path) && await file(join(DIST, path, 'index.html'))) { res.writeHead(301, { location: path + '/' + url.search }); return res.end(); }
    let target = await file(join(DIST, path.endsWith('/') ? path + 'index.html' : path));
    let status = 200;
    if (!target) { target = join(DIST, '404.html'); status = 404; }
    const ext = extname(target);
    const headers = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': target.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (ext === '.html') Object.assign(headers, HEADERS);
    res.writeHead(status, headers);
    res.end(await readFile(target));
  });
  return new Promise(r => server.listen(port, () => r(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await startServer();
  console.log(`BringMove Website: http://localhost:${PORT}  (API → ${API.origin})`);
}
