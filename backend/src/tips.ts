/* Trinkgeld nach der Lieferung (Eigentümer 21.12.2026): freiwillig, einmal je Auftrag, 1–50 €,
 * geht zu 100 % an den Kurier – keine Provision, keine Servicegebühr. Gezahlt wird sofort über den
 * Zahlungsanbieter (Testmodus: kein Geld). Mit Mollie Connect wird es direkt an das Konto des Kuriers geleitet
 * (paymentSplit in payments.ts); bis dahin wird es nur festgehalten und angezeigt, nicht über die
 * Auszahlung des Kuriers verrechnet (die Echtgeld-Sperre in payouts.ts bleibt unberührt). */
import type { FastifyInstance } from 'fastify';
import { one, run, id, now } from './db.ts';
import { fail, num, money } from './domain.ts';
import { requireAuth } from './auth.ts';
import { notify } from './messaging.ts';
import { provider } from './payments.ts';
import { assertPlatformPay } from './directpay.ts';
import { throttle } from './ratelimit.ts';
import { rideDriverId } from './team.ts';
import { refreshProvider } from './psttg.ts';

export const TIP_MAX_EUR = 50;

export function tipOf(orderId: string): { amount: number; at: number; test: boolean } | null {
  const t = one('SELECT amount_cents, created_at, test FROM order_tips WHERE order_id = ?', orderId);
  return t ? { amount: t.amount_cents / 100, at: t.created_at, test: !!t.test } : null;
}

export function giveTip(userId: string, orderId: string, b: Record<string, any>) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || o.customer_id !== userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o!.status !== 'delivered') fail(409, 'state', 'Trinkgeld geht erst nach der Übergabe.');
  if (one('SELECT 1 FROM order_tips WHERE order_id = ?', orderId)) fail(409, 'tip_exists', 'Für diesen Auftrag hast du schon Trinkgeld gegeben.');
  assertPlatformPay('Trinkgeld gibst du dem Kurier direkt bei der Übergabe.');
  throttle(`tip:${userId}`, 20, 86400_000);
  const cents = Math.round(num(b, 'amount', 1, TIP_MAX_EUR) * 2) * 50; // auf 0,50 € gerundet
  const p = provider();
  const { ref } = p.authorize(orderId, cents); // scheitert der Anbieter (503), wird nichts gespeichert
  p.capture(ref);
  run(`INSERT INTO order_tips (id, order_id, customer_id, driver_id, amount_cents, provider, provider_ref, test, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    id('tip'), orderId, userId, o!.driver_id, cents, p.name, ref, p.test ? 1 : 0, now());
  run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, `Trinkgeld ${money(cents)} (100 % an den Kurier)`, now());
  const to = rideDriverId(o!) ?? o!.driver_id;
  notify(to, { orderId, type: 'tip', title: `${money(cents)} Trinkgeld für dich`, body: `Für „${o!.title}“ – geht vollständig an dich.`, link: { screen: 'driver/earnings' } });
  return tipOf(orderId);
}

export function registerTipRoutes(app: FastifyInstance) {
  app.post('/api/orders/:oid/tip', async req => {
    const a = requireAuth(req, 'customer');
    const tip = giveTip(a.userId, (req.params as any).oid, (req.body ?? {}) as Record<string, any>);
    const o = one('SELECT driver_id FROM orders WHERE id = ?', (req.params as any).oid); if (o?.driver_id) refreshProvider(o.driver_id);
    return { tip };
  });
}
