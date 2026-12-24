/* Bezahlen direkt untereinander (Eigentümer 24.12.2026): Kunde und Kurier zahlen vorerst keine Gebühren, der Kunde bezahlt den Kurier selbst.
 *
 * EIN Schalter: PAYMENT_MODE (config.directPay).
 *   - ohne Angabe bzw. 'direct': keine Servicegebühr, keine Provision, kein Geld über BringMove, Abos der Läden per Überweisung (planorders.ts)
 *   - 'platform': alles wie vorher (pricing.ts, payments.ts, payouts.ts) mit Servicegebühr, Provision, Auszahlung und Trinkgeld in der App
 * Festgehalten wird je Auftrag bei der Buchung (Tabelle direct_payments). Ein Auftrag bleibt deshalb bei der Regel, unter der er gebucht wurde,
 * auch wenn später umgeschaltet wird. Ein direkt bezahlter Auftrag erzeugt nie Guthaben und ist nie über BringMove auszahlbar oder erstattbar.
 *
 * Bezahlt wird bei der Übergabe an der Haustür. Lässt ein Geschäft an jemand anderen liefern (recipients.ts), zahlt es bei der Abholung,
 * denn der Empfänger an der Tür ist nicht der Auftraggeber. */
import { all, one, run, now, type Row } from './db.ts';
import { config } from './config.ts';
import { fail } from './domain.ts';

export const PAY_METHODS = { cash: 'Bar', paypal: 'PayPal', transfer: 'Überweisung' } as const;
export type PayMethod = keyof typeof PAY_METHODS;
const isMethod = (v: unknown): v is PayMethod => typeof v === 'string' && Object.hasOwn(PAY_METHODS, v);
const parse = (s: unknown) => String(s ?? '').split(',').filter(isMethod);

/** Womit lässt sich der Kurier bezahlen? Ohne Angabe: bar */
export function methodsOf(uid: string): PayMethod[] {
  const m = parse(one('SELECT methods FROM courier_pay_methods WHERE user_id = ?', uid)?.methods);
  return m.length ? m : ['cash'];
}
export function setMethods(uid: string, v: unknown) {
  const m = Array.isArray(v) ? (Object.keys(PAY_METHODS) as PayMethod[]).filter(k => v.includes(k)) : [];
  if (!m.length) fail(400, 'pay_methods', 'Bitte wähle mindestens eine Möglichkeit, wie Kunden dich bezahlen können.');
  run('INSERT OR REPLACE INTO courier_pay_methods (user_id, methods, updated_at) VALUES (?,?,?)', uid, m.join(','), now());
  return m;
}
/** „Bar, PayPal oder Überweisung“ */
export const methodText = (m: PayMethod[]) => { const l = m.map(k => PAY_METHODS[k]); return l.length > 1 ? `${l.slice(0, -1).join(', ')} oder ${l[l.length - 1]}` : l[0]; };

const rowOf = (orderId: string) => one('SELECT * FROM direct_payments WHERE order_id = ?', orderId);
export const isDirect = (orderId: string) => !!rowOf(orderId);

/** Bei der Buchung: der Kunde schuldet dem Kurier den Lieferpreis. Es wird nichts eingezogen. */
export function beginDirect(orderId: string, amountCents: number, driverId: string) {
  const due = one('SELECT 1 FROM order_recipients WHERE order_id = ?', orderId) ? 'pickup' : 'delivery';
  run('INSERT OR REPLACE INTO direct_payments (order_id, amount_cents, due, methods, paid_at, created_at) VALUES (?,?,?,?,NULL,?)', orderId, amountCents, due, methodsOf(driverId).join(','), now());
}
/** Storno vor der Abholung: Es ist nichts mehr zu zahlen */
export const dropDirect = (orderId: string) => { run('DELETE FROM direct_payments WHERE order_id = ? AND paid_at IS NULL', orderId); };
/** Der Kurier bestätigt, dass er das Geld bekommen hat (nur beim vorgesehenen Schritt). true = neu vermerkt */
export function confirmDirect(orderId: string, step: 'pickup' | 'delivery', paid: unknown): boolean {
  if (paid !== true) return false;
  return Number(run('UPDATE direct_payments SET paid_at = ? WHERE order_id = ? AND due = ? AND paid_at IS NULL', now(), orderId, step).changes) === 1;
}

/** Für Auftrag, Beleg und Konsole – gleiche Felder wie paymentOut (payments.ts), damit ältere App-Versionen den Text zeigen können */
export function directOut(orderId: string) {
  const p: Row | undefined = rowOf(orderId) ?? undefined;
  if (!p) return null;
  const methods = parse(p.methods);
  return { status: 'direct' as const, label: p.paid_at ? 'Direkt an den Kurier bezahlt' : 'Direkt an den Kurier zu zahlen', amount: p.amount_cents / 100, test: false, provider: 'direct',
    at: (p.paid_at ?? p.created_at) as number, due: p.due as 'pickup' | 'delivery', paid: !!p.paid_at, methods, methodText: methodText(methods) };
}
export const listDirect = () => all(`SELECT d.*, o.title, o.status AS order_status, u.first_name, u.last_name FROM direct_payments d JOIN orders o ON o.id = d.order_id JOIN users u ON u.id = o.customer_id ORDER BY d.created_at DESC LIMIT 300`)
  .map(p => ({ orderId: p.order_id as string, title: p.title as string, customer: `${p.first_name} ${p.last_name}`, amount: p.amount_cents / 100, status: 'direct' as const, label: p.paid_at ? 'Direkt bezahlt (Kurier bestätigt)' : 'Direkt zu zahlen', test: false, provider: 'direct', at: p.created_at as number }));

/** Alles, was im Modus „direkt“ nicht geht: BringMove nimmt kein Geld von Kunden an */
export function assertPlatformPay(what = 'Zahlungen über BringMove sind zurzeit ausgeschaltet.') { if (config.directPay) fail(409, 'direct_pay', what); }
