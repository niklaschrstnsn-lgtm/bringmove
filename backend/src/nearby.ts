/* „In deiner Nähe“: neue Inserate, Beiträge aus Gruppen und Neues von Geschäften in einer Liste (Wunsch Eigentümer 25.12.2026, „Algorithmus“).
 *
 * Bewusst feste, erklärbare Regeln statt KI. Jeder Eintrag bekommt Punkte (RULES), und bei jedem steht, warum man ihn sieht:
 *  - neu: volle Punkte am Anfang, nach NEW_DAYS keine mehr
 *  - nah: Entfernung zur gewählten Postleitzahl (ohne Ort gibt es keine Punkte)
 *  - passt: Suchauftrag, Geschäft, dem man folgt, oder eigene Gruppe
 *  - beliebt: verschiedene Leute, die geantwortet, „Gefällt mir“ getippt oder es sich gemerkt haben. Konten jünger als ein Tag zählen nicht
 * Danach Abwechslung: höchstens zwei Einträge hintereinander vom selben Absender und drei derselben Art, solange es andere gibt.
 * Werbung (Anzeigen, Hochschieben, Top-Anzeige) bringt hier nie Punkte. Alter, Herkunft, Chats und Aufträge fließen nie ein.
 * „Neueste zuerst“ geht jederzeit, „Weniger davon“ blendet einen Eintrag nur für dieses Konto aus.
 * Wer was sehen darf, entscheiden weiter die Bereiche selbst (groups.ts, market.ts, shops.ts, local.ts). */
import type { FastifyInstance } from 'fastify';
import { config } from './config.ts';
import { all, now, one, run, type Row } from './db.ts';
import { DISTRICTS, fail, km, place } from './domain.ts';
import { requireAuth } from './auth.ts';
import { throttle } from './ratelimit.ts';
import { blockedWith } from './people.ts';
import { feedPosts } from './groups.ts';
import { itemCard, searchWhere } from './market.ts';
import { cardOut, shopsFor, visible as shopVisible } from './shops.ts';
import { newSites } from './local.ts';
import { uploadUrl } from './orders.ts';
import { isShopAccount } from './shopaccount.ts';

/** Beiträge nennen einen Stadtteil statt einer PLZ */
const DISTRICT_ZIP = new Map(Object.entries(DISTRICTS).map(([zip, d]) => [d.name, zip]));
const DAY = 86400_000, SHOW_DAYS = 30;
export const RULES = { fresh: 40, near: 30, match: 20, liked: 10 }, NEW_DAYS = 14;
type Kind = 'item' | 'post' | 'shop';
type Entry = {
  key: string; kind: Kind; id: string; title: string; text: string; image: string | null; label: string; from: string; where: string; at: number; km: number | null; reason: string; link: string;
  /** intern */ author: string; match: string | null; fans: number;
};
export type Out = Omit<Entry, 'author' | 'match' | 'fans'>;

export const freshPoints = (age: number) => RULES.fresh * Math.max(0, 1 - Math.max(0, age) / (NEW_DAYS * DAY));
export const nearPoints = (d: number | null) => d === null ? 0 : d <= 2 ? RULES.near : d <= 5 ? 20 : d <= 20 ? 10 : 0;
export const points = (e: Pick<Entry, 'at' | 'km' | 'match' | 'fans'>, t: number) => freshPoints(t - e.at) + nearPoints(e.km) + (e.match ? RULES.match : 0) + Math.min(RULES.liked, e.fans * 2);

/** Abwechslung: beste zuerst, aber solange es andere gibt, kein Absender öfter als zweimal und keine Art öfter als dreimal hintereinander */
export function mix<T extends { author: string; kind: string }>(sorted: T[]): T[] {
  const rest = [...sorted], out: T[] = [], run = (n: number, same: (x: T) => boolean) => out.length >= n && out.slice(-n).every(same);
  while (rest.length) {
    const okAuthor = (e: T) => !run(2, x => x.author === e.author), okKind = (e: T) => !run(3, x => x.kind === e.kind);
    let i = rest.findIndex(e => okAuthor(e) && okKind(e)); if (i < 0) i = rest.findIndex(okAuthor); if (i < 0) i = 0; // nur noch derselbe Absender übrig
    out.push(...rest.splice(i, 1));
  }
  return out;
}

