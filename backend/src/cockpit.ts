/* Cockpit für den Inhaber (Konsole #/cockpit, fürs Handy gebaut): alles Wichtige auf einen Blick –
 * Umsatz und Aufträge heute/7 Tage, was gerade läuft, was auf dich wartet, letzte Ereignisse, Servicegebiete.
 * Nur lesend; Steuern läuft über die bestehenden Konsolen-Aktionen (Gebiete, Prüfungen, Aufgaben). Recht `stats.read`. */
import type { FastifyInstance } from 'fastify';
import { all, one, now } from './db.ts';
import { berlinDate, money, place } from './domain.ts';
import { config } from './config.ts';
import { requireStaff, permissionsOf } from './staff.ts';
import { serviceAreas } from './serviceareas.ts';
import { orderMoney, refundStats } from './refunds.ts';

/** Mitternacht in Berlin (heute) als Zeitstempel */
export function berlinMidnight(ts = now()) {
  const day = berlinDate(ts);
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', timeZoneName: 'shortOffset' }).formatToParts(new Date(day + 'T12:00:00Z')).find(p => p.type === 'timeZoneName')?.value.replace('GMT', '') || '+1';
  return Date.parse(`${day}T00:00:00Z`) - (parseInt(off, 10) || 0) * 3600_000;
}

const n = (sql: string, ...p: any[]) => (one(sql, ...p)?.n as number) ?? 0;
const short = (u: { first_name?: string; last_name?: string } | undefined) => u ? `${u.first_name ?? ''} ${(u.last_name ?? '').charAt(0)}.`.trim() : 'Jemand';

function period(since: number) {
  // Nach Erstattungen (refunds.ts): Umsatz minus erstattete Beträge, Einnahme = Provision netto + Pauschale netto − selbst getragene Erstattungen
  const d = { n: 0, gmv: 0, earn: 0 };
  for (const o of all(`SELECT id, price_cents, service_cents, fee_cents, driver_earning_cents FROM orders WHERE status = 'delivered' AND delivered_at >= ?`, since)) {
    const m = orderMoney(o);
    d.n++; d.gmv += (o.price_cents ?? 0) + (o.service_cents ?? 0) - m.refundedCents; d.earn += m.platformNetCents;
  }
  const marketFees = n(`SELECT COALESCE(SUM(fee_cents), 0) n FROM purchases WHERE paid_at >= ? AND status != 'cancelled'`, since);
  const promotions = n(`SELECT COALESCE(SUM(amount_cents), 0) n FROM item_promotions WHERE created_at >= ? AND status != 'refunded'`, since);
  // Bezahlte Laden-Abos (ohne Testzahlungen)
  const plans = n(`SELECT COALESCE(SUM(amount_cents), 0) n FROM shop_plan_payments WHERE created_at >= ? AND test = 0`, since);
  return {
    requests: n('SELECT COUNT(*) n FROM orders WHERE created_at >= ?', since),
    delivered: d.n as number, gmvCents: d.gmv as number,
    cancelled: n(`SELECT COUNT(*) n FROM orders WHERE status = 'cancelled' AND cancelled_at >= ?`, since),
    earningsCents: (d.earn as number) + marketFees + promotions + plans, planCents: plans, marketFeeCents: marketFees, promotionCents: promotions,
    refundCents: Math.round(refundStats(since).amount * 100),
    newCustomers: n(`SELECT COUNT(*) n FROM users WHERE role = 'customer' AND id NOT IN (SELECT user_id FROM shop_accounts) AND created_at >= ?`, since),
    newDrivers: n(`SELECT COUNT(*) n FROM users WHERE role = 'driver' AND created_at >= ?`, since),
    purchases: n('SELECT COUNT(*) n FROM purchases WHERE created_at >= ?', since),
    newItems: n('SELECT COUNT(*) n FROM items WHERE created_at >= ?', since),
  };
}

