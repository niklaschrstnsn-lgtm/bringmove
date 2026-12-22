/* Freiwilliges Kurier-Abo – NUR VORBEREITET (Eigentümer 21.12.2026). Es gibt keinen Abschluss, keinen Preis und keine Abbuchung.
 * Feste Regeln für später: freiwillig, keine Pflichtschichten, keine Nachteile beim Ablehnen; wer kein Abo hat, sieht dieselben
 * Aufträge in derselben Reihenfolge. Deshalb darf nichts in orders.ts (Auftragsmarkt, Meldungen, Angebote) dieses Modul lesen.
 * Öffnen nur per Codeänderung mit Freigabe des Eigentümers, nach anwaltlicher Prüfung (Kündigungsknopf § 312k BGB, Widerruf) und
 * mit angeschlossener Zahlung. */
import type { FastifyInstance } from 'fastify';
import { one } from './db.ts';
import { fail } from './domain.ts';
import { requireAuth } from './auth.ts';
import type { Mode } from './modes.ts';

export const courierSubscription = { open: false };
export const SUBSCRIPTION_PLANS: { id: string; label: string; modes: Mode[]; priceCents: number | null }[] = [
  { id: 'car', label: 'Auto', modes: ['car'], priceCents: null },
  { id: 'bike', label: 'Fahrrad & Lastenrad', modes: ['bike', 'cargobike'], priceCents: null },
  { id: 'foot', label: 'Zu Fuß', modes: ['foot'], priceCents: null },
];

export function registerSubscriptionRoutes(app: FastifyInstance) {
  app.get('/api/driver/subscription', async req => {
    const a = requireAuth(req, 'driver');
    const s = one(`SELECT plan, status, started_at, ends_at FROM courier_subscriptions WHERE user_id = ? AND status != 'ended' ORDER BY started_at DESC LIMIT 1`, a.userId);
    return { open: courierSubscription.open, plans: SUBSCRIPTION_PLANS.map(p => ({ id: p.id, label: p.label, price: p.priceCents == null ? null : p.priceCents / 100 })),
      current: s ? { plan: s.plan, status: s.status, startedAt: s.started_at, endsAt: s.ends_at } : null };
  });
  app.post('/api/driver/subscription', async req => { requireAuth(req, 'driver'); fail(409, 'subscription_closed', 'Das Kurier-Abo gibt es noch nicht. Du kannst BringMove ohne Abo vollständig nutzen.'); });
}
