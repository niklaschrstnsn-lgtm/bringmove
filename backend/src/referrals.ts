/* Empfehlungsprogramm „Freunde werben Freunde“ (Plan Stand 3, freigegeben 16.12.2026) – standardmäßig AUS.
 *
 * Schalter (alle müssen passen, sonst ist das Programm vollständig aus):
 *   1. Server: REFERRALS=on (Render) – oder der Testschalter, den es nur in Demo und automatischen Tests gibt
 *      (enableReferralTestMode, keine Umgebungsvariable; in Produktion gesperrt).
 *   2. Echter Zahlungsanbieter (nicht 'test') – außer im Testschalter-Modus.
 *   3. Konsole: „Programm aktiv“ (referral_settings.enabled). Aus = keine neuen Empfehlungen, keine Gutschriften.
 *      Schon gutgeschriebenes Guthaben bleibt einlösbar, solange Schalter 1 und 2 passen.
 *
 * Regeln (fest, nicht in der Konsole änderbar):
 *   - Werber und Geworbener sind Kundenkonten; die Zuordnung entsteht nur bei der Registrierung.
 *   - Qualifiziert: erster Transportauftrag, erstellt innerhalb von 90 Tagen nach der Registrierung, Kundenpreis vor
 *     Guthaben ≥ 25 €, mit Übergabecode zugestellt, Zahlung über echten Anbieter eingezogen, Fahrer ≠ Werber.
 *   - Gutschrift 14 Tage nach der Zustellung (Job), für beide gemeinsam und atomar; Budget ist harte Obergrenze
 *     (max. 150 €, Summe aller budget_cents). Reicht das Budget nicht für beide, gibt es keine Gutschrift (Status 'budget').
 *   - Einlösung nur bei Transportaufträgen, nur auf die Servicepauschale, höchstens die Pauschale je Auftrag.
 *     Fahrerpreis und Fahrerverdienst bleiben unverändert (orders.price_cents, bookEarning).
 *   - Gutschriften verfallen nach 24 Monaten (älteste zuerst verbraucht); Verfall geht NICHT ins Budget zurück.
 *   - Rückabwicklung: berechtigte Reklamation → nur nicht eingelöstes Guthaben zurück, kein Minus, keine Sperre;
 *     nachgewiesener Missbrauch → volle Rückbuchung (Minus möglich) und Sperre.
 *
 * Guthabenbuch (credit_ledger): nur INSERTs, nie UPDATE/DELETE. Jede Gutschrift ist ein „Posten“ (lot_id = eigene id),
 * jede spätere Bewegung verweist auf ihren Posten. Rest eines Postens = Summe seiner Zeilen. Kontostand = Summe aller
 * Zeilen des Nutzers. Eindeutiger Schlüssel `uniq` macht jede Buchung idempotent.
 *
 * Läuft auch in der Browser-Demo: nur node:crypto-Funktionen aus demo/shims, keine weiteren node:*-Module. */
import type { FastifyInstance } from 'fastify';
import { createHmac, randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, str, money } from './domain.ts';
import { notify } from './messaging.ts';
import { paymentListeners, latestPayment } from './payments.ts';
import { refundListeners } from './refunds.ts';
import { orderListeners } from './orders.ts';
import { requireAuth } from './auth.ts';
import { requireStaff, audit, type Staff } from './staff.ts';

/* ---------- feste Regeln ---------- */
export const RULES = {
  minOrderCents: 2500,
  waitDays: 14,
  signupDays: 90,
  expiryMonths: 24,
  maxBudgetCents: 15000, // harte Obergrenze (Freigabe Eigentümer); höher nur per Codeänderung
  maxRewardCents: 500, // je Person
  monthlyCap: 5, // mehr Gutschriften je Werber in 30 Tagen → Prüfung durch das Team
  quickMinutes: 30, // Anfrage bis Zustellung schneller → Prüfung
} as const;
const DAY = 86400_000;

/* ---------- Schalter ---------- */
const state = { test: false };
/** Produktion = alles, was nach echtem Betrieb aussieht. Dort ist der Testschalter gesperrt. */
export function isProductionEnv() {
  const e = (globalThis as any).process?.env ?? {};
  return e.NODE_ENV === 'production' || !!e.LAUNCH_MODE || /^https:\/\//i.test(String(e.PUBLIC_URL ?? '')) || config.paymentProvider !== 'test';
}
/** Testschalter: nur Demo (demo/entry.ts) und automatische Tests. Testzahlungen zählen dann wie echte.
 *  activate: Programm in der Datenbank einschalten (nur Demo/Test). */
export function enableReferralTestMode(opts: { activate?: boolean } = {}) {
  if (isProductionEnv()) throw new Error('Der Testschalter des Empfehlungsprogramms ist in Produktion gesperrt.');
  state.test = true;
  if (opts.activate) run('UPDATE referral_settings SET enabled = 1, updated_at = ?, updated_by = ? WHERE id = 1', now(), 'Testschalter');
}
/** Nur für Tests */
export function disableReferralTestMode() { state.test = false; }
/** Beim Serverstart: Testschalter + Produktion → Start verweigern */
export function assertReferralStartup() {
  if (state.test && isProductionEnv()) throw new Error('Empfehlungsprogramm: Testschalter in Produktion – Start abgebrochen.');
}
/** Schalter 1 + 2: darf das Programm überhaupt laufen (Guthaben einlösen, Konsole einschalten)? */
export function programUnlocked() {
  if (state.test) return !isProductionEnv();
  return config.referralsEnv && config.paymentProvider !== 'test';
}
export const settings = () => one('SELECT * FROM referral_settings WHERE id = 1') ?? { enabled: 0, referrer_cents: 500, referee_cents: 500, budget_cents: 15000 };
/** Schalter 1 + 2 + 3: neue Empfehlungen und Gutschriften */
export const programActive = () => programUnlocked() && !!settings().enabled;
/** Zählt diese Zahlung? Testzahlungen nur im Testschalter-Modus (und nie in Produktion). */
function paymentCounts(p: Row | undefined) {
  if (!p || p.status !== 'captured') return false;
  if (!p.test && p.provider !== 'test') return true;
  return state.test && !isProductionEnv();
}
const testFlag = () => (state.test ? 1 : 0);

