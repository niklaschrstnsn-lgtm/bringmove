/* Marktplatz: Zahlung über BringMove (Plattformzahlung) – vorerst NUR im Testmodus.
 *
 * Ablauf:
 *   1. Verkäufer nimmt die Kaufanfrage an → Käufer bezahlt (Artikel + 5 % Servicegebühr, mind. 0,50 €).
 *      Testanbieter: vormerken + sofort einziehen; das Geld wird für den Verkäufer ZURÜCKGEHALTEN.
 *   2. Käufer bestätigt den Erhalt (bzw. Zustellung durch BringMove, oder 3 Tage ohne Einspruch nach der
 *      Übergabe) → Auszahlung an den Verkäufer wird FREIGEGEBEN (voller Artikelpreis).
 *   3. Storno vor der Übergabe, abgelaufene Reservierung oder Team-Entscheidung „stornieren“ → ERSTATTUNG.
 * Positionen stehen in `payment_lines` (Artikel, Servicegebühr). Der Transport hat seine eigene Zahlung
 * (payments.ts, bei Annahme des Fahrerangebots) und erscheint in der Zahlungsübersicht des Kaufs als weitere Position.
 * Mit dem echten Anbieter (Stripe Connect) wird daraus eine gemeinsame Zahlung mit getrennter Auszahlung –
 * bis dahin fließt KEIN Geld; überall steht „Testzahlung“. */
import { all, one, run, id, now, type Row } from './db.ts';
import { fail } from './domain.ts';
import { provider, paymentOut } from './payments.ts';
import { marketFeeCents, MARKET_FEE_PERCENT } from './pricing.ts';
import { payoutState, payoutLabel, payeeOf } from './sellerpay.ts';

export type MarketPayStatus = 'captured' | 'refunded';
export type PayoutStatus = 'held' | 'released' | 'refunded';

const latest = (pid: string) => one('SELECT * FROM market_payments WHERE purchase_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', pid);
export const feeFor = marketFeeCents;

