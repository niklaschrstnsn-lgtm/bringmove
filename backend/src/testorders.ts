/* Testaufträge (Wunsch Eigentümer 31.12.2026): Ein Auftrag „TEST – bitte nicht annehmen“ soll kein Kurier sehen, der nicht mittesten soll.
 * Testauftrag ist, was das Team in der Konsole markiert (Tabelle order_flags) oder was ein Testkonto bestellt.
 * Testkonten: TESTER_EMAILS, leer = PHONE_EXEMPT_EMAILS (nur auf Render eintragen, nie Adressen ins Repo).
 * Testaufträge sehen und bekommen nur Kuriere mit Testkonto; der Kunde sieht seinen Auftrag wie immer, mit Hinweis „Testauftrag“. */
import { config } from './config.ts';
import type { Row } from './db.ts';
import { now, one, run } from './db.ts';

const testers = () => config.testerEmails;

/** Konto gehört zum Testkreis (E-Mail in TESTER_EMAILS) */
export function isTester(uid: string | null | undefined): boolean {
  if (!uid || !testers().length) return false;
  const u = one('SELECT email FROM users WHERE id = ?', uid);
  return !!u && testers().includes(String(u.email).toLowerCase());
}

/** Testauftrag: vom Team markiert oder von einem Testkonto bestellt */
export function isTestOrder(o: Row): boolean {
  return !!one('SELECT 1 FROM order_flags WHERE order_id = ? AND flag = ?', o.id, 'test') || isTester(o.customer_id);
}

/** Darf dieser Kurier den Auftrag im Auftragsmarkt sehen und dazu benachrichtigt werden? */
export function testVisible(o: Row, driverUid: string): boolean {
  return !isTestOrder(o) || isTester(driverUid);
}

export function testOut(o: Row) {
  const f = one('SELECT set_by, set_at FROM order_flags WHERE order_id = ? AND flag = ?', o.id, 'test');
  return f ? { by: 'team', setBy: f.set_by, at: f.set_at } : isTester(o.customer_id) ? { by: 'account' } : null;
}

export function setTestFlag(orderId: string, on: boolean, by: string) {
  if (on) run('INSERT OR IGNORE INTO order_flags (order_id, flag, set_by, set_at) VALUES (?,?,?,?)', orderId, 'test', by, now());
  else run('DELETE FROM order_flags WHERE order_id = ? AND flag = ?', orderId, 'test');
}