/* ---------- Guthabenbuch ---------- */
type Entry = { userId: string; kind: 'bonus' | 'redeem' | 'return' | 'reversal' | 'expire'; amount: number; budget?: number; lot?: string; expiresAt?: number | null; orderId?: string | null; referralId?: string | null; uniq: string; note?: string | null; actor?: string | null };
/** Eine Buchung – idempotent über `uniq`. Liefert die neue Zeilen-ID oder null, wenn es sie schon gab. */
function book(e: Entry): string | null {
  if (one('SELECT 1 FROM credit_ledger WHERE uniq = ?', e.uniq)) return null;
  const rid = id('cl');
  // Zweite Sicherung: In Produktion gibt es keine Testbuchungen
  if (testFlag() && isProductionEnv()) fail(409, 'referrals_test', 'Testbuchungen sind in Produktion gesperrt.');
  run(`INSERT INTO credit_ledger (id, user_id, kind, amount_cents, budget_cents, lot_id, expires_at, order_id, referral_id, uniq, note, actor, test, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, rid, e.userId, e.kind, e.amount, e.budget ?? 0, e.lot ?? rid, e.expiresAt ?? null, e.orderId ?? null, e.referralId ?? null, e.uniq, e.note ?? null, e.actor ?? null, testFlag(), now());
  return rid;
}
export const balanceOf = (uid: string) => (one('SELECT COALESCE(SUM(amount_cents), 0) s FROM credit_ledger WHERE user_id = ?', uid)!.s as number);
const lotRest = (lotId: string) => (one('SELECT COALESCE(SUM(amount_cents), 0) s FROM credit_ledger WHERE lot_id = ?', lotId)!.s as number);
/** Offene Posten (Rest > 0), älteste Ablaufzeit zuerst */
function openLots(uid: string) {
  return all(`SELECT l.id, l.expires_at, (SELECT SUM(x.amount_cents) FROM credit_ledger x WHERE x.lot_id = l.id) rest
    FROM credit_ledger l WHERE l.user_id = ? AND l.kind = 'bonus' ORDER BY l.expires_at, l.created_at`, uid).filter(r => r.rest > 0);
}
/** Einlösbar: Kontostand (nie negativ) – Posten nach Ablauf sind schon verbucht */
export const redeemableOf = (uid: string) => Math.max(0, balanceOf(uid));
/** Budget: verbraucht = Summe budget_cents (Gutschriften minus zurückgegebene, nicht eingelöste Rückbuchungen). Verfall zählt nicht zurück. */
export function budgetUsed() { return one('SELECT COALESCE(SUM(budget_cents), 0) s FROM credit_ledger')!.s as number; }
export function budgetCap() { return Math.min(RULES.maxBudgetCents, Math.max(0, settings().budget_cents)); }
function addMonths(t: number, m: number) { const d = new Date(t); d.setMonth(d.getMonth() + m); return d.getTime(); }

/* ---------- Einlösung (orders.ts → confirmWithOffer) ---------- */
/** Geschätzte Zahlungsgebühr (nur für die Margen-Sicherung): Annahme bis zum Anbietervertrag */
const feeEstimate = (cents: number) => config.paymentFeeFixedCents + Math.round(cents * config.paymentFeePercent / 100);
/** Wie viel Guthaben bei diesem Auftrag angerechnet wird: höchstens die Servicepauschale, und nur so viel, dass
 *  Provision + Rest-Pauschale die geschätzte Zahlungsgebühr decken. Fahrerpreis wird nie berührt. */
export function creditFor(customerId: string, driverCents: number, serviceCentsValue: number) {
  if (!programUnlocked() || serviceCentsValue <= 0) return 0;
  const avail = redeemableOf(customerId);
  if (avail <= 0) return 0;
  const commission = Math.round(driverCents * config.platformFeePercent / 100);
  let credit = Math.min(avail, serviceCentsValue);
  while (credit > 0 && serviceCentsValue - credit + commission < feeEstimate(driverCents + serviceCentsValue - credit)) credit -= 1;
  return Math.max(0, credit);
}
/** Bucht die Einlösung (in der Transaktion der Auftragsbestätigung aufrufen). Älteste Posten zuerst. */
export function redeemForOrder(customerId: string, orderId: string, credit: number, confirmKey: string) {
  if (credit <= 0) return 0;
  let left = Math.min(credit, redeemableOf(customerId));
  let used = 0;
  for (const lot of openLots(customerId)) {
    if (left <= 0) break;
    const take = Math.min(left, lot.rest);
    if (book({ userId: customerId, kind: 'redeem', amount: -take, lot: lot.id, orderId, uniq: `redeem:${orderId}:${confirmKey}:${lot.id}`, note: 'Eingelöst bei Transportauftrag' })) { left -= take; used += take; }
  }
  run('UPDATE orders SET credit_cents = ? WHERE id = ?', used, orderId);
  return used;
}
/** Storno/Freigabe/Erstattung: eingelöstes Guthaben zurückgeben (gleicher Posten → altes Ablaufdatum). Idempotent. */
export function returnCreditForOrder(orderId: string, why: string, clearOrder: boolean) {
  const rows = all(`SELECT * FROM credit_ledger WHERE order_id = ? AND kind = 'redeem'`, orderId);
  let back = 0; // ohne eigene Transaktion: wird auch innerhalb anderer Transaktionen aufgerufen; jede Zeile ist für sich idempotent
  for (const r of rows) if (book({ userId: r.user_id, kind: 'return', amount: -r.amount_cents, lot: r.lot_id, orderId, uniq: `return:${r.id}`, note: why })) back += -r.amount_cents;
  if (clearOrder) run('UPDATE orders SET credit_cents = 0 WHERE id = ?', orderId);
  return back;
}

/* ---------- Registrierung ---------- */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() { const b = randomBytes(6); let c = ''; for (let i = 0; i < 6; i++) c += CODE_CHARS[b[i] % CODE_CHARS.length]; return c; }
export function codeOf(uid: string) {
  const u = one('SELECT referral_code FROM users WHERE id = ?', uid);
  if (u?.referral_code) return u.referral_code as string;
  for (let i = 0; i < 10; i++) {
    const c = newCode();
    if (one('SELECT 1 FROM users WHERE referral_code = ?', c)) continue;
    run('UPDATE users SET referral_code = ? WHERE id = ? AND referral_code IS NULL', c, uid);
    return one('SELECT referral_code FROM users WHERE id = ?', uid)!.referral_code as string;
  }
  fail(500, 'code', 'Code konnte nicht erzeugt werden.');
}
const blocked = (uid: string) => !!one('SELECT 1 FROM referral_blocks WHERE user_id = ?', uid);
/** Bei der Registrierung eines Kunden (in der Transaktion von createAccount). Ungültige Codes werden ignoriert. */
export function attachReferral(newUserId: string, role: string, rawCode: unknown) {
  if (role !== 'customer' || !programActive()) return null;
  const code = String(rawCode ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  const ref = one(`SELECT id FROM users WHERE referral_code = ? AND role = 'customer' AND deleted_at IS NULL`, code);
  if (!ref || ref.id === newUserId || blocked(ref.id)) return null;
  if (one('SELECT 1 FROM referrals WHERE referee_id = ?', newUserId)) return null;
  const rid = id('rf');
  run(`INSERT INTO referrals (id, referrer_id, referee_id, code, status, test, created_at, updated_at) VALUES (?,?,?,?, 'pending', ?, ?, ?)`, rid, ref.id, newUserId, code, testFlag(), now(), now());
  return rid;
}

/* ---------- Qualifikation (Auftrag zugestellt) ---------- */
const phoneHash = (phone: string) => createHmac('sha256', 'bm-referral:' + config.jwtSecret).update(phone.replace(/\s/g, '')).digest('hex');
function reviewFlags(r: Row, o: Row) {
  const flags: string[] = [];
  const sameAddr = one(`SELECT 1 FROM orders WHERE customer_id = ? AND lower(drop_street) = lower(?) AND drop_zip = ? AND created_at > ?`, r.referrer_id, o.drop_street, o.drop_zip, now() - 90 * DAY);
  if (sameAddr) flags.push('Gleiche Lieferadresse wie beim Werber');
  if (o.delivered_at - o.created_at < RULES.quickMinutes * 60_000) flags.push('Sehr schneller Ablauf (unter 30 Minuten)');
  const recent = one(`SELECT COUNT(*) n FROM referrals WHERE referrer_id = ? AND status = 'granted' AND granted_at > ?`, r.referrer_id, now() - 30 * DAY)!.n;
  if (recent >= RULES.monthlyCap) flags.push(`Mehr als ${RULES.monthlyCap} Gutschriften für diesen Werber in 30 Tagen`);
  return flags.length ? flags.join(' · ') : null;
}
/** Warum dieser Auftrag (noch) nicht zählt – null = zählt */
export function disqualify(r: Row, o: Row): string | null {
  const referee = one('SELECT * FROM users WHERE id = ?', r.referee_id)!;
  const referrer = one('SELECT * FROM users WHERE id = ?', r.referrer_id)!;
  if (o.customer_id !== r.referee_id) return 'Nicht der Auftrag des Geworbenen';
  if (o.status !== 'delivered') return 'Nicht zugestellt';
  if (o.created_at > referee.created_at + RULES.signupDays * DAY) return 'Auftrag erst nach 90 Tagen erstellt';
  if ((o.price_cents ?? 0) + (o.service_cents ?? 0) < RULES.minOrderCents) return 'Unter dem Mindestwert von 25 €';
  if (!paymentCounts(latestPayment(o.id))) return 'Keine echte, eingezogene Zahlung';
  if (o.driver_id === r.referrer_id || o.assigned_driver_id === r.referrer_id) return 'Fahrer ist der Werber';
  if (!referee.phone_verified || !referee.phone) return 'Handynummer nicht bestätigt';
  if (referrer.phone && referrer.phone === referee.phone) return 'Gleiche Handynummer wie der Werber';
  if (one('SELECT 1 FROM referral_phone_hashes WHERE hash = ?', phoneHash(referee.phone))) return 'Handynummer hat schon eine Prämie erhalten';
  if (blocked(r.referee_id) || blocked(r.referrer_id)) return 'Vom Programm gesperrt';
  return null;
}
export function onDelivered(o: Row) {
  if (!programUnlocked()) return;
  const r = one(`SELECT * FROM referrals WHERE referee_id = ? AND status = 'pending'`, o.customer_id);
  if (!r || disqualify(r, o)) return;
  const flag = reviewFlags(r, o);
  // Bedingung im UPDATE: nur ein Ereignis kann den Status von 'pending' wechseln (doppelte Ereignisse → nichts)
  run(`UPDATE referrals SET status = 'waiting', order_id = ?, delivered_at = ?, due_at = ?, flag = ?, updated_at = ? WHERE id = ? AND status = 'pending'`,
    o.id, o.delivered_at, o.delivered_at + RULES.waitDays * DAY, flag, now(), r.id);
}

/* ---------- Gutschrift (Job, nach der Wartefrist) ---------- */
type GrantResult = 'granted' | 'budget' | 'review' | 'inactive' | 'skip' | 'rejected';
/** Eine Empfehlung gutschreiben – atomar: beide oder keiner, Budget wird in derselben Transaktion geprüft. */
export function grant(referralId: string, opts: { approvedBy?: Staff | null } = {}): GrantResult {
  if (!programActive()) return 'inactive';
  let result: GrantResult = 'skip';
  let notifyIds: { referrer: string; referee: string; a: number; b: number } | null = null;
  tx(() => {
    const r = one('SELECT * FROM referrals WHERE id = ?', referralId);
    if (!r || !['waiting', 'budget', 'review'].includes(r.status)) return;
    if (r.status === 'review' && !opts.approvedBy) return;
    const o = one('SELECT * FROM orders WHERE id = ?', r.order_id);
    const why = o ? disqualify(r, o) : 'Auftrag fehlt';
    if (why) {
      run(`UPDATE referrals SET status = 'rejected', reason = ?, closed_at = ?, updated_at = ? WHERE id = ?`, why, now(), now(), r.id);
      result = 'rejected'; return;
    }
    // Offener Fall zum Auftrag → Prüfung durch das Team
    if (!opts.approvedBy && (r.flag || one('SELECT 1 FROM cases WHERE order_id = ? AND step < 4', r.order_id))) {
      if (r.status !== 'review') run(`UPDATE referrals SET status = 'review', reason = COALESCE(flag, 'Offener Fall zum Auftrag'), updated_at = ? WHERE id = ?`, now(), r.id);
      result = 'review'; return;
    }
    const s = settings();
    const a = Math.min(RULES.maxRewardCents, s.referrer_cents), b = Math.min(RULES.maxRewardCents, s.referee_cents);
    if (budgetUsed() + a + b > budgetCap()) {
      if (r.status !== 'budget') run(`UPDATE referrals SET status = 'budget', updated_at = ? WHERE id = ?`, now(), r.id);
      result = 'budget'; return;
    }
    const exp = addMonths(now(), RULES.expiryMonths);
    const actor = opts.approvedBy?.label ?? 'System';
    const okA = a > 0 ? book({ userId: r.referrer_id, kind: 'bonus', amount: a, budget: a, expiresAt: exp, orderId: r.order_id, referralId: r.id, uniq: `bonus:${r.id}:${r.order_id}:referrer`, note: 'Prämie: Freund geworben', actor }) : 'x';
    const okB = b > 0 ? book({ userId: r.referee_id, kind: 'bonus', amount: b, budget: b, expiresAt: exp, orderId: r.order_id, referralId: r.id, uniq: `bonus:${r.id}:${r.order_id}:referee`, note: 'Prämie: über Empfehlung zu BringMove', actor }) : 'x';
    if (!okA && !okB) return; // schon gebucht (doppelter Aufruf)
    const ph = one('SELECT phone FROM users WHERE id = ?', r.referee_id)?.phone;
    if (ph) run('INSERT OR IGNORE INTO referral_phone_hashes (hash, created_at) VALUES (?, ?)', phoneHash(ph), now());
    run(`UPDATE referrals SET status = 'granted', granted_at = ?, reason = NULL, updated_at = ? WHERE id = ?`, now(), now(), r.id);
    result = 'granted';
    notifyIds = { referrer: r.referrer_id, referee: r.referee_id, a, b };
  });
  if (notifyIds) {
    const n = notifyIds as { referrer: string; referee: string; a: number; b: number };
    const name = (uid: string) => one('SELECT first_name FROM users WHERE id = ?', uid)?.first_name ?? '';
    if (n.a > 0) notify(n.referrer, { type: 'referral_credit', title: `${money(n.a)} Guthaben für dich`, body: `${name(n.referee)} hat über deine Empfehlung den ersten Transport gebucht. Das Guthaben wird bei deinen nächsten Transporten auf die Servicepauschale angerechnet.`, link: { screen: 'referrals' } });
    if (n.b > 0) notify(n.referee, { type: 'referral_credit', title: `${money(n.b)} Guthaben für dich`, body: 'Danke, dass du über eine Empfehlung zu BringMove gekommen bist. Das Guthaben wird bei deinen nächsten Transporten auf die Servicepauschale angerechnet.', link: { screen: 'referrals' } });
  }
  return result;
}

/* ---------- Rückabwicklung ---------- */
export type ReversalCase = 'complaint' | 'abuse';
/** Gutschrift eines Postens zurückbuchen. complaint: nur noch nicht eingelöster Rest, kein Minus.
 *  abuse: die volle Prämie (auch schon eingelöstes → Minus möglich). Budget erhält nur den nicht eingelösten Teil zurück. */
function reverseLot(lot: Row, kind: ReversalCase, note: string, actor: string, key: string) {
  const rest = lotRest(lot.id);
  const unused = Math.max(0, Math.min(rest, balanceOf(lot.user_id)));
  if (kind === 'complaint') {
    if (unused <= 0) return 0;
    book({ userId: lot.user_id, kind: 'reversal', amount: -unused, budget: -unused, lot: lot.id, orderId: lot.order_id, referralId: lot.referral_id, uniq: key, note, actor });
    return unused;
  }
  // Missbrauch: Posten insgesamt auf „minus eingelöst“ bringen = volle Prämie zurück, abzüglich bereits Verfallenem/Zurückgebuchtem
  const already = one(`SELECT COALESCE(SUM(amount_cents), 0) s FROM credit_ledger WHERE lot_id = ? AND kind IN ('reversal','expire')`, lot.id)!.s as number;
  const amount = lot.amount_cents + already; // noch zurückzubuchen
  if (amount <= 0) return 0;
  book({ userId: lot.user_id, kind: 'reversal', amount: -amount, budget: -Math.max(0, Math.min(rest, amount)), lot: lot.id, orderId: lot.order_id, referralId: lot.referral_id, uniq: key, note, actor });
  return amount;
}
/** Qualifizierender Auftrag wurde (ganz) erstattet oder Missbrauch festgestellt.
 *  Vor der Gutschrift: keine Gutschrift. Nach der Gutschrift: Rückbuchung bei beiden. */
export function reverseReferral(referralId: string, kind: ReversalCase, reason: string, actor: Staff | null, opts: { blockReferrer?: boolean } = {}) {
  const label = actor?.label ?? 'System';
  let out = { status: '', reversed: 0 };
  tx(() => {
    const r = one('SELECT * FROM referrals WHERE id = ?', referralId) ?? fail(404, 'not_found', 'Empfehlung nicht gefunden.');
    const signupOpen = (one('SELECT created_at FROM users WHERE id = ?', r!.referee_id)!.created_at as number) + RULES.signupDays * DAY > now();
    let reversed = 0;
    if (r!.status === 'granted') {
      const lots = all(`SELECT * FROM credit_ledger WHERE referral_id = ? AND kind = 'bonus' AND order_id = ?`, r!.id, r!.order_id);
      for (const lot of lots) reversed += reverseLot(lot, kind, (kind === 'abuse' ? 'Rückbuchung wegen Missbrauch: ' : 'Rückbuchung nach Reklamation: ') + reason, label, `reversal:${lot.id}:${kind}`);
    }
    // Reklamation: Empfehlung bleibt offen, solange die 90 Tage laufen (nächster Auftrag kann zählen). Missbrauch: endgültig.
    const status = kind === 'abuse' ? 'reversed' : (r!.status === 'granted' ? (signupOpen ? 'pending' : 'reversed') : (signupOpen ? 'pending' : 'rejected'));
    run(`UPDATE referrals SET status = ?, reason = ?, order_id = CASE WHEN ? = 'pending' THEN NULL ELSE order_id END, due_at = CASE WHEN ? = 'pending' THEN NULL ELSE due_at END,
         closed_at = CASE WHEN ? = 'pending' THEN NULL ELSE ? END, updated_at = ? WHERE id = ?`, status, reason, status, status, status, now(), now(), r!.id);
    // Berechtigte Reklamation: Prämie gilt als nicht erhalten → Handynummer darf erneut zählen (bei Missbrauch bleibt der Eintrag)
    if (kind === 'complaint' && r!.status === 'granted') {
      const ph = one('SELECT phone FROM users WHERE id = ?', r!.referee_id)?.phone;
      if (ph) run('DELETE FROM referral_phone_hashes WHERE hash = ?', phoneHash(ph));
    }
    if (kind === 'abuse') {
      run('INSERT OR IGNORE INTO referral_blocks (user_id, reason, actor, created_at) VALUES (?,?,?,?)', r!.referee_id, reason, label, now());
      if (opts.blockReferrer) run('INSERT OR IGNORE INTO referral_blocks (user_id, reason, actor, created_at) VALUES (?,?,?,?)', r!.referrer_id, reason, label, now());
    }
    out = { status, reversed };
  });
  audit(actor, kind === 'abuse' ? 'Empfehlung: Missbrauch festgestellt' : 'Empfehlung: Rückbuchung nach Reklamation', referralId, `${reason}${out.reversed ? ` · ${money(out.reversed)} zurückgebucht` : ''}`);
  return out;
}
/** Erstattung eines Auftrags (ganz: refundedCents = null). Teilerstattung: zählt weiter, solange der Rest ≥ 25 € ist. */
export function onOrderRefund(orderId: string, opts: { refundedCents?: number | null; kind?: ReversalCase; reason?: string; actor?: Staff | null } = {}) {
  const r = one(`SELECT * FROM referrals WHERE order_id = ? AND status IN ('waiting','budget','review','granted')`, orderId);
  if (!r) return null;
  const o = one('SELECT price_cents, service_cents FROM orders WHERE id = ?', orderId)!;
  const full = opts.refundedCents == null;
  const rest = (o.price_cents ?? 0) + (o.service_cents ?? 0) - (opts.refundedCents ?? 0);
  if (!full && rest >= RULES.minOrderCents && opts.kind !== 'abuse') return { status: r.status, reversed: 0 };
  return reverseReferral(r.id, opts.kind ?? 'complaint', opts.reason ?? (full ? 'Auftrag erstattet' : 'Teilerstattung unter 25 €'), opts.actor ?? null);
}

/* ---------- Jobs ---------- */
/** Fällige Gutschriften, abgelaufene Empfehlungen, Verfall und Erinnerungen. Gibt Zähler zurück (für Tests). */
export function referralTick() {
  const out = { granted: 0, expired: 0, lapsed: 0, reminded: 0 };
  if (programUnlocked()) {
    // Gutschriften (älteste zuerst; 'budget' wartet weiter)
    for (const r of all(`SELECT id FROM referrals WHERE status IN ('waiting','budget') AND due_at <= ? ORDER BY due_at`, now()))
      if (grant(r.id) === 'granted') out.granted++;
  }
  // Empfehlungen ohne Auftrag innerhalb von 90 Tagen (laufende, rechtzeitig erstellte Aufträge zählen noch)
  for (const r of all(`SELECT r.id, r.referee_id, u.created_at signup FROM referrals r JOIN users u ON u.id = r.referee_id WHERE r.status = 'pending' AND u.created_at <= ?`, now() - RULES.signupDays * DAY)) {
    const running = one(`SELECT 1 FROM orders WHERE customer_id = ? AND created_at <= ? AND status IN ('open','confirmed','at_pickup','in_transit','at_dropoff')`, r.referee_id, r.signup + RULES.signupDays * DAY);
    if (running) continue;
    run(`UPDATE referrals SET status = 'expired', reason = 'Kein Auftrag innerhalb von 90 Tagen', closed_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'`, now(), now(), r.id);
    out.expired++;
  }
  // Verfall nach 24 Monaten: Rest eines Postens (nie mehr als der Kontostand) – geht NICHT ins Budget zurück
  for (const lot of all(`SELECT * FROM credit_ledger WHERE kind = 'bonus' AND expires_at <= ?`, now())) {
    const amount = Math.max(0, Math.min(lotRest(lot.id), balanceOf(lot.user_id)));
    if (amount > 0 && book({ userId: lot.user_id, kind: 'expire', amount: -amount, lot: lot.id, uniq: `expire:${lot.id}`, note: 'Verfallen (24 Monate)' })) out.lapsed++;
  }
  // Erinnerung 30 Tage vor Ablauf (einmal je Posten)
  for (const lot of all(`SELECT l.* FROM credit_ledger l LEFT JOIN credit_reminders c ON c.lot_id = l.id WHERE l.kind = 'bonus' AND c.lot_id IS NULL AND l.expires_at > ? AND l.expires_at <= ?`, now(), now() + 30 * DAY)) {
    const rest = Math.min(lotRest(lot.id), balanceOf(lot.user_id));
    run('INSERT OR IGNORE INTO credit_reminders (lot_id, sent_at) VALUES (?, ?)', lot.id, now());
    if (rest > 0) { notify(lot.user_id, { type: 'credit_expiring', title: 'Dein Guthaben läuft bald ab', body: `${money(rest)} Guthaben verfallen am ${new Date(lot.expires_at).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })}. Es wird bei deinem nächsten Transport automatisch angerechnet.`, link: { screen: 'referrals' } }); out.reminded++; }
  }
  // Datenschutz: Handynummer-Hashes nach 24 Monaten löschen
  run('DELETE FROM referral_phone_hashes WHERE created_at < ?', addMonths(now(), -RULES.expiryMonths));
  return out;
}

