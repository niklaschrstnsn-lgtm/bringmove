/* Laden-Abos per Überweisung (Eigentümer 24.12.2026), solange kein Zahlungsdienst angeschlossen ist.
 *
 * Ablauf: Laden bestellt in der App → bekommt Bankverbindung, Betrag und Verwendungszweck → das Team sieht den Geldeingang auf dem Konto und
 * bestätigt ihn in der Konsole → erst dann läuft das Abo und die Rechnung (bezahlt, mit fortlaufender Nummer) steht in der App.
 *  - Es wird nie etwas abgebucht und nichts verlängert sich von selbst: Vor dem Ende kommt eine Erinnerung, ohne neue Zahlung geht es mit Kostenlos weiter.
 *  - Je Laden gibt es höchstens eine offene Bestellung; eine neue ersetzt die alte. Nach 14 Tagen ohne Zahlung verfällt sie.
 *  - Eine Rechnungsnummer entsteht erst mit der Zahlung. So bleiben die Nummern lückenlos und nicht bezahlte Bestellungen brauchen keine Storno-Rechnung.
 *  - Bankverbindung und Steuerangaben kommen nur aus der Umgebung (config.invoice). Fehlt etwas, ist die Bestellung geschlossen.
 * Form und Steuerangaben der Rechnung vor dem Start mit der Steuerberatung prüfen. */
import { randomInt } from 'node:crypto';
import { all, one, run, id, now, type Row } from './db.ts';
import { config } from './config.ts';
import { berlinDate, fail } from './domain.ts';
import { validIban } from './payouts.ts';

const DAY = 86400_000;
export const PAY_DAYS = 14;
const vatRate = () => (config.invoice.vat === 'klein' ? 0 : Number(config.invoice.vat));
/** Sind alle Angaben für Überweisung und Rechnung da? */
export const invoiceReady = () => { const c = config.invoice, v = vatRate(); return !!(c.name && c.address && c.taxId && c.vat) && validIban(c.iban) && Number.isFinite(v) && v >= 0 && v < 100; };
/** Abos laufen über Überweisung (nur solange direkt bezahlt wird) */
export const viaTransfer = () => config.directPay && invoiceReady();

const ibanText = (s: string) => s.replace(/(.{4})/g, '$1 ').trim();
const label = (o: Row) => `BringMove ${o.plan === 'business' ? 'Business' : 'Plus'}, ${o.interval === 'year' ? 'ein Jahr' : 'ein Monat'}`;
export function orderOut(o: Row) {
  return { id: o.id as string, code: o.code as string, plan: o.plan as string, interval: o.interval as string, label: label(o), amount: o.amount_cents / 100, credit: o.credit_cents / 100, at: o.created_at as number, dueAt: o.due_at as number,
    pay: { name: config.invoice.name, iban: ibanText(config.invoice.iban) } };
}
export const openOrder = (sid: string) => one(`SELECT * FROM shop_plan_orders WHERE shop_id = ? AND status = 'open'`, sid);
const close = (oid: string, by: string | null) => run(`UPDATE shop_plan_orders SET status = 'cancelled', closed_at = ?, closed_by = ? WHERE id = ? AND status = 'open'`, now(), by, oid);

type Quote = { plan: string; interval: string; kind: string; amount: number; credit: number };
/** Bestellung anlegen; das Abo beginnt erst mit der Zahlung */
export function createOrder(s: Row, q: Quote) {
  const old = openOrder(s.id); if (old) close(old.id, s.owner_id);
  const oid = id('spo'), t = now();
  let code: string; // Verwendungszweck: kurz und ohne verwechselbare Zeichen
  do code = 'ABO-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(0, 32)]).join(''); while (one('SELECT 1 FROM shop_plan_orders WHERE code = ?', code));
  run(`INSERT INTO shop_plan_orders (id, code, shop_id, user_id, plan, interval, kind, amount_cents, credit_cents, status, created_at, due_at) VALUES (?,?,?,?,?,?,?,?,?,'open',?,?)`,
    oid, code, s.id, s.owner_id, q.plan, q.interval, q.kind, Math.round(q.amount * 100), Math.round(q.credit * 100), t, t + PAY_DAYS * DAY);
  return one('SELECT * FROM shop_plan_orders WHERE id = ?', oid)!;
}
export function cancelOrder(sid: string, by: string) { const o = openOrder(sid) ?? fail(404, 'not_found', 'Es gibt keine offene Bestellung.'); close(o!.id, by); }

