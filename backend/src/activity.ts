/* Zahlen für das Cockpit im Glas-Design (Wunsch Eigentümer 25.12.2026): Kennzahlen mit Veränderung in 7 Tagen,
 * Verlauf von Aufträgen und Community, letzter Beitrag. Nur lesend und nur echte Zahlen, Recht `stats.read`. */
import type { FastifyInstance } from 'fastify';
import { all, now, one } from './db.ts';
import { addDays, berlinDate } from './domain.ts';
import { config } from './config.ts';
import { requireStaff } from './staff.ts';

const n = (sql: string, ...p: any[]) => (one(sql, ...p)?.n as number) ?? 0;
/** Kunden und Kuriere mit offenem Konto, ohne die Zugänge der Geschäfte */
const PEOPLE = `FROM users WHERE role IN ('customer','driver') AND deleted_at IS NULL AND id NOT IN (SELECT user_id FROM shop_accounts)`;
const RATING = `SELECT AVG(stars) avg, COUNT(*) n FROM ratings WHERE from_role = 'customer'`;

export function activity(days: number) {
  const t = now(), week = t - 7 * 86400_000, today = berlinDate(t), since = t - (days + 1) * 86400_000;
  const series = Array.from({ length: days }, (_, i) => ({ date: addDays(today, i - days + 1), orders: 0, community: 0 })), byDay = new Map(series.map(x => [x.date, x]));
  for (const o of all('SELECT created_at FROM orders WHERE created_at >= ?', since)) { const x = byDay.get(berlinDate(o.created_at)); if (x) x.orders++; }
  for (const o of all('SELECT created_at FROM community_posts WHERE created_at >= ? UNION ALL SELECT created_at FROM community_replies WHERE created_at >= ?', since, since)) { const x = byDay.get(berlinDate(o.created_at)); if (x) x.community++; }
  const rating = one(RATING)!, before = one(RATING + ' AND created_at < ?', week)!, r1 = (x: any) => x.n ? Math.round(x.avg * 10) / 10 : null;
  const post = one(`SELECT p.body, p.created_at, i.title, c.name FROM community_posts p JOIN communities c ON c.id = p.group_id LEFT JOIN community_post_info i ON i.post_id = p.id WHERE c.hidden_at IS NULL ORDER BY p.created_at DESC LIMIT 1`);
  return {
    days, series,
    activeOrders: { n: n(`SELECT COUNT(*) n FROM orders WHERE status IN ('confirmed','at_pickup','in_transit','at_dropoff')`) },
    people: { n: n(`SELECT COUNT(*) n ${PEOPLE}`), week: n(`SELECT COUNT(*) n ${PEOPLE} AND created_at >= ?`, week) },
    rating: { avg: r1(rating), n: rating.n as number, before: r1(before) },
    delivered: { n: n(`SELECT COUNT(*) n FROM orders WHERE status = 'delivered'`), week: n(`SELECT COUNT(*) n FROM orders WHERE status = 'delivered' AND delivered_at >= ?`, week) },
    community: {
      on: config.groups, groups: n('SELECT COUNT(*) n FROM communities WHERE hidden_at IS NULL'),
      members: n(`SELECT COUNT(DISTINCT user_id) n FROM community_members WHERE status = 'active'`),
      postsWeek: n('SELECT COUNT(*) n FROM community_posts WHERE created_at >= ?', week),
      latest: post ? { text: String(post.title || post.body).slice(0, 90), group: post.name as string, at: post.created_at as number } : null,
    },
  };
}

export function registerActivity(app: FastifyInstance) {
  app.get('/api/staff/activity', async req => { requireStaff(req, 'stats.read'); const d = Number((req.query as { days?: string }).days); return activity([7, 30, 90].includes(d) ? d : 30); });
}