/* ---------- Ausgaben ---------- */
const STATUS_LABEL: Record<string, string> = { pending: 'Angemeldet', waiting: 'Erster Transport erledigt – Wartefrist läuft', budget: 'Wartet auf Budget', review: 'In Prüfung', granted: 'Erfolgreich', rejected: 'Nicht berücksichtigt', expired: 'Abgelaufen', reversed: 'Zurückgebucht' };
const KIND_LABEL: Record<string, string> = { bonus: 'Prämie', redeem: 'Eingelöst', return: 'Zurückgegeben', reversal: 'Rückbuchung', expire: 'Verfallen' };
export function creditOut(uid: string) {
  return {
    balance: balanceOf(uid) / 100,
    redeemable: redeemableOf(uid) / 100,
    lots: openLots(uid).map(l => ({ rest: Math.min(l.rest, redeemableOf(uid)) / 100, expiresAt: l.expires_at })),
    ledger: all('SELECT kind, amount_cents, note, order_id, created_at FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100', uid)
      .map(e => ({ kind: e.kind, label: KIND_LABEL[e.kind], amount: e.amount_cents / 100, note: e.note, orderId: e.order_id, at: e.created_at })),
  };
}
/** Für /api/me: Programm sichtbar + einlösbares Guthaben */
export function meReferral(uid: string, role: string) {
  if (role !== 'customer' || !programUnlocked()) return null;
  const active = !!settings().enabled;
  const credit = redeemableOf(uid);
  if (!active && credit <= 0) return null;
  return { active: active && !blocked(uid), credit: credit / 100, perOrderMax: config.serviceFeeCents / 100 };
}
export function referralsOut(uid: string) {
  const s = settings();
  const code = codeOf(uid);
  const refs = all(`SELECT r.status, r.created_at, r.granted_at, u.first_name FROM referrals r JOIN users u ON u.id = r.referee_id WHERE r.referrer_id = ? ORDER BY r.created_at DESC LIMIT 100`, uid);
  return {
    active: !!s.enabled && !blocked(uid),
    code, link: `${config.publicUrl}/app/register?ref=${code}`,
    referrerReward: Math.min(RULES.maxRewardCents, s.referrer_cents) / 100, refereeReward: Math.min(RULES.maxRewardCents, s.referee_cents) / 100,
    rules: { minOrder: RULES.minOrderCents / 100, waitDays: RULES.waitDays, signupDays: RULES.signupDays, expiryMonths: RULES.expiryMonths, perOrderMax: config.serviceFeeCents / 100 },
    referrals: refs.map(r => ({ firstName: r.first_name, status: r.status, label: STATUS_LABEL[r.status], at: r.created_at, grantedAt: r.granted_at })),
    stats: { open: refs.filter(r => ['pending', 'waiting', 'budget', 'review'].includes(r.status)).length, successful: refs.filter(r => r.status === 'granted').length },
    credit: creditOut(uid),
  };
}

