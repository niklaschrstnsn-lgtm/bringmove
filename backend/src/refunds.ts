/* Transport-Erstattungen (Plan A, 17.12.2026)
 *
 * Grundsätze:
 *  - Preislogik: Provision je Auftrag (orders.fee_percent, Standard 8 %, bookEarning), 2 € Servicegebühr, festgeschriebene
 *    Auftragswerte (price/service/fee/driver_earning) werden NIE überschrieben. Erstattungen sind eigene Zeilen (order_refunds).
 *  - Jede Erstattung ist einer Fahrt und einem Betrag eindeutig zugeordnet (Teil- und Vollerstattung).
 *  - Verantwortung wird je Erstattung dokumentiert: ungeklärt (Standard, neutral), BringMove, Fahrer, Kunde, Kulanz
 *    (+ „Altfall“ für Erstattungen vor dieser Korrektur). Jede Änderung steht in refund_liability_log.
 *  - Der Fahrerverdienst bleibt unverändert, außer das Team ordnet die Verantwortung dem Fahrer zu. Dann entsteht eine
 *    Rückforderung (driver_claims) im Status „in Prüfung“ – sie ist keine endgültige Schuld. Der Fahrer wird über Fall, Betrag
 *    und Begründung informiert und kann innerhalb einer Frist (statement_due_at, je Fall vom Team festgelegt – noch keine
 *    feste Frist, siehe H-21) Stellung nehmen und Belege einreichen. Erst nach seiner Stellungnahme oder nach Fristablauf darf
 *    das Team entscheiden (mit Belegen, Begründung, Zeitstempel). Gegen eine Entscheidung kann er widersprechen → erneute Prüfung.
 *    Nach Fristablauf passiert nichts automatisch.
 *  - Keine stille Verrechnung: Bereits ausgezahlte Beträge werden nie vom Guthaben abgezogen (kein negativer Kontostand).
 *    Eine Verrechnung mit späteren Auszahlungen gibt es nur nach ausdrücklicher Zustimmung des Fahrers für genau diese
 *    Forderung. Noch nicht ausgezahlter Verdienst DERSELBEN Fahrt wird während der Prüfung zurückgehalten.
 *  - Beantragte Auszahlungen werden nur nach ausdrücklicher Anpassung durch das Team geändert (sonst 409 payout_pending).
 */
import type { FastifyInstance } from 'fastify';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, money } from './domain.ts';
import { config } from './config.ts';
import { notify } from './messaging.ts';
import { provider } from './payments.ts';
import { requireAuth, type Auth } from './auth.ts';
import { requireStaff, audit, type Staff } from './staff.ts';
import { planMollieRefund, releaseWaitingRefund, reversalDone, refundWaiting, routedRemaining, processOrderRefunds } from './mollieroutes.ts';

export const LIABILITIES = ['unclear', 'platform', 'driver', 'customer', 'goodwill'] as const;
export type Liability = typeof LIABILITIES[number] | 'legacy';
export const LIABILITY_LABEL: Record<Liability, string> = {
  unclear: 'Ungeklärt', platform: 'BringMove', driver: 'Fahrer/Unternehmen', customer: 'Kunde', goodwill: 'Kulanz', legacy: 'Altfall (vor der Korrektur)',
};
export const CLAIM_LABEL: Record<string, string> = {
  review: 'In Prüfung – Stellungnahme möglich', disputed: 'Stellungnahme liegt vor – wird geprüft', confirmed: 'Bestätigt – offen',
  settled_order: 'Mit dem Verdienst dieser Fahrt verrechnet', settled_transfer: 'Überweisung erhalten', settled_offset: 'Mit deiner Zustimmung verrechnet', waived: 'Erlassen',
};
const OPEN_CLAIM = ['review', 'disputed'];          // noch nicht entschieden
const SETTLED_PAID = ['settled_transfer', 'settled_offset']; // Geld ist geflossen – nicht mehr rückgängig zu machen
const DAY = 86_400_000;
/** Technische Obergrenze der Frist; die eigentliche Frist ist noch anwaltlich festzulegen (H-21) */
export const STATEMENT_DAYS_MAX = 90;
const dateDe = (ts: number) => new Date(ts).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });
/** Frist zur Stellungnahme aus der Anfrage des Teams (oder dem gesetzten Vorschlag CLAIM_STATEMENT_DAYS) – nie ein erfundener Standard */
function statementDays(b: { statementDays?: unknown }) {
  const raw = b.statementDays ?? (config.claimStatementDays || null);
  const d = Math.round(Number(raw));
  if (raw == null || raw === '' || !Number.isFinite(d) || d < 1 || d > STATEMENT_DAYS_MAX)
    fail(400, 'statement_days', `Bitte lege fest, wie viele Tage der Fahrer Zeit für eine Stellungnahme hat (1–${STATEMENT_DAYS_MAX}).`);
  return d;
}
function claimEvent(claimId: string, kind: string, actor: string | null, text: string | null) {
  run('INSERT INTO claim_events (claim_id, kind, actor, text, created_at) VALUES (?,?,?,?,?)', claimId, kind, actor, text, now());
}
export const OFFSET_CONSENT_TEXT = 'Ich stimme zu, dass diese Rückforderung mit meiner nächsten Auszahlung verrechnet wird. Diese Zustimmung gilt nur für diese eine Forderung.';

const latestPayment = (orderId: string) => one(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, orderId);
const refundsOf = (orderId: string) => all('SELECT * FROM order_refunds WHERE order_id = ? ORDER BY created_at, rowid', orderId);
const claimOfRefund = (refundId: string) => one('SELECT * FROM driver_claims WHERE refund_id = ?', refundId);
const claimsOfOrder = (orderId: string) => all('SELECT * FROM driver_claims WHERE order_id = ? ORDER BY created_at', orderId);

/* ---------- Beträge ---------- */

/** Teilt einen Erstattungsbetrag auf: zuerst Fahrerpreis-Anteil, die Servicegebühr erst, wenn der Fahrerpreis voll erstattet ist.
 *  (Damit geht die Pauschale bei Teilerstattungen nicht verloren, bei Vollerstattung wird alles erstattet.) */
