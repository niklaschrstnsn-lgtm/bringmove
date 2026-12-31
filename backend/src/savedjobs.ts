/* Aufträge merken (Bestandsaufnahme P1-3, 31.12.2026): Kuriere merken sich offene Aufträge, um später ein Angebot abzugeben.
 * Nur offene Aufträge, die der Kurier im Auftragsmarkt sehen darf (Testaufträge nur für Testkonten). Teamkuriere geben keine Angebote ab,
 * deshalb merken sie auch nichts. Ist ein Auftrag nicht mehr offen, verschwindet die Merkung beim nächsten Abruf. Der Kunde erfährt nichts davon. */
import type { FastifyInstance } from 'fastify';
import { all, now, one, run } from './db.ts';
import { requireAuth } from './auth.ts';
import { fail } from './domain.ts';
import { employerOf } from './team.ts';
import { assertCanWork, getOrder, orderView } from './orders.ts';
import { testVisible } from './testorders.ts';

const MAX_SAVED = 50;

/** Darf dieser Kurier den Auftrag sehen und merken? */
function savable(o: any, uid: string) {
  return !!o && o.status === 'open' && o.customer_id !== uid && (!o.direct_driver_id || o.direct_driver_id === uid) && testVisible(o, uid);
}

export function savedOrderIds(uid: string): Set<string> {
  return new Set(all('SELECT order_id FROM order_saved WHERE driver_id = ?', uid).map(r => r.order_id as string));
}

export function forgetSavedJobs(uid: string) {
  run('DELETE FROM order_saved WHERE driver_id = ?', uid);
}

export function registerSavedJobRoutes(app: FastifyInstance) {
  app.get('/api/driver/saved', async req => {
    const a = requireAuth(req, 'driver');
    if (employerOf(a.userId)) return [];
    assertCanWork(a.userId, false);
    const out = [];
    for (const r of all('SELECT order_id FROM order_saved WHERE driver_id = ? ORDER BY saved_at DESC', a.userId)) {
      const o = one('SELECT * FROM orders WHERE id = ?', r.order_id);
      if (!savable(o, a.userId)) { run('DELETE FROM order_saved WHERE driver_id = ? AND order_id = ?', a.userId, r.order_id); continue; }
      out.push({ ...orderView(o!, a), saved: true });
    }
    return out;
  });
  app.post('/api/driver/saved/:oid', async req => {
    const a = requireAuth(req, 'driver');
    if (employerOf(a.userId)) fail(403, 'team_driver', 'Als Teamkurier gibt dein Unternehmen die Angebote ab.');
    assertCanWork(a.userId, false);
    const o = getOrder((req.params as any).oid);
    if (!savable(o, a.userId)) fail(409, 'not_open', 'Diesen Auftrag kannst du nicht mehr merken.');
    const n = one('SELECT COUNT(*) n FROM order_saved WHERE driver_id = ?', a.userId)!.n as number;
    if (n >= MAX_SAVED && !savedOrderIds(a.userId).has(o.id)) fail(409, 'saved_full', `Du kannst höchstens ${MAX_SAVED} Aufträge merken.`);
    run('INSERT OR IGNORE INTO order_saved (driver_id, order_id, saved_at) VALUES (?,?,?)', a.userId, o.id, now());
    return { saved: true };
  });
  app.delete('/api/driver/saved/:oid', async req => {
    const a = requireAuth(req, 'driver');
    run('DELETE FROM order_saved WHERE driver_id = ? AND order_id = ?', a.userId, (req.params as any).oid);
    return { saved: false };
  });
}