/** Wie viele verschiedene Leute mochten es? Ohne den Absender, ohne ganz neue und gesperrte Konten */
const fans = (sql: string, author: string, ...ids: string[]) => one(`SELECT COUNT(DISTINCT x.user_id) n FROM (${sql}) x JOIN users u ON u.id = x.user_id WHERE u.id != ? AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND u.created_at < ?`, ...ids, author, now() - DAY)!.n as number;
const short = (s: string, n = 140) => { const x = s.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 2).trimEnd() + ' …' : x; };
const euro = (n: number) => n.toFixed(2).replace('.', ',') + ' €';

function entries(uid: string, zip: string | null, use: { market: boolean; groups: boolean }): Entry[] {
  const t = now(), since = t - SHOW_DAYS * DAY, here = place(zip), gone = blockedWith(uid), out: Entry[] = [], dist = (z?: string | null) => { const p = place(z); return here && p ? Math.round(km(here, p) * 10) / 10 : null; };
  if (use.market) {
    const { where, p } = searchWhere({}), hits = new Map(all('SELECT h.item_id, s.name FROM saved_search_hits h JOIN saved_searches s ON s.id = h.search_id WHERE s.user_id = ?', uid).map(h => [h.item_id as string, h.name as string]));
    for (const i of all(`SELECT i.* FROM items i JOIN users u ON u.id = i.seller_id WHERE ${where.join(' AND ')} AND i.published_at > ? AND i.seller_id != ? ORDER BY i.published_at DESC LIMIT 300`, ...p, since, uid)) {
      if (gone.has(i.seller_id)) continue; const c = itemCard(i, uid, zip);
      out.push({ key: `item:${i.id}`, kind: 'item', id: i.id, title: i.title, text: '', image: c.image, label: c.kind === 'wanted' ? 'Gesucht' : c.priceType === 'free' ? 'Zu verschenken' : euro(c.price), from: c.business ? 'Händler' : '', where: c.district, at: i.published_at, km: c.km, reason: '',
        link: `/market/item/${i.id}`, author: i.seller_id, match: hits.has(i.id) ? `Passt zu deinem Suchauftrag „${hits.get(i.id)}“` : null, fans: fans('SELECT user_id FROM favorites WHERE item_id = ?', i.seller_id, i.id) });
    }
  }
  if (use.groups) for (const p of feedPosts(uid, since)) out.push({
    key: `post:${p.id}`, kind: 'post', id: p.id, title: p.title || short(p.text, 60), text: p.title ? short(p.text) : '', image: p.photo, label: p.label, from: p.group, where: p.place, at: p.at, km: dist(DISTRICT_ZIP.get(p.place)), reason: '', link: `/groups/post/${p.id}`, author: p.author, match: p.member ? `Aus deiner Gruppe „${p.group}“` : null,
    fans: fans('SELECT user_id FROM community_likes WHERE post_id = ? UNION SELECT author_id user_id FROM community_replies WHERE post_id = ?', p.author, p.id, p.id),
  });
  if (shopsFor(uid)) for (const n of all('SELECT p.*, s.owner_id FROM shop_posts p JOIN shops s ON s.id = p.shop_id WHERE p.created_at > ? ORDER BY p.created_at DESC LIMIT 200', since)) {
    const s = one('SELECT * FROM shops WHERE id = ?', n.shop_id)!; if (!shopVisible(s) || s.owner_id === uid) continue; const c = cardOut(s, uid), img = n.image_id ? one('SELECT file FROM uploads WHERE id = ?', n.image_id) : null;
    out.push({ key: `shop:${n.id}`, kind: 'shop', id: n.id, title: c.name, text: short(n.text), image: (img ? uploadUrl(img.file) : null) ?? c.cover ?? c.logo, label: 'Neuigkeit', from: c.name, where: c.city ?? '', at: n.created_at, km: dist(c.zip), reason: '', link: `/shops/${s.id}`, author: s.owner_id, match: c.following ? `Weil du „${c.name}“ folgst` : null, fans: 0 });
  }
  for (const s of newSites(uid, since)) out.push({ key: `site:${s.id}`, kind: 'shop', id: s.id, title: s.name, text: s.text, image: s.image, label: 'Neues Geschäft', from: s.branch, where: s.city, at: s.at, km: dist(s.zip), reason: '', link: `/site/${s.slug}`, author: s.owner, match: s.following ? `Weil du „${s.name}“ folgst` : null, fans: 0 });
  const hidden = new Set(all('SELECT key FROM nearby_hidden WHERE user_id = ?', uid).map(h => h.key as string));
  return out.filter(e => !hidden.has(e.key)).map(e => ({ ...e, reason: e.match ?? (e.km !== null && e.km <= 20 ? (e.km < 1 ? 'Ganz in deiner Nähe' : `${String(e.km).replace('.', ',')} km von dir`) : t - e.at < 3 * DAY ? 'Gerade neu' : e.where ? `Aus ${e.where}` : 'Neu bei BringMove') }));
}

