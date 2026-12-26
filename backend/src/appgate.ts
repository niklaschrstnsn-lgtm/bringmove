/* Geschlossene App im Vorstart (Eigentümer 24.12.2026): Mit LAUNCH_MODE=waitlist zeigt die Website nur die Warteliste,
 * und wer /app aufruft, sieht „Die App startet bald“ statt der App. Hinein kommt nur, wer den Zugangscode (BETA_CODE) kennt:
 *   einmal https://bringmove.de/app/?code=… öffnen oder den Code auf der Seite eintippen → Cookie für 90 Tage, nur für /app.
 * Ohne BETA_CODE ist die App für alle zu. Neuer Code = alle alten Zugänge gelten nicht mehr.
 * Eigener Eingang für Geschäfte (Eigentümer 24.12.2026): Mit LOCAL=on kommen Geschäfte ohne Code hinein (DOOR), Kunden und Kuriere bleiben auf der
 *   Warteliste. Das Cookie bm_laden sagt der App, dass sie nur den Bereich für Geschäfte zeigt (app/src/lib/door.ts); 2 = hier war schon ein Geschäft angemeldet.
 *   Es ist kein Zugangsrecht: Welche Konten es gibt und was sie dürfen, prüft der Server bei jeder Anfrage selbst (shopaccount.ts, createAccount in app.ts).
 * QR-Codes der Läden (/app/shops/<id>) führen solange zur Webseite des Geschäfts (shopLanding in local.ts).
 * Die Konsole (/console) ist davon nicht betroffen. Links aus E-Mails (bestätigen, neues Passwort) führen auf die Seiten der Website. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from './config.ts';
import { hitsFor, recordHit } from './ratelimit.ts';
import { hostArea, rootOf } from './hosts.ts';
import { shopLanding } from './local.ts';

const COOKIE = 'bm_app', DAYS = 90, TRIES = 10, WINDOW = 15 * 60_000;
const digest = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest();
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
const pass = () => createHmac('sha256', config.jwtSecret).update('app-access:' + config.betaCode.toLowerCase()).digest('base64url');
const cookieOf = (req: FastifyRequest, name = COOKIE) => (req.headers.cookie ?? '').split(';').map(c => c.trim()).find(c => c.startsWith(name + '='))?.slice(name.length + 1) ?? '';
const allowed = (req: FastifyRequest) => !!config.betaCode && same(Buffer.from(cookieOf(req)), Buffer.from(pass()));

/** Können Geschäfte gerade hinein, obwohl die App für alle anderen noch zu ist? */
export const shopDoor = () => config.appClosed && config.local;
const DOOR_COOKIE = 'bm_laden', DOOR = /^\/app\/(login|forgot|local|shop)(\/|$)/i, FILE = /\.(js|css|map|json|png|ico|webp|jpe?g|svg|ttf|woff2?|webmanifest)$/i;

const NOTE = { wrong: 'Dieser Code stimmt nicht. Bitte prüfe die Schreibweise.', many: 'Zu viele Versuche. Bitte warte 15 Minuten.' };
/** Seite „Die App startet bald“ aus der Website; ohne Website eine schlichte Fassung */
function closedPage(note?: keyof typeof NOTE) {
  const file = config.websiteDir ? resolve(config.websiteDir, 'app-start/index.html') : '';
  let html = file && existsSync(file) ? readFileSync(file, 'utf8')
    : '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BringMove</title></head><body><h1>Die App startet bald.</h1><p><a href="/">Zur Warteliste</a></p><!--laden--><p><a href="/laden/login?ziel=webseite">Als Geschäft anmelden</a></p><!--/laden-->'
      + '<!--code--><form action="/app/" method="get"><label>Zugangscode <input name="code" required></label> <button>Öffnen</button><p role="alert"><!--note--></p></form><!--/code--></body></html>';
  if (!config.betaCode) html = html.replace(/<!--code-->[\s\S]*?<!--\/code-->/, '');
  if (!shopDoor()) html = html.replace(/<!--laden-->[\s\S]*?<!--\/laden-->/, '');
  return note ? html.replace('<!--note-->', NOTE[note]).replace('<details data-code>', '<details data-code open>') : html;
}

