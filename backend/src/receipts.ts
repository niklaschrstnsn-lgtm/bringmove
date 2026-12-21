/* Auftragsbelege für Kunden und Fahrer/Unternehmen.
 * Ein Beleg fasst die abgeschlossene Leistung zusammen (Preis, Provision, Auszahlungsbetrag).
 * Er ist bewusst KEINE Rechnung im steuerlichen Sinn – Rechnungen kommen erst mit Rechtsform und Zahlungsanbieter (HUMAN_TASKS H-01, H-07). */
import type { FastifyInstance } from 'fastify';
import { one } from './db.ts';
import { fail } from './domain.ts';
import { requireAuth } from './auth.ts';
import { config } from './config.ts';
import { companyOut } from './company.ts';
import { paymentOut } from './payments.ts';
import { orderCustomerCents, isDirect } from './pricing.ts';
import { orderMoney } from './refunds.ts';
import { feePercentOf } from './payouts.ts';
import { tipOf } from './tips.ts';

const name = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? `${u.first_name} ${u.last_name}` : '–'; };

export function receipt(orderId: string, userId: string) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || (o.customer_id !== userId && o.driver_id !== userId)) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o!.status !== 'delivered') fail(409, 'not_delivered', 'Einen Beleg gibt es erst nach der Zustellung.');
  const role = o!.customer_id === userId ? 'customer' : 'provider';
  const price = o!.price_cents / 100; // Fahrerpreis
  const service = (o!.service_cents ?? 0) / 100;
  const fee = (o!.fee_cents ?? Math.round(o!.price_cents * feePercentOf(o!) / 100)) / 100;
  const direct = isDirect(o!); // Lieferpreis direkt an den Kurier, über BringMove nur die Servicegebühr
  const company = companyOut(o!.driver_id);
  // Erstattungen (refunds.ts): Originalwerte bleiben, der aktuelle Stand steht daneben
  const m = orderMoney(o!);
  const refundLines = m.refunds.map(r => ({ at: r.at, amount: r.amount, liability: r.liabilityLabel, claim: r.claim ? { status: r.claim.statusLabel, amount: r.claim.amount } : null }));
  const year = new Date(o!.delivered_at).getFullYear();
  return {
    number: `BM-${year}-${String(o!.id).replace(/^o_/, '').slice(0, 8).toUpperCase()}`,
    role, orderId: o!.id, deliveredAt: o!.delivered_at, confirmedAt: o!.confirmed_at,
    service: { title: o!.title, category: o!.category, size: o!.size, helpers: o!.helpers ?? 0, date: o!.win_date, slot: o!.win_slot, from: o!.pickup_district, to: o!.drop_district },
    customer: { name: name(o!.customer_id) },
    provider: { name: company?.name ?? name(o!.driver_id), company: company ? { legalForm: company.legalForm, address: [company.street, [company.zip, company.city].filter(Boolean).join(' ')].filter(Boolean).join(', '), vatId: company.vatId } : null },
    // Kunde: Endpreis inkl. Servicepauschale; Anbieter: sein Preis
    price: role === 'customer' ? orderCustomerCents(o!)! / 100 : price,
    ...(role === 'customer' && service > 0 ? { serviceFee: service } : {}),
    // Kunden sehen nur ihren Preis; Provision und Auszahlungsbetrag nur der Anbieter
    settlement: direct ? 'direct' : 'platform', deliveryPrice: price,
    ...(role === 'provider' && !direct ? { fee, feePercent: feePercentOf(o!), net: Math.round((price - fee) * 100) / 100 } : {}),
    // Trinkgeld: freiwillig, 100 % an den Kurier, nicht Teil des Preises
    tip: tipOf(o!.id)?.amount ?? null,
    payment: role === 'customer' ? (() => { const p = paymentOut(o!.id); return p && p.status === 'captured' && m.refundedCents > 0 ? { ...p, label: 'Teilweise erstattet' } : p; })() : null,
    ...(m.refunds.length ? {
      refunds: refundLines,
      refunded: m.refundedCents / 100,
      ...(role === 'customer' ? { paidNet: ((m.paidCents ?? 0) - m.refundedCents) / 100 } : {
        // Anbieter: Provision und Verdienst nach Erstattungen; „in Prüfung“ = noch nicht entschiedene Rückforderung
        current: { fee: m.feeNetCents / 100, net: m.earningNetCents / 100, inReview: m.earningInReviewCents / 100 },
      }),
    } : {}),
    note: direct
      ? (role === 'customer' ? 'Der Vertrag über die Lieferung besteht direkt zwischen dir und dem genannten Kurier; den Lieferpreis hast du direkt mit ihm abgerechnet. BringMove hat nur den Kontakt vermittelt und dafür die Servicegebühr erhalten. Dieser Beleg ist keine Rechnung.'
        : 'Den Lieferpreis hast du direkt mit dem Auftraggeber abgerechnet. BringMove hat nur den Kontakt vermittelt und behält davon nichts ein. Dieser Beleg ist keine Rechnung.')
      : role === 'customer'
      ? 'Leistung vermittelt über BringMove. Vertragspartner für den Transport ist der genannte Anbieter. Dieser Beleg ist keine Rechnung.'
      : 'Die Vermittlungsprovision wird mit deinem Verdienst verrechnet. Dieser Beleg ist keine Rechnung.',
  };
}

export function registerReceiptRoutes(app: FastifyInstance) {
  app.get('/api/orders/:oid/receipt', async req => receipt((req.params as any).oid, requireAuth(req).userId));
}