export const payTo = () => ({ name: config.invoice.name, iban: ibanText(config.invoice.iban) });
/** Rechnung mit der nächsten freien Nummer, immer in einer Transaktion mit der Zahlung aufrufen. Abos und Anzeigen (bizads.ts) teilen sich
 *  einen Nummernkreis je Kalenderjahr, damit die Nummern lückenlos bleiben. Beträge in Cent hinein, in Euro heraus */
export function writeInvoice(x: { code: string; label: string; amount: number; credit: number; from: number; to: number; buyer: { name: string; address: string } }) {
  const t = now(), year = berlinDate(t).slice(0, 4), c = config.invoice, rate = vatRate();
  const last = one(`SELECT MAX(CAST(substr(invoice_no, 9) AS INTEGER)) n FROM (SELECT invoice_no FROM shop_plan_orders UNION ALL SELECT invoice_no FROM business_ads) WHERE invoice_no LIKE ?`, `RE-${year}-%`)?.n ?? 0;
  const net = rate ? Math.round(x.amount * 100 / (100 + rate)) : x.amount;
  return {
    number: `RE-${year}-${String(last + 1).padStart(4, '0')}`, at: t, paidAt: t, code: x.code, label: x.label, from: x.from, to: x.to, amount: x.amount / 100, credit: x.credit / 100, net: net / 100, vat: (x.amount - net) / 100, vatRate: rate,
    note: rate ? null : 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', seller: { name: c.name, address: c.address, taxId: c.taxId }, buyer: x.buyer,
  };
}

/** Zahlung ist da: Bestellung schließen und Rechnung schreiben (in der Transaktion von payPlanOrder, shopplans.ts) */
export function settleOrder(o: Row, by: string, from: number, to: number) {
  const t = now(), shop = one('SELECT name, street, zip, city FROM shops WHERE id = ?', o.shop_id), biz = one('SELECT * FROM business_sellers WHERE user_id = ?', o.user_id);
  const invoice = writeInvoice({ code: o.code, label: label(o), amount: o.amount_cents, credit: o.credit_cents, from, to,
    buyer: { name: (biz?.name ?? shop?.name ?? '') as string, address: [biz?.street ?? shop?.street, [biz?.zip ?? shop?.zip, biz?.city ?? shop?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') } }), no = invoice.number;
  const done = run(`UPDATE shop_plan_orders SET status = 'paid', closed_at = ?, closed_by = ?, invoice_no = ?, invoice = ? WHERE id = ? AND status = 'open'`, t, by, no, JSON.stringify(invoice), o.id);
  if (Number(done.changes) !== 1) fail(409, 'state', 'Diese Bestellung ist nicht mehr offen. Bitte neu laden.');
  return no;
}
/** Rechnungen eines Ladens, neueste zuerst */
export const invoicesOf = (sid: string) => all(`SELECT id, invoice FROM shop_plan_orders WHERE shop_id = ? AND status = 'paid' ORDER BY closed_at DESC, rowid DESC LIMIT 60`, sid).map(r => { const i = JSON.parse(r.invoice); return { id: r.id as string, number: i.number as string, label: i.label as string, at: i.at as number, amount: i.amount as number }; });
export function invoiceOut(oid: string, uid: string) {
  const r = one(`SELECT user_id, invoice FROM shop_plan_orders WHERE id = ? AND status = 'paid'`, oid);
  if (!r || r.user_id !== uid) fail(404, 'not_found', 'Diese Rechnung gibt es nicht.');
  return JSON.parse(r!.invoice);
}
/** Konsole: offene Bestellungen mit Laden */
export const openOrders = () => all(`SELECT o.*, s.name AS shop FROM shop_plan_orders o LEFT JOIN shops s ON s.id = o.shop_id WHERE o.status = 'open' ORDER BY o.created_at`).map(o => ({ ...orderOut(o), shopId: o.shop_id as string, shop: (o.shop ?? 'gelöschter Laden') as string }));
/** Nicht bezahlte Bestellungen nach der Frist schließen */
export function expireOrders(t = now()) { for (const o of all(`SELECT id FROM shop_plan_orders WHERE status = 'open' AND due_at < ?`, t)) close(o.id, null); }
/** Datenauskunft: alle Bestellungen und Rechnungen einer Person */
export const ordersExport = (uid: string) => all('SELECT * FROM shop_plan_orders WHERE user_id = ? ORDER BY created_at', uid).map(o => ({ code: o.code, abo: label(o), betrag: o.amount_cents / 100, stand: ({ open: 'offen', paid: 'bezahlt', cancelled: 'nicht bezahlt, geschlossen' } as Record<string, string>)[o.status], bestellt: new Date(o.created_at).toISOString(), rechnung: o.invoice ? JSON.parse(o.invoice) : null }));
