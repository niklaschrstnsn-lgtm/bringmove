/* Auszahlung an Verkäufer im Marktplatz (Plattformzahlung).
 *
 * Ablauf:
 *   1. Käufer bezahlt über BringMove → Geld wird zurückgehalten (marketpay.ts, payout_status 'held').
 *   2. Kauf abgeschlossen → Auszahlung freigegeben ('released') und sofort an das Auszahlungskonto des Verkäufers
 *      überwiesen (`paid_out_at`). Ohne Auszahlungskonto wartet der Betrag; sobald der Verkäufer eins einrichtet,
 *      werden alle wartenden Beträge ausgezahlt.
 *   3. Storno/Erstattung → nichts wird ausgezahlt (Käufer bekommt alles zurück).
 * Der Verkäufer erhält immer den vollen Artikelpreis; die Servicegebühr des Käufers bleibt bei BringMove.
 *
 * Anbieter (PAYMENT_PROVIDER):
 *   - 'test': Auszahlungskonto = Kontoinhaber + IBAN (geprüft, nur maskiert gespeichert), Auszahlung nur als Vermerk.
 *   - 'mollie' (Mollie Connect for Marketplaces, geplant): Verkäufer richten ihr Konto in der Mollie-Anmeldung ein
 *     (Identität + IBAN liegen bei Mollie), Auszahlung = Weiterleitung („Delayed routing“) des Artikelpreises.
 *     Wird angeschlossen, sobald das Mollie-Konto freigeschaltet ist – bis dahin abgelehnt.
 * BringMove verwahrt selbst nie Geld für Verkäufer (Zahlungsdiensteaufsicht). */
import type { FastifyInstance } from 'fastify';
import { config } from './config.ts';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail, str, money } from './domain.ts';
import { requireAuth, verifyPassword } from './auth.ts';
import { normIban, validIban, maskIban } from './payouts.ts';
import { notify } from './messaging.ts';

type PayoutProvider = {
  name: string; test: boolean;
  /** Auszahlungskonto anlegen → Referenz beim Anbieter */
  connect(uid: string, holder: string, iban: string): { ref: string; status: 'pending' | 'active' };
  /** Betrag an das Konto weiterleiten → Referenz der Überweisung */
  transfer(accountRef: string, paymentRef: string, cents: number): { ref: string };
};
const testPayout: PayoutProvider = {
  name: 'test', test: true,
  connect: () => ({ ref: id('pa'), status: 'active' }),
  transfer: () => ({ ref: id('tr') }),
};
const unavailable = () => fail(503, 'payout_unavailable', 'Die Auszahlung wird gerade eingerichtet. Bitte versuche es später erneut.');
const molliePayout: PayoutProvider = { name: 'mollie', test: false, connect: unavailable, transfer: unavailable };
export const payoutProvider = (): PayoutProvider => (config.paymentProvider === 'mollie' ? molliePayout : testPayout);

/** Namen vergleichen: Gross/klein, Leerzeichen, Akzente egal; ae/oe/ue/ss wie Umlaute */
const norm = (s: string) => s.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]/g, '');
export const payeeOf = (uid: string) => one('SELECT * FROM payee_accounts WHERE user_id = ?', uid);
const payeeOut = (p: Row | undefined) => p ? { holder: p.holder, iban: p.iban_masked, status: p.status as 'pending' | 'active', test: !!p.test, updatedAt: p.updated_at } : null;

const title = (purchaseId: string) => one('SELECT i.title FROM purchases p JOIN items i ON i.id = p.item_id WHERE p.id = ?', purchaseId)?.title ?? 'Artikel';
/** Betrag für den Verkäufer: Artikelpreis abzüglich einer Teilerstattung im Streitfall */
const itemCents = (pay: Row) => ((one(`SELECT amount_cents FROM payment_lines WHERE payment_id = ? AND kind = 'item'`, pay.id)?.amount_cents as number | undefined)
  ?? (one('SELECT price_cents FROM purchases WHERE id = ?', pay.purchase_id)!.price_cents as number))
  + (one(`SELECT COALESCE(SUM(amount_cents), 0) n FROM payment_lines WHERE payment_id = ? AND kind = 'partial_refund'`, pay.id)!.n as number);