type Ev = { at: number; icon: string; text: string; href: string };
function feed(limit = 25): Ev[] {
  const users = new Map<string, any>();
  const u = (id: string) => { if (!users.has(id)) users.set(id, one('SELECT first_name, last_name FROM users WHERE id = ?', id)); return users.get(id); };
  const ev: Ev[] = [];
  for (const o of all('SELECT id, title, pickup_zip, created_at FROM orders ORDER BY created_at DESC LIMIT ?', limit))
    ev.push({ at: o.created_at, icon: '📦', text: `Neue Anfrage: ${o.title} (${place(o.pickup_zip)?.name ?? o.pickup_zip})`, href: '#/orders/' + o.id });
  for (const o of all(`SELECT id, title, confirmed_at FROM orders WHERE confirmed_at IS NOT NULL ORDER BY confirmed_at DESC LIMIT ?`, limit))
    ev.push({ at: o.confirmed_at, icon: '🤝', text: `Gebucht: ${o.title}`, href: '#/orders/' + o.id });
  for (const o of all(`SELECT id, title, delivered_at, price_cents, service_cents FROM orders WHERE status = 'delivered' ORDER BY delivered_at DESC LIMIT ?`, limit))
    ev.push({ at: o.delivered_at, icon: '✅', text: `Zugestellt: ${o.title} · ${money((o.price_cents ?? 0) + (o.service_cents ?? 0))}`, href: '#/orders/' + o.id });
  for (const o of all(`SELECT id, title, cancelled_at FROM orders WHERE status = 'cancelled' ORDER BY cancelled_at DESC LIMIT ?`, limit))
    ev.push({ at: o.cancelled_at, icon: '✖️', text: `Storniert: ${o.title}`, href: '#/orders/' + o.id });
  for (const x of all(`SELECT id, role, first_name, last_name, created_at FROM users WHERE role IN ('customer','driver') ORDER BY created_at DESC LIMIT ?`, limit))
    ev.push({ at: x.created_at, icon: x.role === 'driver' ? '🚐' : '👋', text: `${x.role === 'driver' ? 'Neuer Kurier' : 'Neuer Kunde'}: ${short(x)}`, href: '#/users/' + x.id });
  for (const p of all(`SELECT p.id, p.price_cents, p.created_at, i.title FROM purchases p JOIN items i ON i.id = p.item_id ORDER BY p.created_at DESC LIMIT ?`, limit))
    ev.push({ at: p.created_at, icon: '🛒', text: `Kaufanfrage: ${p.title} · ${money(p.price_cents)}`, href: '#/market' });
  for (const i of all(`SELECT id, title, created_at FROM items ORDER BY created_at DESC LIMIT ?`, limit))
    ev.push({ at: i.created_at, icon: '🏷️', text: `Neues Inserat: ${i.title}`, href: '#/market' });
  for (const c of all(`SELECT id, type, user_id, created_at FROM cases ORDER BY created_at DESC LIMIT ?`, limit))
    ev.push({ at: c.created_at, icon: '🆘', text: `Support-Fall ${c.id}: ${c.type} (${short(u(c.user_id))})`, href: '#/tickets/' + c.id });
  return ev.filter(e => e.at).sort((a, b) => b.at - a.at).slice(0, limit);
}

