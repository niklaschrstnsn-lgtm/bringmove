/* Jahressummen je Anbieter (Plattformen-Steuertransparenzgesetz, PStTG).
 *
 * Je Kurier/Unternehmen und Kalenderjahr (Berliner Zeit, Datum der Übergabe): Anzahl der abgeschlossenen Aufträge, Umsatzsumme
 * (Lieferpreise nach Erstattungen, vor Provision), einbehaltene Provision und Trinkgeld. Die Werte werden immer komplett aus den
 * Aufträgen berechnet und überschrieben – doppelte Ereignisse können sie nicht verfälschen.
 *
 * WICHTIG: Die Schwelle „30 Vorgänge oder 2.000 €“ steht im Gesetz bei der Ausnahme für den Verkauf von WAREN. Transport ist eine
 * persönliche Dienstleistung; ob dafür überhaupt eine Schwelle gilt, muss die Steuerberatung klären. Deshalb werden ALLE Anbieter
 * erfasst und die Schwelle nur angezeigt – nie als „nicht meldepflichtig“ gewertet. Gemeldet wird hier nichts automatisch.
 * Im Live-Betrieb zählen nur echte Zahlungen (über BringMove oder direkt an den Kurier), sonst (Demo, Tests) auch Testzahlungen. */
import { all, one, run, now } from './db.ts';
import { config } from './config.ts';
import { berlinDate } from './domain.ts';
import { orderMoney } from './refunds.ts';
import { paymentBasis } from './payments.ts';
import { raiseHint } from './hints.ts';

export const PSTTG_COUNT = 30, PSTTG_REVENUE_CENTS = 2000_00;
const yearOf = (ts: number) => Number(berlinDate(ts).slice(0, 4));

/** Abgeschlossene Aufträge eines Anbieters mit den Beträgen nach Erstattungen (im Live-Betrieb nur echte Zahlungen) */
function deliveries(uid: string) {
  return all(`SELECT o.*, (SELECT amount_cents FROM order_tips t WHERE t.order_id = o.id${config.blockTestPayouts ? ' AND t.test = 0' : ''}) tip
      FROM orders o WHERE o.driver_id = ? AND o.status = 'delivered' AND o.delivered_at IS NOT NULL AND o.price_cents IS NOT NULL`, uid)
    // direkt bezahlte Aufträge zählen mit: Der vereinbarte Preis ist echt und BringMove bekannt
    .filter(o => !config.blockTestPayouts || ['echt', 'direkt'].includes(paymentBasis(o.id).basis))
    .map(o => {
      const refunded = one('SELECT COALESCE(SUM(price_part_cents), 0) c FROM order_refunds WHERE order_id = ?', o.id)!.c as number;
      return { at: o.delivered_at as number, revenue: Math.max(0, o.price_cents - refunded), fee: orderMoney(o).feeNetCents ?? 0, tip: (o.tip ?? 0) as number };
    })
    // erledigte Arbeiten als Helfer (services.ts), immer direkt bezahlt und ohne Gebühr
    .concat(all(`SELECT done_at, price_cents FROM service_jobs WHERE provider_id = ? AND status = 'done'`, uid).map(j => ({ at: j.done_at as number, revenue: j.price_cents as number, fee: 0, tip: 0 })));
}
export function refreshProvider(uid: string) {
  const sums = new Map<number, { n: number; revenue: number; fee: number; tip: number }>();
  for (const o of deliveries(uid)) {
    const y = yearOf(o.at), s = sums.get(y) ?? { n: 0, revenue: 0, fee: 0, tip: 0 };
    s.n++; s.revenue += o.revenue; s.fee += o.fee; s.tip += o.tip;
    sums.set(y, s);
  }
  run('DELETE FROM provider_year_totals WHERE user_id = ?', uid);
  for (const [y, s] of sums) run('INSERT INTO provider_year_totals (user_id, year, transactions, revenue_cents, fee_cents, tip_cents, updated_at) VALUES (?,?,?,?,?,?,?)', uid, y, s.n, s.revenue, s.fee, s.tip, now());
  raiseHint(uid);
}
/** Rollierend: die letzten 12 Monate (zusätzlich zum Kalenderjahr, das für Meldungen zählt) */
export function rollingTotals(uid: string, t = now()) {
  const d = new Date(t); d.setUTCFullYear(d.getUTCFullYear() - 1);
  const l = deliveries(uid).filter(o => o.at > d.getTime());
  return { transactions: l.length, revenue: l.reduce((s, o) => s + o.revenue, 0) / 100 };
}
/** Täglicher Abgleich (Hintergrundaufgabe): fängt Erstattungen und Altbestand ein */
export function refreshAllProviders() {
  const ids = all(`SELECT DISTINCT driver_id id FROM orders WHERE status = 'delivered' AND driver_id IS NOT NULL UNION SELECT provider_id FROM service_jobs WHERE status = 'done'`);
  for (const r of ids) refreshProvider(r.id);
  return { providers: ids.length };
}

const out = (r: Record<string, any>) => ({ year: r.year, transactions: r.transactions, revenue: r.revenue_cents / 100, fee: r.fee_cents / 100, tips: r.tip_cents / 100,
  threshold: r.transactions >= PSTTG_COUNT || r.revenue_cents >= PSTTG_REVENUE_CENTS });
export function yearTotals(uid: string) { return all('SELECT * FROM provider_year_totals WHERE user_id = ? ORDER BY year DESC', uid).map(out); }
export function yearReport(year: number) {
  refreshAllProviders();
  return { year, thresholdCount: PSTTG_COUNT, thresholdRevenue: PSTTG_REVENUE_CENTS / 100,
    providers: all(`SELECT t.*, u.first_name, u.last_name, c.name company FROM provider_year_totals t JOIN users u ON u.id = t.user_id LEFT JOIN companies c ON c.user_id = t.user_id
      WHERE t.year = ? ORDER BY t.revenue_cents DESC`, year).map(r => ({ id: r.user_id, name: r.company ?? `${r.first_name} ${r.last_name}`, ...out(r), rolling: rollingTotals(r.user_id) })) };
}