export function refundSplit(o: Row, pay: Row, amount: number) {
  const prior = refundsOf(o.id);
  const priceRefunded = prior.reduce((s, r) => s + r.price_part_cents, 0);
  const price = Math.min(o.price_cents ?? 0, pay.amount_cents);
  const pricePart = Math.max(0, Math.min(amount, price - priceRefunded));
  return { pricePart, servicePart: amount - pricePart };
}

/** Provision und Verdienst, die bei Verantwortung des Fahrers zurückgenommen werden (nur auf den erstatteten Preisanteil).
 *  Rundung wie bookEarning; die letzte Rücknahme nimmt den Rest, damit die Provision nie doppelt oder zu viel storniert wird. */
export function driverReversal(o: Row, r: Row) {
  const fee = o.fee_cents ?? 0, price = o.price_cents ?? 0;
  if (!price || !r.price_part_cents) return { fee: 0, earning: 0 };
  const others = refundsOf(o.id).filter(x => x.id !== r.id && x.liability === 'driver');
  const priorFee = others.reduce((s, x) => s + x.fee_reversal_cents, 0);
  const priceDone = others.reduce((s, x) => s + x.price_part_cents, 0) + r.price_part_cents;
  const f = priceDone >= price ? fee - priorFee : Math.min(fee - priorFee, Math.round(fee * r.price_part_cents / price));
  return { fee: Math.max(0, f), earning: r.price_part_cents - Math.max(0, f) };
}

/** Auszahlungsstand des Verdiensts einer Fahrt (aus payout_items) */
export function payoutParts(orderId: string) {
  const s = (st: string[]) => one(`SELECT COALESCE(SUM(i.amount_cents), 0) n FROM payout_items i JOIN payouts p ON p.id = i.payout_id
    WHERE i.order_id = ? AND i.kind = 'earning' AND p.status IN (${st.map(() => '?').join(',')})`, orderId, ...st)!.n as number;
  // Mit Mollie: an das Konto des Kuriers weitergeleiteter Anteil gilt als ausgezahlt (nicht mehr zurückzuhalten)
  return { paid: s(['processing', 'paid']) + routedRemaining(orderId), requested: s(['requested']) }; // „processing“ (SEPA-Datei erzeugt) gilt sicherheitshalber als ausgezahlt
}

/** Verdienst einer Fahrt, wie er ins Guthaben zählt:
 *  ursprünglicher Verdienst − Altfall-Rücknahmen − zurückgehaltene Anteile aus Rückforderungen (außer erlassene). */
export function earningForBalance(o: Row) {
  const legacy = refundsOf(o.id).filter(r => r.liability === 'legacy').reduce((s, r) => s + r.earning_reversal_cents, 0);
  const withheld = claimsOfOrder(o.id).filter(c => c.status !== 'waived').reduce((s, c) => s + c.withheld_cents, 0);
  const review = claimsOfOrder(o.id).filter(c => OPEN_CLAIM.includes(c.status)).reduce((s, c) => s + c.withheld_cents, 0);
  return { net: (o.driver_earning_cents ?? 0) - legacy - withheld, inReview: review };
}

/** Zählt der Verdienst dieser Fahrt? Freigegeben, (teil)erstattet oder alte Aufträge ohne Zahlung. */
export const earningCounts = (orderId: string) => { const p = latestPayment(orderId); return !p || p.status === 'captured' || p.status === 'refunded'; };

/** Gesamtbild einer Fahrt für Belege, Anzeigen, Export und Statistik */
export function orderMoney(o: Row) {
  const pay = latestPayment(o.id);
  const refunds = refundsOf(o.id);
  const claims = new Map(claimsOfOrder(o.id).map(c => [c.refund_id, c]));
  const decided = (r: Row) => { const c = claims.get(r.id); return !!c && !OPEN_CLAIM.includes(c.status) && c.status !== 'waived'; };
  const feeReversed = refunds.reduce((s, r) => s + (r.liability === 'legacy' || (r.liability === 'driver' && decided(r)) ? r.fee_reversal_cents : 0), 0);
  const earningReversed = refunds.reduce((s, r) => s + (r.liability === 'legacy' ? r.earning_reversal_cents : r.liability === 'driver' && decided(r) ? claims.get(r.id)!.amount_cents : 0), 0);
  const inReview = refunds.reduce((s, r) => s + (r.liability === 'driver' && !decided(r) && claims.get(r.id)?.status !== 'waived' ? r.earning_reversal_cents : 0), 0);
  // Was BringMove selbst trägt (Kosten nach Verantwortung)
  const borne: Record<string, number> = {};
  const add = (k: string, v: number) => { if (v > 0) borne[k] = (borne[k] ?? 0) + v; };
  for (const r of refunds) {
    if (r.liability === 'legacy') continue;
    if (r.liability !== 'driver') { add(r.liability, r.price_part_cents); continue; }
    const c = claims.get(r.id);
    if (!c || c.status === 'waived') add('driver_waived', r.price_part_cents);
    else if (OPEN_CLAIM.includes(c.status)) add('driver_review', r.price_part_cents);
    else add('driver_reduced', r.earning_reversal_cents - c.amount_cents);
  }
  const refunded = refunds.reduce((s, r) => s + r.amount_cents, 0);
  const servicePart = refunds.reduce((s, r) => s + r.service_part_cents, 0);
  const pricePart = refunds.reduce((s, r) => s + r.price_part_cents, 0);
  const fee = o.fee_cents ?? 0, earning = o.driver_earning_cents ?? 0, service = o.service_cents ?? 0;
  const borneTotal = Object.values(borne).reduce((s, v) => s + v, 0);
  return {
    paidCents: pay?.amount_cents ?? null, refundedCents: refunded, pricePartCents: pricePart, servicePartCents: servicePart,
    feeCents: fee, feeNetCents: fee - feeReversed, serviceNetCents: service - servicePart,
    earningCents: earning, earningNetCents: earning - earningReversed, earningInReviewCents: inReview,
    borne, borneCents: borneTotal,
    /** Einnahme BringMove aus dieser Fahrt nach Erstattungen: Provision netto + Pauschale netto − selbst getragene Erstattung */
    platformNetCents: fee - feeReversed + service - servicePart - borneTotal,
    refunds: refunds.map(r => refundOut(r, claims.get(r.id))),
  };
}