/* ---------- Konsole ---------- */
const sum = (sql: string, ...p: any[]) => (one(sql, ...p)!.s as number) / 100;
export function staffOverview() {
  const s = settings();
  const used = budgetUsed();
  const name = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? `${u.first_name} ${u.last_name}` : '–'; };
  return {
    unlocked: programUnlocked(), test: state.test, envSwitch: config.referralsEnv, paymentProvider: config.paymentProvider,
    settings: { enabled: !!s.enabled, referrerReward: s.referrer_cents / 100, refereeReward: s.referee_cents / 100, budget: s.budget_cents / 100, maxBudget: RULES.maxBudgetCents / 100, maxReward: RULES.maxRewardCents / 100, updatedAt: s.updated_at, updatedBy: s.updated_by },
    rules: { minOrder: RULES.minOrderCents / 100, waitDays: RULES.waitDays, signupDays: RULES.signupDays, expiryMonths: RULES.expiryMonths },
    stats: {
      successful: one(`SELECT COUNT(*) n FROM referrals WHERE status = 'granted'`)!.n,
      byStatus: Object.fromEntries(all('SELECT status, COUNT(*) n FROM referrals GROUP BY status').map(r => [r.status, r.n])),
      granted: sum(`SELECT COALESCE(SUM(amount_cents),0) s FROM credit_ledger WHERE kind = 'bonus'`),
      redeemed: -sum(`SELECT COALESCE(SUM(amount_cents),0) s FROM credit_ledger WHERE kind IN ('redeem','return')`),
      expired: -sum(`SELECT COALESCE(SUM(amount_cents),0) s FROM credit_ledger WHERE kind = 'expire'`),
      reversed: -sum(`SELECT COALESCE(SUM(amount_cents),0) s FROM credit_ledger WHERE kind = 'reversal'`),
      outstanding: sum(`SELECT COALESCE(SUM(b),0) s FROM (SELECT MAX(SUM(amount_cents),0) b FROM credit_ledger GROUP BY user_id)`), // offene Verpflichtung
      budgetUsed: used / 100, budgetLeft: Math.max(0, budgetCap() - used) / 100,
    },
    referrals: all('SELECT * FROM referrals ORDER BY updated_at DESC LIMIT 200').map(r => ({
      id: r.id, referrer: name(r.referrer_id), referrerId: r.referrer_id, referee: name(r.referee_id), refereeId: r.referee_id, status: r.status, label: STATUS_LABEL[r.status],
      orderId: r.order_id, flag: r.flag, reason: r.reason, dueAt: r.due_at, grantedAt: r.granted_at, createdAt: r.created_at, test: !!r.test,
    })),
    blocks: all('SELECT * FROM referral_blocks ORDER BY created_at DESC').map(b => ({ userId: b.user_id, name: name(b.user_id), reason: b.reason, actor: b.actor, at: b.created_at })),
  };
}
export function saveSettings(actor: Staff, b: Record<string, any>) {
  const cur = settings();
  const cents = (v: unknown, max: number, label: string) => {
    if (v == null) return null;
    const n = Math.round(Number(v) * 100);
    if (!Number.isFinite(n) || n < 0 || n > max) fail(400, 'validation', `${label}: erlaubt sind 0 bis ${money(max)}.`);
    return n;
  };
  const enabled = b.enabled == null ? !!cur.enabled : b.enabled === true;
  if (enabled && !cur.enabled) {
    if (actor.role !== 'owner') fail(403, 'forbidden', 'Einschalten darf nur der Inhaber.');
    if (!programUnlocked()) fail(409, 'referrals_locked', 'Das Programm ist serverseitig gesperrt: Es braucht REFERRALS=on und einen echten Zahlungsanbieter.');
  }
  const a = cents(b.referrerReward, RULES.maxRewardCents, 'Prämie Werber') ?? cur.referrer_cents;
  const c = cents(b.refereeReward, RULES.maxRewardCents, 'Prämie Neukunde') ?? cur.referee_cents;
  const budget = cents(b.budget, RULES.maxBudgetCents, 'Budget') ?? cur.budget_cents;
  run('UPDATE referral_settings SET enabled = ?, referrer_cents = ?, referee_cents = ?, budget_cents = ?, updated_at = ?, updated_by = ? WHERE id = 1', enabled ? 1 : 0, a, c, budget, now(), actor.label);
  audit(actor, 'Empfehlungsprogramm: Einstellungen', null, `aktiv ${enabled ? 'ja' : 'nein'} · Werber ${money(a)} · Neukunde ${money(c)} · Budget ${money(budget)}`);
  return staffOverview();
}