export function cockpit(perms: string[], userId: string | null = null) {
  const t = now(), today = berlinMidnight(t);
  const todo = [
    { label: 'Kuriere warten auf Prüfung', n: n(`SELECT COUNT(*) n FROM drivers WHERE verification = 'pending'`), href: '#/verify', perm: 'drivers.read' },
    { label: 'Selfies in Prüfung', n: n(`SELECT COUNT(*) n FROM drivers WHERE selfie_status = 'checking'`), href: '#/verify', perm: 'drivers.read' },
    { label: 'Identitäten zu prüfen', n: n(`SELECT COUNT(*) n FROM users WHERE identity_status = 'pending' AND deleted_at IS NULL`), href: '#/verify', perm: 'drivers.read' },
    { label: 'Neue Support-Fälle', n: n('SELECT COUNT(*) n FROM cases WHERE step = 0'), href: '#/tickets', perm: 'tickets.read' },
    { label: 'Kunde hat geantwortet', n: n('SELECT COUNT(*) n FROM cases WHERE step = 3'), href: '#/tickets', perm: 'tickets.read' },
    { label: 'Inserate in Prüfung', n: n(`SELECT COUNT(*) n FROM items WHERE status = 'review' AND deleted_at IS NULL`), href: '#/market/review', perm: 'market.read' },
    { label: 'Händler in Prüfung', n: n(`SELECT COUNT(*) n FROM business_sellers WHERE status = 'pending'`), href: '#/market/business', perm: 'market.read' },
    { label: 'Webseiten von Geschäften in Prüfung', n: n('SELECT COUNT(*) n FROM local_sites WHERE review IS NOT NULL'), href: '#/market/sites', perm: 'market.read' },
    { label: 'Anzeigen von Geschäften zu prüfen', n: n(`SELECT COUNT(*) n FROM business_ads WHERE status = 'review'`), href: '#/market/ads', perm: 'market.read' },
    { label: 'Anzeigen: Zahlung offen', n: n(`SELECT COUNT(*) n FROM business_ads WHERE status = 'accepted'`), href: '#/market/ads', perm: 'market.business' },
    { label: 'Offene Meldungen', n: n(`SELECT COUNT(*) n FROM reports WHERE status = 'open'`), href: '#/market', perm: 'market.read' },
    { label: 'Streitfälle im Marktplatz', n: n(`SELECT COUNT(*) n FROM purchases WHERE status = 'disputed'`), href: '#/market/disputes', perm: 'market.read' },
    { label: 'Laden-Abos: Zahlung offen', n: n(`SELECT COUNT(*) n FROM shop_plan_orders WHERE status = 'open'`), href: '#/market/shops', perm: 'market.business' },
    { label: 'Auszahlungen beantragt', n: n(`SELECT COUNT(*) n FROM payouts WHERE status = 'requested'`), href: '#/payouts', perm: 'payouts.manage' },
    // Hintergrundaufgaben, deren letzter Lauf gescheitert ist (z. B. Datensicherung, Fristen) – Details unter Statistik → Betrieb
    { label: 'Hintergrundaufgaben mit Fehler', n: n('SELECT COUNT(*) n FROM job_runs WHERE last_error IS NOT NULL'), href: '#/stats', perm: 'stats.read' },
    // eigener Zugang ohne Zwei-Faktor-Anmeldung (nicht beim Admin-Schlüssel)
    { label: 'Anmeldung mit Fingerabdruck einrichten', n: userId && !one('SELECT 1 FROM staff_passkeys WHERE user_id = ?', userId) ? 1 : 0, href: '#/konto', perm: 'stats.read', hint: true },
    { label: 'Zwei-Faktor-Anmeldung für deinen Zugang einschalten', n: userId && !one('SELECT totp_enabled_at FROM users WHERE id = ?', userId)?.totp_enabled_at ? 1 : 0, href: '#/konto', perm: 'stats.read', hint: true },
    { label: 'Anfragen ohne Angebot seit über 2 Std.', n: n(`SELECT COUNT(*) n FROM orders o WHERE status = 'open' AND created_at < ? AND NOT EXISTS (SELECT 1 FROM offers f WHERE f.order_id = o.id)`, t - 2 * 3600_000), href: '#/orders', perm: 'orders.read' },
    // Transport-Erstattungen (refunds.ts): Rückforderungen brauchen immer eine menschliche Entscheidung
    { label: 'Rückforderungen in Prüfung / mit Widerspruch', n: n(`SELECT COUNT(*) n FROM driver_claims WHERE status IN ('review','disputed')`), href: '#/claims', perm: 'payouts.manage' },
    { label: 'Bestätigte Rückforderungen seit über 14 Tagen offen', n: n(`SELECT COUNT(*) n FROM driver_claims WHERE status = 'confirmed' AND decided_at < ?`, t - 14 * 86400_000), href: '#/claims', perm: 'payouts.manage' },
    { label: 'Erstattungen mit ungeklärter Verantwortung', n: n(`SELECT COUNT(*) n FROM order_refunds WHERE liability = 'unclear'`), href: '#/claims', perm: 'payouts.manage' },
    { label: 'Altfälle: Erstattung vor der Korrektur prüfen', n: n(`SELECT COUNT(*) n FROM order_refunds WHERE liability = 'legacy'`), href: '#/claims', perm: 'payouts.manage' },
  ].filter(x => x.n > 0 && perms.includes(x.perm)).map(({ perm: _p, ...x }) => x);
  return {
    at: t,
    today: period(today),
    week: period(t - 7 * 86400_000),
    live: {
      driversOnline: n('SELECT COUNT(*) n FROM drivers WHERE online = 1'),
      openRequests: n(`SELECT COUNT(*) n FROM orders WHERE status = 'open'`),
      activeRides: n(`SELECT COUNT(*) n FROM orders WHERE status IN ('at_pickup','in_transit','at_dropoff')`),
      ridesToday: n(`SELECT COUNT(*) n FROM orders WHERE status IN ('confirmed','at_pickup','in_transit','at_dropoff') AND win_date = ?`, berlinDate(t)),
      activeItems: n(`SELECT COUNT(*) n FROM items WHERE status = 'active' AND deleted_at IS NULL AND expires_at > ?`, t),
    },
    direct: config.directPay,
    totals: {
      customers: n(`SELECT COUNT(*) n FROM users WHERE role = 'customer' AND id NOT IN (SELECT user_id FROM shop_accounts) AND deleted_at IS NULL`),
      drivers: n(`SELECT COUNT(*) n FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.verification = 'verified' AND u.deleted_at IS NULL`),
      waitlist: n('SELECT COUNT(*) n FROM waitlist'),
    },
    todo,
    feed: feed(),
    areas: serviceAreas().map(a => ({ id: a.id, name: a.name, active: a.active, zipCount: a.zipCount })),
  };
}

export function registerCockpit(app: FastifyInstance) {
  app.get('/api/staff/cockpit', async req => { const s = requireStaff(req, 'stats.read'); return cockpit(permissionsOf(s.role), s.userId ?? null); });
}
