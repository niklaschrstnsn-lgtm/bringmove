/* Geschlossene App im Vorstart (Eigentümer 24.12.2026): Mit LAUNCH_MODE=waitlist zeigt die Website nur die Warteliste,
 * und wer /app aufruft, sieht „Die App startet bald“ statt der App. Hinein kommt nur, wer den Zugangscode (BETA_CODE) kennt:
 *   einmal https://bringmove.de/app/?code=… öffnen oder den Code auf der Seite eintippen → Cookie für 90 Tage, nur für /app.
 * Ohne BETA_CODE ist die App für alle zu. Neuer Code = alle alten Zugänge gelten nicht mehr.
 * Die Konsole (/console) ist davon nicht betroffen. Links aus E-Mails (bestätigen, neues Passwort) führen auf die Seiten der Website. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from './config.ts';
import { hitsFor, recordHit } from './ratelimit.ts';

const COOKIE = 'bm_app', DAYS = 90, TRIES = 10, WINDOW = 15 * 60_000;
const digest = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest();
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
const pass = () => createHmac('sha256', config.jwtSecret).update('app-access:' + config.betaCode.toLowerCase()).digest('base64url');
const cookieOf = (req: FastifyRequest) => (req.headers.cookie ?? '').split(';').map(c => c.trim()).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) ?? '';
const allowed = (req: FastifyRequest) => !!config.betaCode && same(Buffer.from(cookieOf(req)), Buffer.from(pass()));

const NOTE = { wrong: 'Dieser Code stimmt nicht. Bitte prüfe die Schreibweise.', many: 'Zu viele Versuche. Bitte warte 15 Minuten.' };
/** Seite „Die App startet bald“ aus der Website; ohne Website eine schlichte Fassung */
function closedPage(note?: keyof typeof NOTE) {
  const file = config.websiteDir ? resolve(config.websiteDir, 'app-start/index.html') : '';
  let html = file && existsSync(file) ? readFileSync(file, 'utf8')
    : '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BringMove</title></head><body><h1>Die App startet bald.</h1><p><a href="/">Zur Warteliste</a></p>'
      + '<!--code--><form action="/app/" method="get"><label>Zugangscode <input name="code" required></label> <button>Öffnen</button><p role="alert"><!--note--></p></form><!--/code--></body></html>';
  if (!config.betaCode) html = html.replace(/<!--code-->[\s\S]*?<!--\/code-->/, '');
  return note ? html.replace('<!--note-->', NOTE[note]).replace('<details data-code>', '<details data-code open>') : html;
}

export function registerAppGate(app: FastifyInstance, headers: Record<string, string>) {
  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!config.appClosed) return;
    // Pfad so prüfen, wie ihn der Server später liest (%61pp = app, //app), sonst ließe sich die Sperre umgehen
    const [rawPath, query = ''] = req.url.split('?', 2);
    let path = rawPath; try { path = decodeURIComponent(rawPath); } catch { /* ungültig: unverändert prüfen */ }
    path = path.replace(/[\\/]+/g, '/');
    if (!/^\/app(\/|$)/i.test(path)) return;
    const q = new URLSearchParams(query);
    const page = (status: number, note?: keyof typeof NOTE) => {
      for (const [k, v] of Object.entries(headers)) reply.header(k, v);
      return reply.status(status).header('cache-control', 'no-store').header('x-robots-tag', 'noindex').type('text/html; charset=utf-8').send(closedPage(note));
    };
    const code = q.get('code');
    if (code && config.betaCode && /^\/app\/?$/i.test(path)) {
      const key = 'app-code:' + req.ip;
      if (hitsFor(key, WINDOW) >= TRIES) return page(429, 'many');
      if (!same(digest(code), digest(config.betaCode))) { recordHit(key); return page(403, 'wrong'); }
      return reply.header('set-cookie', `${COOKIE}=${pass()}; Path=/app; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Lax${config.publicUrl.startsWith('https:') ? '; Secure' : ''}`)
        .header('cache-control', 'no-store').redirect('/app/', 303);
    }
    if (allowed(req)) return;
    // Symbole und Manifest holt der Browser ohne Cookie (Startbildschirm); sie verraten nichts
    if (/^\/app\/(manifest\.webmanifest|favicon\.ico|[\w-]+\.png)$/.test(path)) return;
    // Bestehende Konten: Links aus E-Mails funktionieren weiter, nur ohne die App
    const mail = /^\/app\/(email-confirm|reset)\/?$/i.exec(path)?.[1].toLowerCase();
    if (mail && q.get('token')) return reply.redirect(`/${mail === 'reset' ? 'passwort-zuruecksetzen' : 'e-mail-bestaetigen'}/?token=${encodeURIComponent(q.get('token')!)}`);
    if (/\.(js|css|map|json|png|ico|webp|jpe?g|svg|ttf|woff2?|webmanifest)$/i.test(path)) return reply.status(404).header('cache-control', 'no-store').send({ error: 'not_found', message: 'Nicht gefunden.' });
    return page(200);
  });
}