/* ---------- Routen + Ereignisse ---------- */
export function registerReferrals(app: FastifyInstance) {
  assertReferralStartup();
  orderListeners.push((o, what) => { if (what === 'delivered') onDelivered(o); });
  paymentListeners.push((orderId, what) => {
    // Eingelöstes Guthaben zurückgeben; bei Freigabe (Storno vor Abholung) zählt der Auftrag danach ohne Guthaben neu
    if (one(`SELECT 1 FROM credit_ledger WHERE order_id = ? AND kind = 'redeem'`, orderId)) returnCreditForOrder(orderId, what === 'released' ? 'Auftrag storniert' : 'Auftrag erstattet', what === 'released');
  });
  // Erstattungen laufen über refunds.ts (voll oder teilweise): bei Vollerstattung Guthaben zurück; Prämie je nach Rest bzw. Missbrauch rückbuchen
  refundListeners.push(e => {
    if (e.full && one(`SELECT 1 FROM credit_ledger WHERE order_id = ? AND kind = 'redeem'`, e.orderId)) returnCreditForOrder(e.orderId, 'Auftrag erstattet', false);
    onOrderRefund(e.orderId, { refundedCents: e.full ? null : e.refundedCents, kind: e.body.referralCase === 'abuse' ? 'abuse' : 'complaint', reason: `Erstattung: ${e.body.reason ?? ''}`.trim(), actor: e.staff });
  });
  const P = (req: any) => req.params as Record<string, string>;
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;

  app.get('/api/referrals', async req => {
    const auth = requireAuth(req);
    if (auth.role !== 'customer') fail(403, 'customers_only', 'Freunde werben können zurzeit nur Kundenkonten.');
    if (!programUnlocked() || (!settings().enabled && redeemableOf(auth.userId) <= 0)) fail(404, 'referrals_off', 'Das Empfehlungsprogramm ist zurzeit nicht aktiv.');
    return referralsOut(auth.userId);
  });

  app.get('/api/staff/referrals', async req => { requireStaff(req, 'stats.read'); return staffOverview(); });
  app.put('/api/staff/referrals/settings', async req => saveSettings(requireStaff(req, 'referrals.manage'), B(req)));
  app.post('/api/staff/referrals/:rid/approve', async req => {
    const s = requireStaff(req, 'referrals.manage');
    const r = one('SELECT status FROM referrals WHERE id = ?', P(req).rid) ?? fail(404, 'not_found', 'Empfehlung nicht gefunden.');
    if (r!.status !== 'review') fail(409, 'state', 'Nur Empfehlungen in Prüfung können freigegeben werden.');
    const res = grant(P(req).rid, { approvedBy: s });
    audit(s, 'Empfehlung freigegeben', P(req).rid, res);
    if (res === 'budget') fail(409, 'budget', 'Das Budget reicht nicht mehr für beide Prämien. Die Empfehlung wartet auf Budget.');
    if (res === 'inactive') fail(409, 'inactive', 'Das Programm ist ausgeschaltet.');
    return staffOverview();
  });
  app.post('/api/staff/referrals/:rid/reject', async req => {
    const s = requireStaff(req, 'referrals.manage'); const reason = str(B(req), 'reason', { min: 5, max: 200 });
    const r = one('SELECT status FROM referrals WHERE id = ?', P(req).rid) ?? fail(404, 'not_found', 'Empfehlung nicht gefunden.');
    if (!['pending', 'waiting', 'budget', 'review'].includes(r!.status)) fail(409, 'state', 'Diese Empfehlung ist schon abgeschlossen.');
    run(`UPDATE referrals SET status = 'rejected', reason = ?, closed_at = ?, updated_at = ? WHERE id = ?`, reason, now(), now(), P(req).rid);
    audit(s, 'Empfehlung abgelehnt', P(req).rid, reason);
    return staffOverview();
  });
  app.post('/api/staff/referrals/:rid/reverse', async req => {
    const s = requireStaff(req, 'referrals.manage'); const b = B(req);
    const reason = str(b, 'reason', { min: 5, max: 200 });
    const kind: ReversalCase = b.kind === 'abuse' ? 'abuse' : 'complaint';
    if (kind === 'abuse' && s.role !== 'owner' && s.role !== 'admin') fail(403, 'forbidden', 'Keine Berechtigung.');
    reverseReferral(P(req).rid, kind, reason, s, { blockReferrer: b.blockReferrer === true });
    return staffOverview();
  });
  app.post('/api/staff/referrals/block/:uid', async req => {
    const s = requireStaff(req, 'referrals.manage'); const reason = str(B(req), 'reason', { min: 5, max: 200 });
    one('SELECT 1 FROM users WHERE id = ?', P(req).uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    run('INSERT OR REPLACE INTO referral_blocks (user_id, reason, actor, created_at) VALUES (?,?,?,?)', P(req).uid, reason, s.label, now());
    audit(s, 'Empfehlungsprogramm: Konto gesperrt', P(req).uid, reason);
    return staffOverview();
  });
  app.delete('/api/staff/referrals/block/:uid', async req => {
    const s = requireStaff(req, 'referrals.manage');
    run('DELETE FROM referral_blocks WHERE user_id = ?', P(req).uid);
    audit(s, 'Empfehlungsprogramm: Sperre aufgehoben', P(req).uid);
    return staffOverview();
  });
}