const event = (pid: string, text: string) => run('INSERT INTO purchase_events (purchase_id, text, created_at) VALUES (?,?,?)', pid, text, now());

/** Freigegebene Zahlung an den Verkäufer auszahlen. Ohne aktives Konto: Hinweis an den Verkäufer, Betrag wartet. */
export function payOut(payId: string): 'paid' | 'waiting' | 'skip' {
  const pay = one('SELECT * FROM market_payments WHERE id = ?', payId);
  if (!pay || pay.status !== 'captured' || pay.payout_status !== 'released' || pay.paid_out_at) return 'skip';
  const cents = itemCents(pay), acc = payeeOf(pay.seller_id), t = title(pay.purchase_id);
  const link = { screen: 'market/payouts' };
  if (!acc || acc.status !== 'active') {
    notify(pay.seller_id, { type: 'market', important: true, link, title: 'Auszahlungskonto einrichten',
      body: `Für „${t}“ liegen ${money(cents)} für dich bereit. Richte dein Auszahlungskonto ein, dann überweisen wir den Betrag.` });
    return 'waiting';
  }
  const prov = payoutProvider();
  const { ref } = prov.transfer(acc.provider_ref, pay.provider_ref, cents);
  run('UPDATE market_payments SET payout_ref = ?, paid_out_at = ?, updated_at = ? WHERE id = ? AND paid_out_at IS NULL', ref, now(), now(), pay.id);
  event(pay.purchase_id, `An den Verkäufer ausgezahlt: ${money(cents)}${pay.test ? ' (Testzahlung)' : ''}`);
  notify(pay.seller_id, { type: 'market', link, title: 'Geld ist unterwegs',
    body: `${money(cents)} für „${t}“ gehen an dein Konto ${acc.iban_masked ?? ''}`.trim() + (pay.test ? ' – Testzahlung, es wurde kein echtes Geld überwiesen.' : '.') });
  return 'paid';
}
/** Alle wartenden Beträge eines Verkäufers auszahlen (nach dem Einrichten des Kontos) */
export function payOutWaiting(uid: string) {
  let n = 0;
  for (const p of all(`SELECT id FROM market_payments WHERE seller_id = ? AND status = 'captured' AND payout_status = 'released' AND paid_out_at IS NULL ORDER BY created_at`, uid)) if (payOut(p.id) === 'paid') n++;
  return n;
}

/** Konto löschen nur ohne offene Verkaufserlöse (sonst ginge Geld verloren) */
export function openSellerMoney(uid: string) {
  return all(`SELECT * FROM market_payments WHERE seller_id = ? AND status = 'captured' AND (payout_status = 'held' OR (payout_status = 'released' AND paid_out_at IS NULL))`, uid)
    .reduce((s, p) => s + itemCents(p), 0);
}
export function onPayeeAccountDeleted(uid: string) { run('DELETE FROM payee_accounts WHERE user_id = ?', uid); }

const STATUS_LABEL = { held: 'Zurückgehalten bis zum Erhalt', waiting: 'Wartet auf dein Auszahlungskonto', paid: 'Ausgezahlt', refunded: 'Erstattet an den Käufer' } as const;
export function payoutState(pay: Row): keyof typeof STATUS_LABEL {
  if (pay.status === 'refunded' || pay.payout_status === 'refunded') return 'refunded';
  if (pay.payout_status === 'held') return 'held';
  return pay.paid_out_at ? 'paid' : 'waiting';
}
export const payoutLabel = (pay: Row) => STATUS_LABEL[payoutState(pay)];