/** Käufer bezahlt einen angenommenen Kauf (Plattformzahlung) */
export function payPurchase(p: Row) {
  if (latest(p.id)?.status === 'captured') fail(409, 'paid', 'Dieser Kauf ist schon bezahlt.');
  const fee = p.fee_cents || feeFor(p.price_cents), total = p.price_cents + fee;
  const prov = provider();
  const { ref } = prov.authorize(p.id, total);
  prov.capture(ref);
  const payId = id('mp'), t = now();
  run(`INSERT INTO market_payments (id, purchase_id, buyer_id, seller_id, amount_cents, status, payout_status, provider, provider_ref, test, created_at, updated_at, captured_at)
       VALUES (?,?,?,?,?, 'captured', 'held', ?, ?, ?, ?, ?, ?)`, payId, p.id, p.buyer_id, p.seller_id, total, prov.name, ref, prov.test ? 1 : 0, t, t, t);
  run('INSERT INTO payment_lines (payment_id, kind, label, amount_cents) VALUES (?,?,?,?)', payId, 'item', 'Artikel', p.price_cents);
  run('INSERT INTO payment_lines (payment_id, kind, label, amount_cents) VALUES (?,?,?,?)', payId, 'buyer_fee', `Servicegebühr (${MARKET_FEE_PERCENT} %, mind. 0,50 €)`, fee);
  run('UPDATE purchases SET paid_at = ?, fee_cents = ? WHERE id = ?', t, fee, p.id);
  return { total, fee, test: prov.test };
}
/** Kauf abgeschlossen → Auszahlung an den Verkäufer freigeben (Überweisung: sellerpay.ts `payOut`). Gibt die Zahlungs-ID zurück. */
export function releasePayout(pid: string): string | false {
  const pay = latest(pid);
  if (!pay || pay.status !== 'captured' || pay.payout_status !== 'held') return false;
  run(`UPDATE market_payments SET payout_status = 'released', payout_released_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
  return pay.id as string;
}
/** Storno/Team-Entscheidung → komplette Erstattung an den Käufer */
export function refundPurchase(pid: string) {
  const pay = latest(pid);
  if (!pay || pay.status !== 'captured' || pay.payout_status === 'released') return 0;
  provider().refund(pay.provider_ref, pay.amount_cents);
  run(`UPDATE market_payments SET status = 'refunded', payout_status = 'refunded', refunded_at = ?, updated_at = ? WHERE id = ?`, now(), now(), pay.id);
  return pay.amount_cents as number;
}
/** Streitfall: Teil des Artikelpreises an den Käufer zurück (Käufer behält den Artikel). Der Verkäufer erhält entsprechend weniger,
 *  die Servicegebühr bleibt. Danach wird der Kauf abgeschlossen (completePurchase). */
export function partialRefund(pid: string, cents: number) {
  const pay = latest(pid);
  if (!pay || pay.status !== 'captured' || pay.payout_status !== 'held') fail(409, 'state', 'Teilerstattung geht nur bei einer bezahlten, noch nicht ausgezahlten Plattformzahlung.');
  const item = one(`SELECT amount_cents FROM payment_lines WHERE payment_id = ? AND kind = 'item'`, pay!.id)!.amount_cents as number;
  if (!Number.isInteger(cents) || cents <= 0 || cents >= item) fail(400, 'validation', `Die Teilerstattung muss zwischen 0,01 € und ${(item / 100 - 0.01).toFixed(2).replace('.', ',')} € liegen. Für alles: „Stornieren“.`);
  provider().refund(pay!.provider_ref, cents);
  run('INSERT INTO payment_lines (payment_id, kind, label, amount_cents) VALUES (?,?,?,?)', pay!.id, 'partial_refund', 'Teilerstattung (Entscheidung BringMove-Team)', -cents);
  run('UPDATE market_payments SET updated_at = ? WHERE id = ?', now(), pay!.id);
  run('UPDATE purchases SET partial_refund_cents = ? WHERE id = ?', cents, pid);
  return cents;
}
export const isPaid = (pid: string) => latest(pid)?.status === 'captured';

/** Zahlungsübersicht für Käufer/Verkäufer/Konsole */
export function marketPaymentOut(p: Row, viewer: 'buyer' | 'seller' | 'staff') {
  if (p.payment_mode !== 'platform') return null;
  const pay = latest(p.id), fee = p.fee_cents || feeFor(p.price_cents);
  const lines: { kind: string; label: string; amount: number; status?: string }[] = pay
    ? all('SELECT kind, label, amount_cents FROM payment_lines WHERE payment_id = ? ORDER BY rowid', pay.id).map(l => ({ kind: l.kind, label: l.label, amount: l.amount_cents / 100 }))
    : [{ kind: 'item', label: 'Artikel', amount: p.price_cents / 100 }, { kind: 'buyer_fee', label: `Servicegebühr (${MARKET_FEE_PERCENT} %, mind. 0,50 €)`, amount: fee / 100 }];
  // Transport (eigene Zahlung beim Fahrerangebot) als weitere Position
  if (viewer !== 'seller' && p.transport_order_id) {
    const t = paymentOut(p.transport_order_id);
    if (t) lines.push({ kind: 'transport', label: 'Transport mit BringMove', amount: t.amount, status: t.label });
  }
  const base = { test: pay ? !!pay.test : provider().test, status: pay ? (pay.status as MarketPayStatus) : null, paidAt: pay?.captured_at ?? null, refundedAt: pay?.refunded_at ?? null };
  if (viewer === 'seller') {
    const acc = payeeOf(p.seller_id);
    return { ...base, lines: lines.filter(l => l.kind === 'item' || l.kind === 'partial_refund'), payout: { amount: (p.price_cents - (p.partial_refund_cents ?? 0)) / 100, status: pay ? payoutState(pay) : null,
      label: pay ? payoutLabel(pay) : 'Wartet auf Zahlung des Käufers', releasedAt: pay?.payout_released_at ?? null, paidOutAt: pay?.paid_out_at ?? null,
      account: acc?.status === 'active' ? acc.iban_masked as string : null } };
  }
  return { ...base, lines, total: lines.reduce((s, l) => s + l.amount, 0), itemTotal: (p.price_cents + fee) / 100,
    payout: viewer === 'staff' && pay ? { status: payoutState(pay), label: payoutLabel(pay), paidOutAt: pay.paid_out_at ?? null } : undefined };
}