export function refundOut(r: Row, c?: Row) {
  return { id: r.id, at: r.created_at, amount: r.amount_cents / 100, pricePart: r.price_part_cents / 100, servicePart: r.service_part_cents / 100,
    liability: r.liability as Liability, liabilityLabel: LIABILITY_LABEL[r.liability as Liability], reason: r.reason, caseId: r.case_id,
    claim: c ? claimOut(c) : null,
    mollie: r.mollie_state ? { state: r.mollie_state, reverse: (r.reverse_cents ?? 0) / 100, lastError: r.last_error ?? null, advancedAt: r.advanced_at ?? null } : null };
}
export function claimOut(c: Row) {
  const offset = one(`SELECT COALESCE(SUM(i.amount_cents), 0) n FROM payout_items i JOIN payouts p ON p.id = i.payout_id WHERE i.claim_id = ? AND i.kind = 'claim_offset' AND p.status != 'failed'`, c.id)!.n as number;
  const open = ['confirmed'].includes(c.status) ? Math.max(0, c.amount_cents - c.withheld_cents - offset) : 0;
  const statementOpen = c.status === 'review' && !!c.statement_due_at && now() < c.statement_due_at;
  const statements = all('SELECT * FROM claim_statements WHERE claim_id = ? ORDER BY created_at, rowid', c.id).map(s => ({
    id: s.id, at: s.created_at, text: s.text, afterDecision: !!s.after_decision,
    photos: (JSON.parse(s.photo_ids || '[]') as string[]).map(pid => one('SELECT file FROM uploads WHERE id = ?', pid)?.file).filter(Boolean).map(f => `${config.publicUrl}/uploads/${f}`) }));
  const history = all('SELECT * FROM claim_events WHERE claim_id = ? ORDER BY id', c.id).map(e => ({ at: e.created_at, kind: e.kind, actor: e.actor, text: e.text }));
  return { id: c.id, orderId: c.order_id, refundId: c.refund_id, status: c.status, statusLabel: CLAIM_LABEL[c.status], amount: c.amount_cents / 100,
    statementDueAt: c.statement_due_at ?? null, statementOpen, canDecide: OPEN_CLAIM.includes(c.status) && !statementOpen, statements, history,
    withheld: c.withheld_cents / 100, paidPart: (c.amount_cents - c.withheld_cents) / 100, open: open / 100, offset: offset / 100,
    reason: c.reason, evidence: c.evidence, decisionNote: c.decision_note, decidedAt: c.decided_at,
    disputeText: c.dispute_text, disputedAt: c.disputed_at, offsetConsentAt: c.offset_consent_at, settledAt: c.settled_at, createdAt: c.created_at };
}

/* ---------- Rückforderung anlegen (nur Verantwortung „Fahrer“) ---------- */

/** Plant, woher die Rückforderung kommt: zuerst noch nicht ausgezahlter Verdienst derselben Fahrt (wird während der Prüfung
 *  zurückgehalten), dann – nur mit adjustPayout – eine beantragte Auszahlung, sonst bleibt der Rest als offene Forderung. */
function planClaim(o: Row, amount: number, adjustPayout: boolean) {
  const { net } = earningForBalance(o);
  const parts = payoutParts(o.id);
  const openPart = Math.max(0, net - parts.paid - parts.requested);
  let withheld = Math.min(amount, openPart);
  let fromRequested = 0;
  if (amount - withheld > 0 && parts.requested > 0) {
    if (!adjustPayout) fail(409, 'payout_pending', `Für diese Fahrt ist eine Auszahlung über ${money(parts.requested)} beantragt. Bitte bestätige, dass die beantragte Auszahlung angepasst wird.`);
    fromRequested = Math.min(amount - withheld, parts.requested);
    withheld += fromRequested;
  }
  return { withheld, fromRequested };
}

function reducePayoutFor(staff: Staff | null, o: Row, cents: number, why: string) {
  let rest = cents;
  for (const it of all(`SELECT i.*, p.amount_cents p_amount, p.user_id FROM payout_items i JOIN payouts p ON p.id = i.payout_id
      WHERE i.order_id = ? AND i.kind = 'earning' AND p.status = 'requested' ORDER BY i.id DESC`, o.id)) {
    if (rest <= 0) break;
    const take = Math.min(rest, it.amount_cents);
    run('UPDATE payout_items SET amount_cents = amount_cents - ? WHERE id = ?', take, it.id);
    const newAmount = it.p_amount - take;
    if (newAmount <= 0) {
      // Nichts mehr auszuzahlen: Auszahlung wird nicht ausgeführt, übrige Beträge sind sofort wieder verfügbar
      run(`UPDATE payouts SET amount_cents = 0, status = 'failed', fail_reason = ? WHERE id = ?`, 'Nicht ausgeführt: Betrag wegen einer Erstattung in Prüfung zurückgehalten', it.payout_id);
    } else run('UPDATE payouts SET amount_cents = ? WHERE id = ?', newAmount, it.payout_id);
    notify(it.user_id, { orderId: o.id, type: 'payout_adjusted', title: 'Beantragte Auszahlung angepasst', important: true, link: { screen: 'driver/earnings' },
      body: newAmount > 0 ? `Deine beantragte Auszahlung wurde von ${money(it.p_amount)} auf ${money(newAmount)} angepasst. Grund: ${why}. Der Betrag von ${money(take)} wird geprüft – du kannst widersprechen.`
        : `Deine beantragte Auszahlung über ${money(it.p_amount)} wird nicht ausgeführt. Grund: ${why}. Der Betrag wird geprüft – du kannst widersprechen.` });
    audit(staff, 'Auszahlung angepasst (Erstattung)', it.payout_id, `${money(it.p_amount)} → ${money(Math.max(0, newAmount))}; Fahrt ${o.id}`);
    rest -= take;
  }
}