export function nearbyFor(uid: string, q: { zip?: string; sort?: string; market?: string; groups?: string }) {
  const zip = place(q.zip) ? q.zip! : null, t = now(), list = entries(uid, zip, { market: config.market && q.market !== '0', groups: config.groups && q.groups !== '0' });
  const sorted = q.sort === 'new' ? list.sort((a, b) => b.at - a.at) : mix(list.map(e => ({ e, s: points(e, t) })).sort((a, b) => b.s - a.s || b.e.at - a.e.at).map(x => x.e));
  return sorted.map(({ author: _a, match: _m, fans: _f, ...e }): Out => e);
}

export function registerNearbyRoutes(app: FastifyInstance) {
  const user = (req: Parameters<typeof requireAuth>[0]) => { const a = requireAuth(req); if (!config.nearby || isShopAccount(a.userId)) fail(404, 'not_found', 'Diesen Bereich gibt es noch nicht.'); return a.userId; };
  app.get('/api/nearby', async req => {
    const uid = user(req), q = req.query as Record<string, string>, from = Math.max(0, Math.min(400, Math.floor(Number(q.from)) || 0)), n = Math.max(1, Math.min(20, Math.floor(Number(q.n)) || 20)), list = nearbyFor(uid, q);
    return { place: place(q.zip)?.name ?? null, more: list.length > from + n, items: list.slice(from, from + n) };
  });
  app.post('/api/nearby/hide', async req => {
    const uid = user(req), b = (req.body ?? {}) as { key?: unknown; undo?: unknown }, key = String(b.key ?? '');
    if (!/^(item|post|shop|site):[\w-]{1,60}$/.test(key)) fail(400, 'validation', 'Diesen Eintrag gibt es nicht.');
    if (b.undo === true) run('DELETE FROM nearby_hidden WHERE user_id = ? AND key = ?', uid, key); else { throttle(`nearby-hide:${uid}`, 200, DAY); run('INSERT OR IGNORE INTO nearby_hidden (user_id, key, created_at) VALUES (?,?,?)', uid, key, now()); }
    return { ok: true };
  });
}
/** Ausgeblendetes braucht niemand mehr, sobald die Einträge selbst zu alt für die Liste sind */
export const cleanupNearby = (t = now()) => { run('DELETE FROM nearby_hidden WHERE created_at < ?', t - 60 * DAY); };
export const nearbyExport = (uid: string) => all('SELECT key, created_at FROM nearby_hidden WHERE user_id = ?', uid).map((r: Row) => ({ eintrag: r.key, seit: new Date(r.created_at).toISOString() }));
