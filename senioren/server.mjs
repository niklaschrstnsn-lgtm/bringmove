/* BringMove Senioren-Demo – kleiner, eigener Server (nur zum Testen).
 * Liefert die Demo aus und beantwortet /api/assistent mit Claude, wenn Zugangsdaten vorhanden sind.
 * Kein Bezug zum BringMove-Backend, keine Datenbank, nichts wird gespeichert.
 *
 *   node server.mjs                  → http://127.0.0.1:4320 (Assistent: einfache Hilfe ohne KI)
 *   ANTHROPIC_API_KEY=… node server.mjs   oder   ant auth login + SENIOREN_KI=an node server.mjs  → mit KI
 *   HOST=0.0.0.0 PORT=4320 …         → im eigenen WLAN vom Handy aus erreichbar
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { ask, kiAvailable, makeClient, MODEL, KiError } from './ki.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const PUBLIC = /^\/(index\.html|app\.js|app\.css|icons\.js|daten\.js|assistent\.js|img\/[a-z0-9-]+\.png|fonts\/[a-z0-9-]+\.woff2)$/;
const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()',
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'x-robots-tag': 'noindex',
};

export function createServer({ client = null, env = process.env, log = console } = {}) {
  const ki = kiAvailable(env);
  let kiClient = client;
  const hits = new Map(); // einfache Drosselung je Adresse: 20 Fragen pro Minute
  const limited = ip => { const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 60_000); list.push(now); hits.set(ip, list); return list.length > 20; };
  const json = (res, code, obj) => { res.writeHead(code, { ...HEADERS, 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/assistent/status' && req.method === 'GET') return json(res, 200, { ki, model: ki ? MODEL : '' });
    if (url.pathname === '/api/assistent' && req.method === 'POST') {
      if (!ki) return json(res, 503, { error: 'ki_off' });
      if (limited(req.socket.remoteAddress || '')) return json(res, 429, { error: 'too_many' });
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 32_000) return json(res, 413, { error: 'too_large' }); }
      let input;
      try { input = JSON.parse(body); } catch { return json(res, 400, { error: 'bad_json' }); }
      if (typeof input?.text !== 'string' || !input.text.trim()) return json(res, 400, { error: 'no_text' });
      try {
        kiClient ||= makeClient();
        return json(res, 200, await ask(kiClient, input));
      } catch (e) {
        // Nur die Art des Fehlers protokollieren, nie Inhalte der Nachrichten
        if (e instanceof KiError) log.warn(`[assistent] KI-Antwort verworfen: ${e.code}`);
        else if (e instanceof Anthropic.AuthenticationError) log.warn('[assistent] Zugangsdaten ungültig');
        else if (e instanceof Anthropic.RateLimitError) log.warn('[assistent] Anthropic: zu viele Anfragen');
        else if (e instanceof Anthropic.APIError) log.warn(`[assistent] Anthropic-Fehler ${e.status}`);
        else log.warn(`[assistent] Fehler: ${e && e.name}`);
        return json(res, 502, { error: 'ki_failed' });
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'method' });
    const p = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!PUBLIC.test(p)) { res.writeHead(404, HEADERS); return res.end('Nicht gefunden'); }
    try {
      const file = await readFile(path.join(ROOT, p));
      res.writeHead(200, { ...HEADERS, 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : file);
    } catch { res.writeHead(404, HEADERS); res.end('Nicht gefunden'); }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4320), host = process.env.HOST || '127.0.0.1';
  createServer().listen(port, host, () => {
    console.log(`BringMove Senioren-Demo: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
    console.log(kiAvailable() ? `Assistent: KI an (Modell ${MODEL})` : 'Assistent: einfache Hilfe ohne KI (keine Zugangsdaten gefunden)');
  });
}