/** Übersicht „Verkaufserlöse“ */
export function sellerEarnings(uid: string) {
  const rows = all(`SELECT m.*, i.title, i.id AS item_id FROM market_payments m JOIN purchases p ON p.id = m.purchase_id JOIN items i ON i.id = p.item_id
    WHERE m.seller_id = ? ORDER BY m.created_at DESC`, uid);
  const sales = rows.map(r => ({ purchaseId: r.purchase_id, itemId: r.item_id, title: r.title, amount: itemCents(r) / 100, state: payoutState(r), label: payoutLabel(r),
    paidAt: r.captured_at, paidOutAt: r.paid_out_at ?? null, test: !!r.test }));
  const sum = (s: string) => sales.filter(x => x.state === s).reduce((a, x) => a + x.amount, 0);
  return { account: payeeOut(payeeOf(uid)), provider: payoutProvider().name, test: payoutProvider().test,
    totals: { held: sum('held'), waiting: sum('waiting'), paid: sum('paid') }, sales };
}

/** Auszahlungskonto einrichten/ändern (Passwort zur Bestätigung; Konto muss auf den Namen bzw. die Firma laufen) */
export function setupPayee(uid: string, b: Record<string, any>) {
  const u = one('SELECT first_name, last_name, password_hash, google_sub, apple_sub FROM users WHERE id = ?', uid)!;
  if (!verifyPassword(String(b.password ?? ''), u.password_hash))
    fail(400, 'wrong_password', u.google_sub || u.apple_sub ? 'Bitte bestätige mit deinem Passwort. Du meldest dich mit Google oder Apple an? Dann lege zuerst über „Passwort vergessen“ ein Passwort fest.' : 'Bitte bestätige mit deinem Passwort.');
  const holder = str(b, 'holder', { min: 3, max: 70 });
  const iban = normIban(str(b, 'iban', { max: 42 }));
  if (!validIban(iban)) fail(400, 'iban', 'Diese IBAN ist ungültig. Bitte prüfe sie noch einmal.');
  const firms = [one(`SELECT company_name FROM business_sellers WHERE user_id = ? AND status = 'approved'`, uid)?.company_name, one('SELECT name FROM companies WHERE user_id = ?', uid)?.name].filter(Boolean) as string[];
  const h = norm(holder);
  const own = h.includes(norm(u.first_name)) && h.includes(norm(u.last_name));
  if (!own && !firms.some(f => h.includes(norm(f))))
    fail(400, 'holder', `Das Konto muss auf deinen Namen laufen (${u.first_name} ${u.last_name})${firms.length ? ` oder auf ${firms.join(' / ')}` : ''}.`);
  const before = payeeOf(uid);
  const prov = payoutProvider();
  const { ref, status } = prov.connect(uid, holder, iban);
  const t = now();
  run(`INSERT INTO payee_accounts (user_id, provider, provider_ref, status, holder, iban_masked, test, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET provider = excluded.provider, provider_ref = excluded.provider_ref, status = excluded.status, holder = excluded.holder,
       iban_masked = excluded.iban_masked, test = excluded.test, updated_at = excluded.updated_at`, uid, prov.name, ref, status, holder, maskIban(iban), prov.test ? 1 : 0, t, t);
  // Sicherheit: Änderung immer melden (falls jemand Fremdes das Konto umstellt)
  if (before) notify(uid, { type: 'market', important: true, link: { screen: 'market/payouts' }, title: 'Auszahlungskonto geändert',
    body: `Verkaufserlöse gehen ab jetzt an ${maskIban(iban)}. Warst du das nicht? Ändere sofort dein Passwort und schreib uns im Support-Chat.` });
  const paid = status === 'active' ? payOutWaiting(uid) : 0;
  return { account: payeeOut(payeeOf(uid)), paidOut: paid };
}

export function registerSellerPayoutRoutes(app: FastifyInstance) {
  app.get('/api/market/payouts', async req => sellerEarnings(requireAuth(req).userId));
  app.put('/api/market/payouts/account', async req => setupPayee(requireAuth(req).userId, (req.body ?? {}) as Record<string, any>));
}