/** Setzt Provision/Verdienst-Rücknahme an der Erstattung und legt die Rückforderung (Status „in Prüfung“) an */
function openClaim(staff: Staff | null, o: Row, r: Row, note: string, adjustPayout: boolean, days: number) {
  const rev = driverReversal(o, r);
  run('UPDATE order_refunds SET fee_reversal_cents = ?, earning_reversal_cents = ?, updated_at = ? WHERE id = ?', rev.fee, rev.earning, now(), r.id);
  if (rev.earning <= 0) return null;
  const plan = planClaim(o, rev.earning, adjustPayout);
  if (plan.fromRequested > 0) reducePayoutFor(staff, o, plan.fromRequested, note);
  // Gab es zu dieser Erstattung schon eine (erlassene) Rückforderung, wird sie neu geprüft – nie eine zweite angelegt
  const prev = claimOfRefund(r.id);
  const cid = prev?.id ?? id('cl');
  const due = now() + days * DAY;
  if (prev) run(`UPDATE driver_claims SET amount_cents = ?, withheld_cents = ?, status = 'review', reason = ?, evidence = NULL, decision_note = NULL, decided_by = NULL, decided_at = NULL,
      dispute_text = NULL, disputed_at = NULL, offset_consent_at = NULL, offset_consent_text = NULL, settled_at = NULL, settled_by = NULL, statement_due_at = ?, updated_at = ? WHERE id = ?`, rev.earning, plan.withheld, note, due, now(), cid);
  else run(`INSERT INTO driver_claims (id, user_id, order_id, refund_id, amount_cents, withheld_cents, status, reason, statement_due_at, created_at, updated_at) VALUES (?,?,?,?,?,?, 'review', ?, ?, ?, ?)`,
    cid, o.driver_id, o.id, r.id, rev.earning, plan.withheld, note, due, now(), now());
  claimEvent(cid, 'opened', staff?.label ?? 'System', `${money(rev.earning)} · ${note} · Stellungnahme bis ${dateDe(due)} (${days} Tage)`);
  const paidPart = rev.earning - plan.withheld;
  notify(o.driver_id, { orderId: o.id, type: 'claim_review', title: 'Erstattung: Prüfung einer Rückforderung', important: true, link: { screen: 'driver/earnings' },
    body: `Zu „${o.title}“ wurde dem Kunden Geld erstattet. Das Team prüft, ob du dafür verantwortlich bist (${money(rev.earning)}). Begründung: ${note}. `
      + (plan.withheld ? `${money(plan.withheld)} aus dieser Fahrt werden bis zur Entscheidung zurückgehalten. ` : '')
      + (paidPart ? `${money(paidPart)} wurden schon ausgezahlt – davon wird nichts automatisch verrechnet. ` : '')
      + `Du kannst bis zum ${dateDe(due)} in der App Stellung nehmen und Belege (z. B. Fotos) einreichen. Vorher entscheidet das Team nicht.` });
  return cid;
}

/* ---------- Erstattung ausführen ---------- */

type RefundInput = { amountCents?: number; amount?: number | string; liability?: string; reason?: string; liabilityNote?: string; caseId?: string; adjustPayout?: boolean; idemKey?: string; statementDays?: number | string };

/** Pflichttext mit verständlicher Fehlermeldung (für Konsole und App) */
function text(b: Record<string, any>, k: string, min: number, max: number, msg: string) {
  const v = typeof b?.[k] === 'string' ? b[k].trim() : '';
  if (v.length < min) fail(400, 'validation', msg);
  return v.slice(0, max);
}

const parseAmount = (b: RefundInput) => {
  if (b.amountCents != null) return Math.round(Number(b.amountCents));
  if (b.amount != null && b.amount !== '') return Math.round(Number(String(b.amount).replace(',', '.')) * 100);
  return null;
};