/** Auf app.bringmove.de: Links der Seite zur Website, Code-Feld und Anmeldung für Geschäfte bleiben hier (wer hier landet, will die App) */
const onOwnHost = (html: string) => html.replace(/<a ([^>]*)href="\/(?!\/)/g, (_m, a) => `<a ${a}href="${config.publicUrl}/`)
  .replace(`href="${config.publicUrl}/laden/login?`, 'href="/login?').replace('action="/app/"', 'action="/"');

export function registerAppGate(app: FastifyInstance, headers: Record<string, string>) {
  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    const secure = config.publicUrl.startsWith('https:') ? '; Secure' : '', door = cookieOf(req, DOOR_COOKIE), root = rootOf(req), own = hostArea(req) === 'app', site = own ? config.publicUrl : '';
    const where = own ? '/' : '/app'; // Pfad der Cookies
    const forget = () => { if (door) reply.header('set-cookie', `${DOOR_COOKIE}=; Path=${where}; Max-Age=0; SameSite=Lax${secure}`); };
    if (!config.appClosed) { if (req.url.startsWith('/app')) forget(); return; }
    // Pfad so prüfen, wie ihn der Server später liest (%61pp = app, //app), sonst ließe sich die Sperre umgehen
    const [rawPath, query = ''] = req.url.split('?', 2);
    let path = rawPath; try { path = decodeURIComponent(rawPath); } catch { /* ungültig: unverändert prüfen */ }
    path = path.replace(/[\\/]+/g, '/');
    if (!/^\/app(\/|$)/i.test(path)) return;
    const q = new URLSearchParams(query);
    const page = (status: number, note?: keyof typeof NOTE) => {
      for (const [k, v] of Object.entries(headers)) reply.header(k, v);
      return reply.status(status).header('cache-control', 'no-store').header('x-robots-tag', 'noindex').type('text/html; charset=utf-8').send(own ? onOwnHost(closedPage(note)) : closedPage(note));
    };
    const code = q.get('code');
    if (code && config.betaCode && /^\/app\/?$/i.test(path)) {
      const key = 'app-code:' + req.ip;
      if (hitsFor(key, WINDOW) >= TRIES) return page(429, 'many');
      if (!same(digest(code), digest(config.betaCode))) { recordHit(key); return page(403, 'wrong'); }
      return reply.header('set-cookie', `${COOKIE}=${pass()}; Path=${where}; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Lax${secure}`)
        .header('cache-control', 'no-store').redirect(root, 303);
    }
    if (allowed(req)) return forget();
    // Symbole und Manifest holt der Browser ohne Cookie (Startbildschirm); sie verraten nichts
    if (/^\/app\/(manifest\.webmanifest|favicon\.ico|[\w-]+\.png)$/.test(path)) return;
    // Bestehende Konten: Links aus E-Mails funktionieren weiter, nur ohne die App
    const mail = /^\/app\/(email-confirm|reset)\/?$/i.exec(path)?.[1].toLowerCase();
    if (mail && q.get('token')) return reply.redirect(`${site}/${mail === 'reset' ? 'passwort-zuruecksetzen' : 'e-mail-bestaetigen'}/?token=${encodeURIComponent(q.get('token')!)}`);
    // QR-Code eines Ladens: zum Geschäft statt auf „Die App startet bald“, auch auf dem Handy des Inhabers
    const shop = /^\/app\/shops\/([\w-]+)\/?$/i.exec(path)?.[1], landing = shop ? shopLanding(req, shop) : null;
    if (landing) {
      reply.header('cache-control', 'no-store').header('x-robots-tag', 'noindex'); // nach dem Start führt derselbe Code in die App
      if ('url' in landing) return reply.redirect(landing.url);
      for (const [k, v] of Object.entries({ ...headers, ...landing.headers })) reply.header(k, v);
      return reply.status(landing.status).type('text/html; charset=utf-8').send(landing.html);
    }
    if (shopDoor()) {
      if (FILE.test(path)) return;
      if (/^\/app\/?$/i.test(path)) { if (door === '2') return reply.header('cache-control', 'no-store').redirect(root + 'shop'); }
      else if (door || DOOR.test(path) || (/^\/app\/register\/?$/i.test(path) && q.get('role') === 'shop')) {
        if (!door) reply.header('set-cookie', `${DOOR_COOKIE}=1; Path=${where}; Max-Age=${DAYS * 86400}; SameSite=Lax${secure}`);
        return;
      }
    }
    if (FILE.test(path)) return reply.status(404).header('cache-control', 'no-store').send({ error: 'not_found', message: 'Nicht gefunden.' });
    return page(200);
  });
}