/** Erstattung einer Transportzahlung (voll oder teilweise). Ohne Betrag: der ganze noch nicht erstattete Rest. */
export function refundTransport(staff: Staff | null, orderId: string, b: RefundInput) {
  const reason = text(b, 'reason', 5, 300, 'Bitte gib einen Grund für die Erstattung an (mind. 5 Zeichen).');
  const liability = (b.liability || 'unclear') as Liability;
  if (!(LIABILITIES as readonly string[]).includes(liability)) fail(400, 'liability', 'Unbekannte Verantwortung.');
  const liabilityNote = liability === 'unclear' ? 'Noch nicht geklärt' : text(b, 'liabilityNote', 5, 300, 'Bitte begründe die Zuordnung der Verantwortung (mind. 5 Zeichen).');
  const idemKey = b.idemKey ? String(b.idemKey).slice(0, 80) : null;
  if (idemKey) { const done = one('SELECT * FROM order_refunds WHERE idem_key = ?', idemKey); if (done) return { ...refundOut(done, claimOfRefund(done.id)), duplicate: true }; }

  const o = one('SELECT * FROM orders WHERE id = ?', orderId) ?? fail(404, 'not_found', 'Auftrag nicht gefunden.');
  const pay = latestPayment(orderId) ?? fail(404, 'not_found', 'Zu diesem Auftrag gibt es keine Zahlung.');
  if (pay!.status !== 'captured') fail(409, 'state', 'Erstattet werden kann nur eine freigegebene Zahlung.');
  const remaining = pay!.amount_cents - (pay!.refunded_cents ?? 0);
  if (remaining <= 0) fail(409, 'state', 'Diese Zahlung ist bereits vollständig erstattet.');
  const amount = parseAmount(b) ?? remaining;
  if (!Number.isFinite(amount) || amount < 1) fail(400, 'amount', 'Bitte gib einen gültigen Betrag ein.');
  if (amount > remaining) fail(400, 'amount', `Höchstens ${money(remaining)} können noch erstattet werden.`);
  const caseId = b.caseId ? String(b.caseId) : null;
  if (caseId && !one('SELECT 1 FROM cases WHERE id = ? AND (order_id = ? OR order_id IS NULL)', caseId, orderId)) fail(400, 'case', 'Diesen Support-Fall gibt es zu dieser Fahrt nicht.');
  const split = refundSplit(o!, pay!, amount);

  // Vorab prüfen, ob eine beantragte Auszahlung betroffen ist – bevor beim Zahlungsanbieter etwas passiert
  const days = liability === 'driver' ? statementDays(b) : 0;
  if (liability === 'driver') {
    const probe = { id: '__probe', price_part_cents: split.pricePart } as Row;
    const rev = driverReversal(o!, probe);
    if (rev.earning > 0) planClaim(o!, rev.earning, !!b.adjustPayout);
  }

  // Zahlungsanbieter zuerst; erst nach Erfolg wird gebucht (Testmodus: es fließt kein Geld).
  // Mollie: gebucht wird sofort, ausgeführt im Hintergrund mit Wiederholung (mollieroutes.ts) – ggf. erst nach der Entscheidung
  const viaMollie = pay!.provider === 'mollie';
  if (!viaMollie) provider().refund(pay!.provider_ref, amount);
  let waiting = false;

  const rid = id('rf');
  tx(() => {
    const full = amount === remaining;
    run(`INSERT INTO order_refunds (id, order_id, payment_id, amount_cents, price_part_cents, service_part_cents, liability, case_id, reason, actor, idem_key, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, rid, orderId, pay!.id, amount, split.pricePart, split.servicePart, liability, caseId, reason, staff?.label ?? 'System', idemKey, now(), now());
    run('INSERT INTO refund_liability_log (refund_id, from_liability, to_liability, reason, actor, created_at) VALUES (?, NULL, ?, ?, ?, ?)', rid, liability, liabilityNote, staff?.label ?? 'System', now());
    // Schutz gegen parallele oder doppelte Erstattungen: nur buchen, wenn seit der Prüfung niemand anderes erstattet hat
    const upd = run(`UPDATE payments SET refunded_cents = refunded_cents + ?, status = ?, refunded_at = ?, updated_at = ? WHERE id = ? AND refunded_cents = ? AND status = 'captured'`,
      amount, full ? 'refunded' : 'captured', now(), now(), pay!.id, pay!.refunded_cents ?? 0);
    if (!upd.changes) fail(409, 'refund_conflict', 'Für diese Zahlung wurde gerade eine andere Erstattung gebucht. Bitte lade die Seite neu und prüfe den Betrag.');
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId,
      `${full ? 'Zahlung erstattet' : 'Teilerstattung'}: ${money(amount)} (Verantwortung: ${LIABILITY_LABEL[liability]})`, now());
    if (liability === 'driver') openClaim(staff, o!, one('SELECT * FROM order_refunds WHERE id = ?', rid)!, liabilityNote, !!b.adjustPayout, days);
    if (viaMollie) waiting = planMollieRefund(rid);
    notify(o!.customer_id, { orderId, type: 'refund', title: waiting ? 'Erstattung beschlossen' : full ? 'Zahlung erstattet' : 'Teilbetrag erstattet', important: true,
      body: waiting ? `Für „${o!.title}“ bekommst du ${money(amount)} zurück. Wir klären vorher noch einen Punkt mit dem Kurier – sobald das entschieden ist, geht das Geld an dich zurück.`
        : viaMollie ? `Für „${o!.title}“ werden dir ${money(amount)} erstattet.` : `Für „${o!.title}“ wurden ${money(amount)} erstattet.` });
    if (liability !== 'driver' && o!.driver_id) notify(o!.driver_id, { orderId, type: 'refund_info', title: 'Erstattung an den Kunden', link: { screen: 'driver/earnings' },
      body: `Zu „${o!.title}“ wurden dem Kunden ${money(amount)} erstattet. Verantwortung: ${LIABILITY_LABEL[liability]}. Dein Verdienst aus dieser Fahrt bleibt unverändert.`
        + (liability === 'unclear' ? ' Sollte sich das nach Prüfung ändern, wirst du vorher informiert und kannst widersprechen.' : '') });
    audit(staff, full ? 'Zahlung erstattet' : 'Teilerstattung', orderId, `${money(amount)} · ${LIABILITY_LABEL[liability]} · ${reason}`);
  });
  if (viaMollie && !waiting) void processOrderRefunds(rid);
  const r = one('SELECT * FROM order_refunds WHERE id = ?', rid)!;
  return { ...refundOut(r, claimOfRefund(rid)), duplicate: false };
}

/** Verantwortung einer Erstattung (neu) festlegen – z. B. „ungeklärt“ → „Fahrer“ nach Prüfung. Jede Änderung wird protokolliert. */
export function setLiability(staff: Staff | null, refundId: string, b: { liability?: string; note?: string; adjustPayout?: boolean; statementDays?: number | string }) {
  const to = String(b.liability ?? '') as Liability;
  if (!(LIABILITIES as readonly string[]).includes(to)) fail(400, 'liability', 'Unbekannte Verantwortung.');
  const note = text(b, 'note', 5, 300, 'Bitte begründe die Änderung (mind. 5 Zeichen).');
  const days = to === 'driver' ? statementDays(b) : 0;
  const out = tx(() => {
    const r = one('SELECT * FROM order_refunds WHERE id = ?', refundId) ?? fail(404, 'not_found', 'Erstattung nicht gefunden.');
    if (r!.liability === to) fail(409, 'same', 'Diese Verantwortung ist bereits eingetragen.');
    const o = one('SELECT * FROM orders WHERE id = ?', r!.order_id)!;
    // Wirkung der bisherigen Zuordnung aufheben
    const c = claimOfRefund(refundId);
    if (c) {
      if (SETTLED_PAID.includes(c.status) || claimOut(c).offset > 0 || reversalDone(refundId)) fail(409, 'claim_settled', 'Die Rückforderung ist bereits beglichen. Eine Rückzahlung an den Fahrer muss gesondert geklärt werden.');
      if (to !== 'driver' && refundWaiting(refundId)) releaseWaitingRefund(refundId, 0); // ohne Rückholung, BringMove trägt
      if (c.status !== 'waived') {
        run(`UPDATE driver_claims SET status = 'waived', decision_note = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?`,
          `Verantwortung geändert: ${note}`, staff?.label ?? 'System', now(), now(), c.id);
        claimEvent(c.id, 'waived', staff?.label ?? 'System', `Verantwortung geändert: ${note}`);
      }
    }
    run('UPDATE order_refunds SET liability = ?, fee_reversal_cents = 0, earning_reversal_cents = 0, updated_at = ? WHERE id = ?', to, now(), refundId);
    run('INSERT INTO refund_liability_log (refund_id, from_liability, to_liability, reason, actor, created_at) VALUES (?,?,?,?,?,?)', refundId, r!.liability, to, note, staff?.label ?? 'System', now());
    if (to === 'driver') {
      openClaim(staff, o, one('SELECT * FROM order_refunds WHERE id = ?', refundId)!, note, !!b.adjustPayout, days);
    } else if (r!.liability === 'driver' || r!.liability === 'legacy') {
      notify(o.driver_id, { orderId: o.id, type: 'refund_info', title: 'Erstattung neu eingeordnet', important: true, link: { screen: 'driver/earnings' },
        body: `Die Erstattung zu „${o.title}“ wurde neu eingeordnet (Verantwortung: ${LIABILITY_LABEL[to]}). Grund: ${note}. Dein Verdienst aus dieser Fahrt zählt wieder voll.` });
    }
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', o.id, `Verantwortung für Erstattung: ${LIABILITY_LABEL[r!.liability as Liability]} → ${LIABILITY_LABEL[to]}`, now());
    audit(staff, 'Verantwortung für Erstattung geändert', refundId, `${LIABILITY_LABEL[r!.liability as Liability]} → ${LIABILITY_LABEL[to]}: ${note}`);
    const r2 = one('SELECT * FROM order_refunds WHERE id = ?', refundId)!;
    return refundOut(r2, claimOfRefund(refundId));
  });
  if (config.paymentProvider === 'mollie') void processOrderRefunds();
  return out;
}

/* ---------- Rückforderungen: Entscheidungen des Teams ---------- */

/** Bestätigen nach Prüfung – nur mit Belegen und Begründung; optional mit geringerem Betrag */
export function confirmClaim(staff: Staff | null, claimId: string, b: { evidence?: string; note?: string; amountCents?: number }) {
  const evidence = text(b, 'evidence', 10, 1000, 'Bitte nenne die Belege, auf die sich die Entscheidung stützt (mind. 10 Zeichen).');
  const note = text(b, 'note', 5, 500, 'Bitte begründe die Entscheidung (mind. 5 Zeichen).');
  const out = tx(() => {
    const c = one('SELECT * FROM driver_claims WHERE id = ?', claimId) ?? fail(404, 'not_found', 'Rückforderung nicht gefunden.');
    if (!OPEN_CLAIM.includes(c!.status)) fail(409, 'state', 'Diese Rückforderung ist bereits entschieden.');
    // Erst nach Stellungnahme des Fahrers oder nach Ablauf seiner Frist – nie vorher
    if (c!.status === 'review' && c!.statement_due_at && now() < c!.statement_due_at)
      fail(409, 'statement_pending', `Der Fahrer kann noch bis zum ${dateDe(c!.statement_due_at)} Stellung nehmen. Vorher kann nicht entschieden werden – erlassen ist jederzeit möglich.`);
    const again = !!c!.decided_at; // erneute Prüfung nach Widerspruch
    let amount = c!.amount_cents;
    if (b.amountCents != null) {
      const a = Math.round(Number(b.amountCents));
      if (!Number.isFinite(a) || a < 1 || a > c!.amount_cents) fail(400, 'amount', `Der Betrag muss zwischen 0,01 € und ${money(c!.amount_cents)} liegen.`);
      amount = a;
    }
    const held = Math.min(c!.withheld_cents, amount);
    // Mollie: Anteil ist schon beim Kurier und die Erstattung wartet → jetzt (endgültig „Verantwortung Kurier“) dort zurückholen
    const reversed = refundWaiting(c!.refund_id) ? Math.min(amount - held, routedRemaining(c!.order_id)) : 0;
    const withheld = held + reversed;
    const status = amount - withheld <= 0 ? 'settled_order' : 'confirmed';
    run(`UPDATE driver_claims SET amount_cents = ?, withheld_cents = ?, status = ?, evidence = ?, decision_note = ?, decided_by = ?, decided_at = ?, settled_at = ?, updated_at = ? WHERE id = ?`,
      amount, withheld, status, evidence, note, staff?.label ?? 'System', now(), status === 'settled_order' ? now() : null, now(), claimId);
    if (refundWaiting(c!.refund_id)) releaseWaitingRefund(c!.refund_id, reversed);
    const o = one('SELECT id, title FROM orders WHERE id = ?', c!.order_id)!;
    notify(c!.user_id, { orderId: o.id, type: 'claim_confirmed', title: 'Rückforderung nach Prüfung bestätigt', important: true, link: { screen: 'driver/earnings' },
      body: `Zu „${o.title}“: ${money(amount)}. Begründung: ${note}. `
        + (held ? `${money(held)} werden mit dem noch nicht ausgezahlten Verdienst dieser Fahrt verrechnet. ` : '')
        + (reversed ? `${money(reversed)} werden über Mollie von deinem weitergeleiteten Anteil dieser Fahrt zurückgeholt. ` : '')
        + (amount - withheld > 0 ? `Offen: ${money(amount - withheld)}. Du kannst überweisen oder einer Verrechnung mit deiner nächsten Auszahlung ausdrücklich zustimmen. Nichts wird ohne deine Zustimmung verrechnet. ` : '')
        + 'Wenn du nicht einverstanden bist, kannst du widersprechen – dann wird der Fall erneut geprüft.' });
    claimEvent(claimId, again ? 'decision_again' : 'decision', staff?.label ?? 'System', `Bestätigt: ${money(amount)}${reversed ? ` (davon ${money(reversed)} über Mollie zurückgeholt)` : ''} · Begründung: ${note} · Belege: ${evidence}`);
    audit(staff, again ? 'Rückforderung nach erneuter Prüfung bestätigt' : 'Rückforderung bestätigt', claimId, `${money(amount)} · ${note}`);
    return claimOut(one('SELECT * FROM driver_claims WHERE id = ?', claimId)!);
  });
  if (config.paymentProvider === 'mollie') void processOrderRefunds();
  return out;
}

export function waiveClaim(staff: Staff | null, claimId: string, b: { note?: string }) {
  const note = text(b, 'note', 5, 500, 'Bitte begründe den Erlass (mind. 5 Zeichen).');
  const out = tx(() => {
    const c = one('SELECT * FROM driver_claims WHERE id = ?', claimId) ?? fail(404, 'not_found', 'Rückforderung nicht gefunden.');
    if (c!.status === 'waived' || SETTLED_PAID.includes(c!.status) || claimOut(c!).offset > 0) fail(409, 'state', 'Diese Rückforderung kann nicht mehr erlassen werden.');
    if (reversalDone(c!.refund_id)) fail(409, 'claim_settled', 'Der Betrag wurde über Mollie schon beim Kurier zurückgeholt. Eine Rückzahlung an den Kurier muss gesondert geklärt werden.');
    // Mollie: wartende Erstattung geht jetzt ohne Rückholung raus – BringMove trägt sie
    if (refundWaiting(c!.refund_id)) releaseWaitingRefund(c!.refund_id, 0);
    run(`UPDATE driver_claims SET status = 'waived', decision_note = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?`, note, staff?.label ?? 'System', now(), now(), claimId);
    claimEvent(claimId, 'waived', staff?.label ?? 'System', note);
    const o = one('SELECT id, title FROM orders WHERE id = ?', c!.order_id)!;
    notify(c!.user_id, { orderId: o.id, type: 'claim_waived', title: 'Rückforderung erlassen', important: true, link: { screen: 'driver/earnings' },
      body: `Die Rückforderung zu „${o.title}“ wurde erlassen. ${note} Zurückgehaltene Beträge sind wieder verfügbar.` });
    audit(staff, 'Rückforderung erlassen', claimId, note);
    return claimOut(one('SELECT * FROM driver_claims WHERE id = ?', claimId)!);
  });
  if (config.paymentProvider === 'mollie') void processOrderRefunds();
  return out;
}

export function confirmTransfer(staff: Staff | null, claimId: string, b: { note?: string }) {
  const note = text(b, 'note', 5, 300, 'Bitte notiere den Zahlungseingang (mind. 5 Zeichen).');
  return tx(() => {
    const c = one('SELECT * FROM driver_claims WHERE id = ?', claimId) ?? fail(404, 'not_found', 'Rückforderung nicht gefunden.');
    if (c!.status !== 'confirmed') fail(409, 'state', 'Nur eine bestätigte, offene Rückforderung kann als überwiesen markiert werden.');
    run(`UPDATE driver_claims SET status = 'settled_transfer', settled_at = ?, settled_by = ?, decision_note = COALESCE(decision_note, '') || ?, updated_at = ? WHERE id = ?`,
      now(), staff?.label ?? 'System', ` · Überweisung: ${note}`, now(), claimId);
    notify(c!.user_id, { orderId: c!.order_id, type: 'claim_settled', title: 'Überweisung erhalten', link: { screen: 'driver/earnings' }, body: 'Danke – deine Überweisung ist eingegangen. Die Rückforderung ist erledigt.' });
    claimEvent(claimId, 'transfer', staff?.label ?? 'System', note);
    audit(staff, 'Rückforderung: Überweisung erhalten', claimId, note);
    return claimOut(one('SELECT * FROM driver_claims WHERE id = ?', claimId)!);
  });
}

/* ---------- Rückforderungen: Fahrer ---------- */

const ownClaim = (auth: Auth, claimId: string) => {
  const c = one('SELECT * FROM driver_claims WHERE id = ?', claimId);
  if (!c || c.user_id !== auth.userId) fail(404, 'not_found', 'Rückforderung nicht gefunden.');
  return c!;
};
/** Stellungnahme des Fahrers (vor der Entscheidung) bzw. Widerspruch (nach der Entscheidung → erneute Prüfung), jeweils mit eigenen Fotos als Belege */
export function disputeClaim(auth: Auth, claimId: string, b: { text?: string; photoIds?: unknown }) {
  const msg = text(b, 'text', 10, 1000, 'Bitte beschreibe kurz, was passiert ist (mind. 10 Zeichen).');
  const photoIds = Array.isArray(b.photoIds) ? b.photoIds.map(String) : [];
  if (photoIds.length > 5) fail(400, 'photos', 'Bitte höchstens 5 Fotos anhängen.');
  for (const pid of photoIds) if (!one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, auth.userId)) fail(400, 'upload', 'Foto nicht gefunden.');
  return tx(() => {
    const c = ownClaim(auth, claimId);
    if (!['review', 'disputed', 'confirmed', 'settled_order'].includes(c.status)) fail(409, 'state', 'Zu dieser Rückforderung ist keine Stellungnahme (mehr) möglich.');
    if (c.status === 'confirmed' && c.offset_consent_at) fail(409, 'state', 'Du hast der Verrechnung bereits zugestimmt. Bitte wende dich an den Support.');
    const afterDecision = ['confirmed', 'settled_order'].includes(c.status);
    run('INSERT INTO claim_statements (id, claim_id, user_id, text, photo_ids, after_decision, created_at) VALUES (?,?,?,?,?,?,?)', id('cs'), claimId, auth.userId, msg, JSON.stringify(photoIds), afterDecision ? 1 : 0, now());
    // Nach einer Entscheidung: zurück in die Prüfung (zurückgehaltener Verdienst bleibt zurückgehalten, nichts wird verrechnet)
    run(`UPDATE driver_claims SET status = 'disputed', dispute_text = ?, disputed_at = ?, settled_at = CASE WHEN status = 'settled_order' THEN NULL ELSE settled_at END, updated_at = ? WHERE id = ?`, msg, now(), now(), claimId);
    claimEvent(claimId, afterDecision ? 'objection' : 'statement', 'Fahrer', msg + (photoIds.length ? ` (${photoIds.length} Foto${photoIds.length > 1 ? 's' : ''})` : ''));
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', c.order_id, afterDecision ? 'Fahrer hat der Entscheidung zur Rückforderung widersprochen – erneute Prüfung' : 'Fahrer hat zur Rückforderung Stellung genommen', now());
    audit(null, afterDecision ? 'Widerspruch gegen Rückforderung' : 'Stellungnahme zur Rückforderung', claimId, msg);
    return claimOut(one('SELECT * FROM driver_claims WHERE id = ?', claimId)!);
  });
}
export function consentOffset(auth: Auth, claimId: string, b: { confirm?: boolean }) {
  if (config.paymentProvider === 'mollie') fail(409, 'mollie_offset', 'Mit Auszahlung über Mollie ist eine Verrechnung mit späteren Auszahlungen noch nicht möglich. Du kannst den Betrag überweisen – melde dich dazu im Support-Chat.');
  if (b.confirm !== true) fail(400, 'confirm', 'Bitte bestätige die Verrechnung ausdrücklich.');
  return tx(() => {
    const c = ownClaim(auth, claimId);
    if (c.status !== 'confirmed') fail(409, 'state', 'Einer Verrechnung kannst du nur bei einer bestätigten, offenen Rückforderung zustimmen.');
    if (c.offset_consent_at) fail(409, 'state', 'Du hast bereits zugestimmt.');
    run('UPDATE driver_claims SET offset_consent_at = ?, offset_consent_text = ?, updated_at = ? WHERE id = ?', now(), OFFSET_CONSENT_TEXT, now(), claimId);
    claimEvent(claimId, 'offset_consent', 'Fahrer', OFFSET_CONSENT_TEXT);
    audit(null, 'Zustimmung zur Verrechnung', claimId, OFFSET_CONSENT_TEXT);
    return claimOut(one('SELECT * FROM driver_claims WHERE id = ?', claimId)!);
  });
}

/** Offene, verrechenbare Restbeträge (nur mit Zustimmung) – älteste zuerst */
export function consentedOffsets(uid: string) {
  return all(`SELECT * FROM driver_claims WHERE user_id = ? AND status = 'confirmed' AND offset_consent_at IS NOT NULL ORDER BY decided_at, created_at`, uid)
    .map(c => ({ claim: c, open: claimOut(c).open * 100 })).filter(x => x.open > 0);
}
/** Nach einer Auszahlung: vollständig verrechnete Forderungen abschließen */
export function settleOffsets(uid: string) {
  for (const c of all(`SELECT * FROM driver_claims WHERE user_id = ? AND status = 'confirmed' AND offset_consent_at IS NOT NULL`, uid))
    if (claimOut(c).open <= 0) run(`UPDATE driver_claims SET status = 'settled_offset', settled_at = ?, settled_by = 'Auszahlung', updated_at = ? WHERE id = ?`, now(), now(), c.id);
}
/** Auszahlung fehlgeschlagen: darin verrechnete Forderungen wieder öffnen (Zustimmung bleibt bestehen) */
export function reopenOffsets(payoutId: string) {
  for (const it of all(`SELECT DISTINCT claim_id FROM payout_items WHERE payout_id = ? AND kind = 'claim_offset' AND claim_id IS NOT NULL`, payoutId))
    run(`UPDATE driver_claims SET status = 'confirmed', settled_at = NULL, settled_by = NULL, updated_at = ? WHERE id = ? AND status = 'settled_offset'`, now(), it.claim_id);
}

export const claimsOf = (uid: string) => all('SELECT * FROM driver_claims WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', uid).map(c => {
  const o = one('SELECT title FROM orders WHERE id = ?', c.order_id);
  return { ...claimOut(c), title: o?.title ?? '' };
});

/* ---------- Statistik ---------- */
/** Erstattungen eines Zeitraums nach Verantwortung (für Konsole/Cockpit) */
export function refundStats(since: number) {
  const rows = all('SELECT liability, COUNT(*) n, COALESCE(SUM(amount_cents), 0) s FROM order_refunds WHERE created_at >= ? GROUP BY liability', since);
  const byLiability = Object.fromEntries(rows.map(r => [r.liability, { count: r.n, amount: r.s / 100, label: LIABILITY_LABEL[r.liability as Liability] }]));
  return { count: rows.reduce((s, r) => s + r.n, 0), amount: rows.reduce((s, r) => s + r.s, 0) / 100, byLiability };
}

/* ---------- Routen ---------- */
export function registerRefundRoutes(app: FastifyInstance) {
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;
  const P = (req: any) => (req.params ?? {}) as Record<string, string>;
  // Team (Recht payouts.manage)
  app.post('/api/staff/orders/:oid/refunds', async req => refundTransport(requireStaff(req, 'payouts.manage'), P(req).oid, B(req)));
  app.get('/api/staff/orders/:oid/refunds', async req => {
    requireStaff(req, 'payouts.manage');
    const o = one('SELECT * FROM orders WHERE id = ?', P(req).oid) ?? fail(404, 'not_found', 'Auftrag nicht gefunden.');
    const pay = latestPayment(o!.id);
    const m = orderMoney(o!);
    return { ...m, refundable: pay && pay.status === 'captured' ? (pay.amount_cents - (pay.refunded_cents ?? 0)) / 100 : 0, payoutParts: payoutParts(o!.id),
      statementDaysDefault: config.claimStatementDays || null, statementDaysMax: STATEMENT_DAYS_MAX,
      log: all(`SELECT l.* FROM refund_liability_log l JOIN order_refunds r ON r.id = l.refund_id WHERE r.order_id = ? ORDER BY l.id`, o!.id)
        .map(l => ({ refundId: l.refund_id, from: l.from_liability, to: l.to_liability, reason: l.reason, actor: l.actor, at: l.created_at })) };
  });
  app.post('/api/staff/refunds/:rid/liability', async req => setLiability(requireStaff(req, 'payouts.manage'), P(req).rid, B(req)));
  app.get('/api/staff/claims', async req => {
    requireStaff(req, 'payouts.manage'); const st = String((req.query as any).status ?? '');
    return all(`SELECT c.*, o.title, u.first_name, u.last_name FROM driver_claims c JOIN orders o ON o.id = c.order_id JOIN users u ON u.id = c.user_id
      ${st ? 'WHERE c.status = ?' : ''} ORDER BY c.created_at DESC LIMIT 300`, ...(st ? [st] : []))
      .map(c => ({ ...claimOut(c), title: c.title, driver: `${c.first_name} ${c.last_name}`, userId: c.user_id }));
  });
  app.post('/api/staff/claims/:cid/confirm', async req => confirmClaim(requireStaff(req, 'payouts.manage'), P(req).cid, B(req)));
  app.post('/api/staff/claims/:cid/waive', async req => waiveClaim(requireStaff(req, 'payouts.manage'), P(req).cid, B(req)));
  app.post('/api/staff/claims/:cid/transfer', async req => confirmTransfer(requireStaff(req, 'payouts.manage'), P(req).cid, B(req)));
  // Fahrer/Unternehmen (Vertragspartner)
  app.get('/api/driver/claims', async req => claimsOf(requireAuth(req, 'driver').userId));
  app.post('/api/driver/claims/:cid/dispute', async req => disputeClaim(requireAuth(req, 'driver'), P(req).cid, B(req)));
  app.post('/api/driver/claims/:cid/offset', async req => consentOffset(requireAuth(req, 'driver'), P(req).cid, B(req)));
}
