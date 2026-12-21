/* Fahrer-Verdienst, Auszahlungskonto (IBAN) und Auszahlungen */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { fail, str, money, berlinDate, addDays } from './domain.ts';
import { verifyPassword, type Auth } from './auth.ts';
import { notify } from './messaging.ts';
import { uploadUrl } from './orders.ts';
import { companyName } from './company.ts';
import { earningCounts, earningForBalance, orderMoney, consentedOffsets, settleOffsets, reopenOffsets, claimsOf, payoutParts } from './refunds.ts';
import { directMode } from './pricing.ts';
import { paymentBasis, BASIS_LABEL, type PaymentBasis } from './payments.ts';
import { audit, type Staff } from './staff.ts';
import { sepaKeyStatus, sealSepaExport, openSepaExport, sha256 } from './sepa-crypto.ts';

/* ---------- IBAN ---------- */
export function normIban(raw: string) { return raw.replace(/\s+/g, '').toUpperCase(); }
/** ISO 13616 Prüfsumme (mod 97) + deutsche Länge */
export function validIban(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('DE') && iban.length !== 22) return false;
  const re = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let rest = 0; for (const ch of re) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
}
export const maskIban = (iban: string) => `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;
const key = () => createHash('sha256').update(config.payoutKey).digest();
export function encrypt(text: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64url')).join('.');
}
export function decrypt(blob: string) {
  const [iv, tag, enc] = blob.split('.').map(s => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

/* ---------- Verdienst ---------- */
/** Bei Übergabe: Plattformgebühr abziehen und Fahrerverdienst festschreiben */
/** Provisionssatz eines Auftrags: festgeschrieben bei Bestätigung, ältere Aufträge ohne Wert nach aktuellem Satz. */
export function feePercentOf(o: { fee_percent?: number | null }) { return o.fee_percent ?? config.platformFeePercent; }

export function bookEarning(orderId: string) {
  const o = one('SELECT price_cents, fee_percent FROM orders WHERE id = ?', orderId)!;
  const fee = Math.round(o.price_cents * feePercentOf(o) / 100);
  run('UPDATE orders SET fee_cents = ?, driver_earning_cents = ? WHERE id = ?', fee, o.price_cents - fee, orderId);
  return o.price_cents - fee;
}

/** Verdienst ist zurückgehalten, solange zu dem Auftrag ein Support-Fall offen ist.
 *  Erstattungen (refunds.ts) ändern die festgeschriebenen Werte nie; `net` ist der Verdienst nach Altfall-Rücknahmen und
 *  zurückgehaltenen Anteilen aus Rückforderungen. Bereits ausgezahlte Beträge werden nie nachträglich vom Guthaben abgezogen. */
function earningsRows(uid: string) {
  return all(`SELECT o.id, o.title, o.image, o.price_cents, o.fee_cents, o.service_cents, o.driver_earning_cents, o.delivered_at,
      EXISTS (SELECT 1 FROM cases c WHERE c.order_id = o.id AND c.step < 4) AS held
    FROM orders o WHERE o.driver_id = ? AND o.status = 'delivered' AND o.driver_earning_cents IS NOT NULL ORDER BY o.delivered_at DESC`, uid)
    .filter(r => earningCounts(r.id)) // eingezogen oder (teil)erstattet; alte Aufträge ohne Zahlungsdatensatz zählen wie bisher
    .map((r): Row => { const e = earningForBalance(r); return { ...r, net: e.net, inReview: e.inReview, basis: paymentBasis(r.id).basis }; });
}
/** Mit Zustimmung verrechnete Beträge aus Auszahlungen, die nicht fehlgeschlagen sind */
const offsetTotal = (uid: string) => one(`SELECT COALESCE(SUM(i.amount_cents), 0) s FROM payout_items i JOIN payouts p ON p.id = i.payout_id
  WHERE p.user_id = ? AND p.status != 'failed' AND i.kind = 'claim_offset'`, uid)!.s as number;
export function balance(uid: string) {
  const rows = earningsRows(uid);
  const earned = rows.filter(r => !r.held).reduce((s, r) => s + r.net, 0);
  const held = rows.filter(r => r.held).reduce((s, r) => s + r.net, 0);
  const inReview = rows.reduce((s, r) => s + r.inReview, 0);
  const paidOut = one(`SELECT COALESCE(SUM(amount_cents), 0) s FROM payouts WHERE user_id = ? AND status != 'failed'`, uid)!.s;
  const plain = earned - paidOut - offsetTotal(uid);
  if (!config.blockTestPayouts) return { available: plain, notPayable: 0, guarded: false, held, inReview, rows };
  // Auszahlungsschutz (Plan 2.3): höchstens der freie Verdienst aus Fahrten mit echter Kundenzahlung.
  // Frei = Nettoverdienst (Plan A, unverändert) − ausgezahlt, in Überweisung oder beantragt.
  const realFree = rows.filter(r => !r.held && r.basis === 'echt').reduce((s, r) => { const p = payoutParts(r.id); return s + Math.max(0, r.net - p.paid - p.requested); }, 0);
  const available = Math.min(plain, realFree);
  return { available, notPayable: Math.max(0, plain - available), guarded: true, held, inReview, rows };
}
const payoutOut = (p: Row) => ({ id: p.id, amount: p.amount_cents / 100, status: p.status, iban: p.iban_masked, reference: p.reference, createdAt: p.created_at, paidAt: p.paid_at, failReason: p.fail_reason });
export function account(uid: string) {
  const a = one('SELECT holder, iban_masked, updated_at FROM payout_accounts WHERE user_id = ?', uid);
  return a ? { holder: a.holder, iban: a.iban_masked, updatedAt: a.updated_at } : null;
}

export function earningsOverview(auth: Auth, weekOffset = 0) {
  const { available, notPayable, guarded, held, inReview, rows } = balance(auth.userId);
  // Fahrten mit Direktzahlung: nur zur Übersicht (vereinbarter Lieferpreis) – BringMove weiß nicht, ob und wie gezahlt wurde
  const directRows = all(`SELECT id, title, image, price_cents, delivered_at FROM orders WHERE driver_id = ? AND status = 'delivered' AND settlement = 'direct' ORDER BY delivered_at DESC`, auth.userId);
  const agreed: { delivered_at: number; net: number }[] = [...rows as any[], ...directRows.map(r => ({ delivered_at: r.delivered_at, net: r.price_cents }))];
  // aktuelle Woche (Mo–So, Berliner Zeit)
  const today = berlinDate();
  const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const monday = addDays(today, -dow - 7 * Math.max(0, Math.min(52, weekOffset)));
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), amount: 0, rides: 0 }));
  for (const r of agreed) {
    const d = berlinDate(r.delivered_at); const slot = days.find(x => x.date === d);
    if (slot) { slot.amount += r.net / 100; slot.rides++; }
  }
  const lastWeekStart = addDays(monday, -7);
  const lastWeek = agreed.filter(r => { const d = berlinDate(r.delivered_at); return d >= lastWeekStart && d < monday; }).reduce((s, r) => s + r.net, 0) / 100;
  // Trinkgeld (tips.ts): 100 % an den Kurier, getrennt vom Verdienst – wird mit Mollie direkt weitergeleitet, nicht über die Auszahlung
  const tipRows = all(`SELECT t.amount_cents, t.created_at, t.test, o.title FROM order_tips t JOIN orders o ON o.id = t.order_id WHERE t.driver_id = ? ORDER BY t.created_at DESC LIMIT 50`, auth.userId);
  const tips = { total: tipRows.reduce((s2, t) => s2 + t.amount_cents, 0) / 100, items: tipRows.map(t => ({ title: t.title, amount: t.amount_cents / 100, at: t.created_at, test: !!t.test })) };
  return {
    settlement: config.settlement,
    direct: { total: directRows.reduce((s, r) => s + r.price_cents, 0) / 100, rides: directRows.length,
      items: directRows.slice(0, 30).map(r => ({ orderId: r.id, title: r.title, image: uploadUrl(r.image), price: r.price_cents / 100, at: r.delivered_at })) },
    tips,
    available: available / 100, held: held / 100, inReview: inReview / 100, notPayable: notPayable / 100, guarded,
    // Mit ausdrücklicher Zustimmung zur Verrechnung vorgemerkt (wird bei der nächsten Auszahlung abgezogen)
    offsetPending: consentedOffsets(auth.userId).reduce((s, x) => s + x.open, 0) / 100, minPayout: config.minPayoutCents / 100, feePercent: config.platformFeePercent,
    week: { start: monday, offset: weekOffset, days, total: Math.round(days.reduce((s, d) => s + d.amount, 0) * 100) / 100, rides: days.reduce((s, d) => s + d.rides, 0), lastWeek },
    totalEarned: rows.reduce((s, r) => s + r.net, 0) / 100,
    items: rows.slice(0, 30).map(r => {
      const m = orderMoney(r);
      // Ursprüngliche Werte bleiben sichtbar; Erstattungen stehen als eigene Zeilen dabei
      return { orderId: r.id, title: r.title, image: uploadUrl(r.image), price: r.price_cents / 100, fee: m.feeNetCents / 100, earning: m.earningNetCents / 100,
        original: { fee: r.fee_cents / 100, earning: r.driver_earning_cents / 100 }, inReview: m.earningInReviewCents / 100,
        refunds: m.refunds.map(x => ({ at: x.at, amount: x.amount, liability: x.liability, liabilityLabel: x.liabilityLabel, claim: x.claim })), at: r.delivered_at, held: !!r.held, basis: r.basis as PaymentBasis };
    }),
    claims: claimsOf(auth.userId),
    payouts: all('SELECT * FROM payouts WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', auth.userId).map(payoutOut),
    account: account(auth.userId),
  };
}

/* ---------- Konto verbinden ---------- */
/** Neue Buchungen laufen ohne Geld für Kuriere über BringMove → keine Bankdaten erfassen, keine Auszahlungen anlegen */
const noBankData = () => { if (directMode()) fail(410, 'direct_payment', 'BringMove speichert keine Bankdaten von Kurieren. Den Lieferpreis rechnest du direkt mit dem Auftraggeber ab.'); };
/** Früher gespeichertes Auszahlungskonto löschen (nicht während einer laufenden Auszahlung) */
export function deleteAccount(auth: Auth) {
  if (one(`SELECT 1 FROM payouts WHERE user_id = ? AND status IN ('requested','processing')`, auth.userId)) fail(409, 'payout_running', 'Während eine Auszahlung läuft, kannst du die Bankdaten nicht löschen.');
  run('DELETE FROM payout_accounts WHERE user_id = ?', auth.userId);
  return { account: null };
}
export function setAccount(auth: Auth, b: Record<string, any>) {
  noBankData();
  const u = one('SELECT first_name, last_name, password_hash FROM users WHERE id = ?', auth.userId)!;
  if (!verifyPassword(String(b.password ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Bitte bestätige mit deinem Passwort.');
  const holder = str(b, 'holder', { min: 3, max: 70 });
  const iban = normIban(str(b, 'iban', { max: 42 }));
  if (!validIban(iban)) fail(400, 'iban', 'Diese IBAN ist ungültig. Bitte prüfe deine Eingabe.');
  // Das Konto muss auf den geprüften Namen laufen (Schutz vor Umleitung des Verdiensts)
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]/g, '');
  const firm = companyName(auth.userId);
  if (firm) { // Transportunternehmen: Konto muss auf die Firma laufen
    if (!norm(holder).includes(norm(firm))) fail(400, 'holder', `Das Konto muss auf dein Unternehmen laufen (${firm}).`);
  } else if (!norm(holder).includes(norm(u.last_name)) || !norm(holder).includes(norm(u.first_name))) fail(400, 'holder', `Das Konto muss auf deinen Namen laufen (${u.first_name} ${u.last_name}).`);
  if (one(`SELECT 1 FROM payouts WHERE user_id = ? AND status IN ('requested','processing')`, auth.userId)) fail(409, 'payout_running', 'Während eine Auszahlung läuft, kannst du das Konto nicht ändern.');
  const existed = !!one('SELECT 1 FROM payout_accounts WHERE user_id = ?', auth.userId);
  run('INSERT OR REPLACE INTO payout_accounts (user_id, holder, iban_enc, iban_masked, updated_at) VALUES (?,?,?,?,?)', auth.userId, holder, encrypt(iban), maskIban(iban), now());
  notify(auth.userId, { type: 'payout_account', title: existed ? 'Auszahlungskonto geändert' : 'Auszahlungskonto verbunden', body: `Auszahlungen gehen ab jetzt auf ${maskIban(iban)}. Warst du das nicht? Melde dich sofort beim Support.`, important: true });
  return account(auth.userId);
}

/* ---------- Auszahlung ---------- */
export function requestPayout(auth: Auth) {
  noBankData();
  const acc = one('SELECT * FROM payout_accounts WHERE user_id = ?', auth.userId) ?? fail(400, 'no_account', 'Bitte verbinde zuerst dein Auszahlungskonto.');
  return tx(() => {
    if (one(`SELECT 1 FROM payouts WHERE user_id = ? AND status IN ('requested','processing')`, auth.userId)) fail(409, 'payout_running', 'Es läuft bereits eine Auszahlung.');
    const { available, notPayable, guarded, rows } = balance(auth.userId);
    // Auszahlungsschutz: Testverdienst bzw. Verdienst ohne echte Kundenzahlung ist nicht auszahlbar (vor der Mindestbetrags-Prüfung)
    if (guarded && notPayable > 0 && available < config.minPayoutCents)
      fail(400, 'test_earnings', `${money(notPayable)} stammen aus Testfahrten oder Fahrten ohne echte Kundenzahlung und sind nicht auszahlbar.`);
    // Nur Rückforderungen, denen der Fahrer ausdrücklich zugestimmt hat, werden verrechnet – nie automatisch
    const offsets: { id: string; cents: number }[] = [];
    let room = Math.max(0, available);
    for (const x of consentedOffsets(auth.userId)) { const c = Math.min(x.open, room); if (c > 0) { offsets.push({ id: x.claim.id, cents: c }); room -= c; } }
    const offset = offsets.reduce((s, x) => s + x.cents, 0);
    let amount = available - offset;
    // Rest unter der Mindestauszahlung bei vereinbarter Verrechnung: nur verrechnen, Rest bleibt im Guthaben
    if (amount < config.minPayoutCents && offset > 0) amount = 0;
    if (amount < config.minPayoutCents && offset === 0) fail(400, 'too_low', `Auszahlungen sind ab ${money(config.minPayoutCents)} möglich.`);
    const pid = id('po');
    const reference = `BringMove ${berlinDate().replace(/-/g, '')}-${pid.slice(-6).toUpperCase()}`;
    const offsetOnly = amount === 0;
    run(`INSERT INTO payouts (id, user_id, amount_cents, status, iban_masked, holder, iban_enc, reference, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      pid, auth.userId, amount, offsetOnly ? 'paid' : 'requested', acc!.iban_masked, acc!.holder, acc!.iban_enc, offsetOnly ? `Verrechnung ${reference}` : reference, now(), offsetOnly ? now() : null);
    // Zuordnung der Auszahlung zu Fahrten (älteste zuerst) – Grundlage dafür, dass spätere Erstattungen nur die betroffene Fahrt berühren
    let rest = amount + offset;
    for (const r of [...rows].filter(r => !r.held && (!guarded || r.basis === 'echt')).sort((a, b) => a.delivered_at - b.delivered_at)) {
      if (rest <= 0) break;
      const parts = payoutParts(r.id);
      const free = r.net - parts.paid - parts.requested;
      if (free <= 0) continue;
      const take = Math.min(free, rest);
      run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?,?, 'earning', ?, ?)`, pid, r.id, take, now());
      rest -= take;
    }
    // Mit Schutz darf kein nicht zugeordneter Rest entstehen: dann bricht der Antrag ab (Transaktion wird zurückgerollt)
    if (rest !== 0 && guarded) fail(409, 'unassigned', 'Die Auszahlung konnte nicht vollständig echten Fahrten zugeordnet werden. Bitte wende dich an den Support.');
    if (rest !== 0) run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'unassigned', ?, ?)`, pid, rest, now());
    for (const x of offsets) run(`INSERT INTO payout_items (payout_id, order_id, claim_id, kind, amount_cents, created_at) VALUES (?, (SELECT order_id FROM driver_claims WHERE id = ?), ?, 'claim_offset', ?, ?)`, pid, x.id, x.id, x.cents, now());
    settleOffsets(auth.userId);
    if (offsetOnly) notify(auth.userId, { type: 'payout_offset', title: 'Rückforderung verrechnet', body: `${money(offset)} wurden wie von dir vereinbart mit deinem Verdienst verrechnet. Es wird nichts überwiesen.`, important: true });
    else notify(auth.userId, { type: 'payout_requested', title: 'Auszahlung beantragt', body: `${money(amount)} gehen in 1–2 Werktagen auf ${acc!.iban_masked}.${offset ? ` Mit deiner Zustimmung verrechnet: ${money(offset)}.` : ''}` });
    return payoutOut(one('SELECT * FROM payouts WHERE id = ?', pid)!);
  });
}

/* ---------- Admin ---------- */
/** Echtgeld-Sperre (R-17, Eigentümer 21.12.2026; T-14 vom 20.12.2026: echte Zahlungen standardmäßig gesperrt).
 *  Solange `open` false ist: keine SEPA-Datei (weder erstellen noch abrufen, beide Pfade) und kein Statuswechsel auf „ausgezahlt“.
 *  Bewusst KEINE Umgebungsvariable und kein Konfigurationswert: Render oder .env können die Sperre nicht öffnen.
 *  Öffnen nur durch eine Codeänderung mit ausdrücklicher Freigabe des Eigentümers. Tests öffnen sie gezielt in ihrer eigenen Datei. */
export const realPayouts = { open: false };
const LOCKED_TEXT = 'Echte Auszahlungen sind gesperrt (Echtgeld-Sperre). Es wird keine SEPA-Datei erstellt oder ausgegeben und keine Auszahlung als ausgezahlt markiert.';
function assertRealPayoutsOpen(actor: Staff | null, what: string, ref: string | null = null) {
  if (realPayouts.open) return;
  audit(actor, 'Echtgeld-Sperre: abgelehnt', ref, what);
  fail(409, 'real_payouts_locked', LOCKED_TEXT);
}

const STATUS_LABEL: Record<string, string> = { requested: 'beantragt', processing: 'in Überweisung', paid: 'ausgezahlt', failed: 'fehlgeschlagen' };
export type BlockReason = { code: string; label: string; orderId?: string };

/** Ist diese Auszahlung exportierbar? Drei Bedingungen, Vorzeichenregeln und lesbare IBAN (Plan 2.4). Ändert nichts. */
export function payoutCheck(p: Row): { ok: boolean; reasons: BlockReason[] } {
  const reasons: BlockReason[] = [];
  const items = all('SELECT * FROM payout_items WHERE payout_id = ? ORDER BY id', p.id);
  const earning = items.filter(i => i.kind === 'earning'), offsets = items.filter(i => i.kind === 'claim_offset');
  // Bedingung 1: kein nicht zugeordneter Posten
  if (items.some(i => i.kind === 'unassigned')) reasons.push({ code: 'unassigned', label: 'Betrag nicht vollständig Fahrten zugeordnet' });
  // Vorzeichenregeln (beschädigte oder künftig falsch geschriebene Daten → „unklar“)
  if (earning.some(i => i.amount_cents < 0) || offsets.some(i => i.amount_cents <= 0) || items.some(i => i.kind === 'unassigned' && i.amount_cents !== 0) || !(p.amount_cents > 0))
    reasons.push({ code: 'unklar', label: 'unklar – unzulässige Beträge in der Auszahlung' });
  // Bedingung 2: jeder Verdienstposten über 0 gehört zu einer Fahrt mit echter Kundenzahlung
  for (const i of earning.filter(i => i.amount_cents > 0)) {
    const b = i.order_id ? paymentBasis(i.order_id) : { basis: 'unklar' as PaymentBasis, reason: 'unklar – Posten ohne Fahrt' };
    if (b.basis !== 'echt') reasons.push({ code: b.basis, label: b.reason, orderId: i.order_id ?? undefined });
  }
  // Bedingung 3: Summe der Verdienstposten = Auszahlungsbetrag + Verrechnung, auf den Cent
  const sumE = earning.reduce((s, i) => s + i.amount_cents, 0), sumO = offsets.reduce((s, i) => s + i.amount_cents, 0);
  if (sumE !== p.amount_cents + sumO) reasons.push({ code: 'sum_mismatch', label: `Summe der Posten (${money(sumE)}) passt nicht zu Betrag und Verrechnung (${money(p.amount_cents + sumO)})` });
  // Technischer Sperrgrund: IBAN mit der bestehenden, unveränderten Funktion decrypt nicht lesbar (nur im Arbeitsspeicher gelesen)
  try { decrypt(p.iban_enc); } catch { reasons.push({ code: 'iban_unreadable', label: 'IBAN mit dem aktuellen Schlüssel nicht lesbar' }); }
  return { ok: !reasons.length, reasons };
}

/** Steht diese (beantragte) Auszahlung schon in einem früheren Export? → Nachrichtenkennung, sonst null (Plan 2.8.5a Nr. 5) */
const exportConflictOf = (pid: string) => (one(`SELECT e.msg_id FROM sepa_export_items i JOIN sepa_exports e ON e.id = i.export_id WHERE i.payout_id = ?`, pid)?.msg_id as string | undefined) ?? null;

const reasonText = (r: BlockReason[]) => r.map(x => x.label + (x.orderId ? ` (Fahrt ${x.orderId})` : '')).join('; ');

/** Statuswechsel durch das Team – serverseitige Regeln (Plan 2.9), bedingter Wechsel in einer Transaktion (2.6), eigenes Protokoll (2.7) */
export function setPayoutStatus(pid: string, status: 'processing' | 'paid' | 'failed', reason?: string, actor: Staff | null = null, expected?: string) {
  // Echtgeld-Sperre: „ausgezahlt“ von Hand nur bei offener Sperre (auch „in Überweisung“ → „ausgezahlt“). Vor der Transaktion, damit das Protokoll bleibt
  if (status === 'paid') assertRealPayoutsOpen(actor, 'Statuswechsel → ausgezahlt', pid);
  return tx(() => {
    const p = one('SELECT * FROM payouts WHERE id = ?', pid) ?? fail(404, 'not_found', 'Auszahlung nicht gefunden.');
    // Anzeige veraltet (z. B. inzwischen exportiert): nichts ändern
    if (expected && expected !== p!.status) fail(409, 'state', `Der Status hat sich inzwischen geändert (jetzt: ${STATUS_LABEL[p!.status] ?? p!.status}). Bitte neu laden.`);
    // Vorrang: bereits exportiert, aber wieder „beantragt“ → kein manueller Wechsel (Doppelzahlung oder falsche Erfolgsmeldung möglich)
    if (p!.status === 'requested') { const m = exportConflictOf(pid); if (m) fail(409, 'export_conflict', `Diese Auszahlung steht bereits im SEPA-Export ${m}, ist aber wieder „beantragt“. Kein Statuswechsel möglich – Verfahren in docs/SECURITY.md.`, { msgId: m }); }
    if (['paid', 'failed'].includes(p!.status)) fail(409, 'state', 'Diese Auszahlung ist bereits abgeschlossen.');
    let check: { ok: boolean; reasons: BlockReason[] } | null = null;
    if (p!.status === 'requested') {
      if (status === 'processing') fail(409, 'export_only', '„In Überweisung“ entsteht nur über den SEPA-Export.');
      check = payoutCheck(p!);
      if (status === 'failed' && check.ok) fail(409, 'not_blocked', 'Nur blockierte beantragte Auszahlungen können als fehlgeschlagen markiert werden. Echte Auszahlungen laufen über den SEPA-Export.');
      // Blockierte Auszahlung nie von Hand „ausgezahlt“ – unabhängig von NODE_ENV (R-17, Eigentümer 21.12.2026)
      if (status === 'paid' && !check.ok) fail(409, 'blocked', `Diese Auszahlung ist blockiert und kann nicht als ausgezahlt markiert werden: ${reasonText(check.reasons)}`);
    }
    const r = run('UPDATE payouts SET status = ?, paid_at = ?, fail_reason = ? WHERE id = ? AND status = ?', status, status === 'paid' ? now() : null, reason ?? null, pid, p!.status);
    if (Number(r.changes) !== 1) fail(409, 'state', 'Der Status hat sich inzwischen geändert. Bitte neu laden.');
    if (status === 'failed') reopenOffsets(pid); // darin verrechnete Rückforderungen sind wieder offen
    if (status === 'paid') notify(p!.user_id, { type: 'payout_paid', title: 'Auszahlung überwiesen', body: `${money(p!.amount_cents)} wurden auf ${p!.iban_masked} überwiesen.`, important: true });
    if (status === 'failed') notify(p!.user_id, { type: 'payout_failed', title: 'Auszahlung fehlgeschlagen', body: reason || 'Bitte prüfe dein Auszahlungskonto. Der Betrag ist wieder verfügbar.', important: true });
    const blocked = check && !check.ok;
    audit(actor, blocked && status === 'failed' ? 'Auszahlung als fehlgeschlagen markiert (blockiert)' : 'Auszahlungsstatus geändert', pid,
      `Fahrer ${p!.user_id}; ${money(p!.amount_cents)}; ${STATUS_LABEL[p!.status]} → ${STATUS_LABEL[status]}${reason ? `; Grund: ${reason}` : ''}${blocked ? `; Sperrgründe: ${reasonText(check!.reasons)}` : ''}`);
    return payoutOut(one('SELECT * FROM payouts WHERE id = ?', pid)!);
  });
}

/** Grundlage einer Auszahlung für die Anzeige: echt, wenn alle Verdienstposten über 0 echt sind, sonst die erste Abweichung */
function payoutBasis(pid: string): PaymentBasis {
  const order: PaymentBasis[] = ['unklar', 'test', 'offen', 'ohne'];
  const bs = all(`SELECT order_id FROM payout_items WHERE payout_id = ? AND kind = 'earning' AND amount_cents > 0`, pid).map(i => i.order_id ? paymentBasis(i.order_id).basis : 'unklar' as PaymentBasis);
  if (!bs.length) return 'unklar';
  return order.find(b => bs.includes(b)) ?? 'echt';
}
export const listPayouts = (status?: string) => all(`SELECT p.*, u.email FROM payouts p JOIN users u ON u.id = p.user_id ${status ? 'WHERE p.status = ?' : ''} ORDER BY p.created_at`, ...(status ? [status] : [])).map(p => {
  const requested = p.status === 'requested';
  const check = requested ? payoutCheck(p) : null;
  const conflict = requested ? exportConflictOf(p.id) : null;
  const basis = payoutBasis(p.id);
  return { ...payoutOut(p), email: p.email, holder: p.holder, basis, basisLabel: BASIS_LABEL[basis],
    blocked: !!check && !check.ok, blockReasons: check?.reasons ?? [], exportConflict: conflict };
});

/* ---------- SEPA-Export (Plan 2.8): einmal erzeugen, verschlüsselt speichern, erst nach dem Commit ausliefern ---------- */
const xml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
const unxml = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e as string]!));
/** Empfänger-Prüfwert: Kontoinhaber + gespeicherter, verschlüsselter IBAN-Wert (kein Klartext, keine Entschlüsselung) */
const recipientFp = (p: Row) => sha256(`${p.holder}\n${p.iban_enc}`);
/** Nur für Tests: Fehler an genau einer Stelle der Export-Transaktion auslösen */
export const sepaFaults: { beforeCommit?: () => void; statusRows?: (n: number) => number } = {};

function buildXml(ps: Row[], msgId: string, date: string, created: string) {
  if (!realPayouts.open) fail(409, 'real_payouts_locked', LOCKED_TEXT); // zweite Absicherung für jeden künftigen Aufrufer
  const total = ps.reduce((s, p) => s + p.amount_cents, 0) / 100;
  const tx = ps.map(p => `<CdtTrfTxInf><PmtId><EndToEndId>${xml(p.id)}</EndToEndId></PmtId><Amt><InstdAmt Ccy="EUR">${(p.amount_cents / 100).toFixed(2)}</InstdAmt></Amt><Cdtr><Nm>${xml(p.holder)}</Nm></Cdtr><CdtrAcct><Id><IBAN>${decrypt(p.iban_enc)}</IBAN></Id></CdtrAcct><RmtInf><Ustrd>${xml(p.reference)}</Ustrd></RmtInf></CdtTrfTxInf>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03"><CstmrCdtTrfInitn><GrpHdr><MsgId>${msgId}</MsgId><CreDtTm>${created}</CreDtTm><NbOfTxs>${ps.length}</NbOfTxs><CtrlSum>${total.toFixed(2)}</CtrlSum><InitgPty><Nm>${xml(config.sepa.name)}</Nm></InitgPty></GrpHdr><PmtInf><PmtInfId>${msgId}-1</PmtInfId><PmtMtd>TRF</PmtMtd><NbOfTxs>${ps.length}</NbOfTxs><CtrlSum>${total.toFixed(2)}</CtrlSum><PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf><ReqdExctnDt>${date}</ReqdExctnDt><Dbtr><Nm>${xml(config.sepa.name)}</Nm></Dbtr><DbtrAcct><Id><IBAN>${config.sepa.iban}</IBAN></Id></DbtrAcct><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><ChrgBr>SLEV</ChrgBr>${tx}</PmtInf></CstmrCdtTrfInitn></Document>`;
}

/** Export erstellen: Schlüssel prüfen, Exportkonflikt, payoutCheck für alle, Datei einmal erzeugen, verschlüsselt speichern,
 *  Status einzeln setzen – alles in EINER Transaktion. Bei jedem Fehler: Rücknahme, keine Datei, kein Status, Protokolleintrag. */
export function createSepaExport(actor: Staff | null = null) {
  assertRealPayoutsOpen(actor, 'SEPA-Export erstellen');
  if (!config.sepa.iban) fail(400, 'sepa_config', 'SEPA_DEBTOR_IBAN und SEPA_DEBTOR_NAME sind nicht gesetzt.');
  try {
    return tx(() => {
      const key = sepaKeyStatus();
      if (key.status !== 'ok') fail(409, 'key_config', `${key.reason} Kein Export erstellt. Verfahren: docs/SECURITY.md (SEPA-Exportschlüssel).`, { keyStatus: key.status });
      const ps = all(`SELECT * FROM payouts WHERE status = 'requested' ORDER BY created_at, rowid`);
      if (!ps.length) fail(404, 'empty', 'Keine beantragten Auszahlungen.');
      const conflicts = ps.map(p => ({ payoutId: p.id, msgId: exportConflictOf(p.id) })).filter(c => c.msgId);
      if (conflicts.length) fail(409, 'export_conflict', `${conflicts.length === 1 ? 'Eine beantragte Auszahlung steht' : `${conflicts.length} beantragte Auszahlungen stehen`} bereits in einem früheren SEPA-Export. Export vollständig abgebrochen – Verfahren in docs/SECURITY.md.`, { conflicts });
      const blocked = ps.map(p => ({ payoutId: p.id, holder: p.holder, amount: p.amount_cents / 100, reasons: payoutCheck(p).reasons })).filter(b => b.reasons.length);
      if (blocked.length) fail(409, 'test_payout', `Export abgebrochen: ${blocked.length} Auszahlung${blocked.length === 1 ? ' ist' : 'en sind'} blockiert. Es wurde keine Datei erstellt und kein Status geändert.`, { blocked });
      let ms = Date.now(); while (one('SELECT 1 FROM sepa_exports WHERE msg_id = ?', `BM${ms}`)) ms++;
      const msgId = `BM${ms}`, date = berlinDate(), created = new Date().toISOString().slice(0, 19);
      const doc = buildXml(ps, msgId, date, created);
      const sealed = sealSepaExport(doc);
      // Probe-Entschlüsselung vor dem Commit
      if (sha256(openSepaExport(sealed.xmlEnc, sealed.keyId)) !== sealed.sha256) throw new Error('Probe-Entschlüsselung fehlgeschlagen');
      const eid = id('sx'), total = ps.reduce((s, p) => s + p.amount_cents, 0);
      run(`INSERT INTO sepa_exports (id, msg_id, created_at, execution_date, created_by_id, created_by_label, tx_count, total_cents, debtor_name, debtor_iban, xml_enc, xml_sha256, key_id, fetch_count)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)`, eid, msgId, now(), date, actor?.userId ?? null, actor?.label ?? 'System', ps.length, total, config.sepa.name, config.sepa.iban, sealed.xmlEnc, sealed.sha256, sealed.keyId);
      ps.forEach((p, i) => run(`INSERT INTO sepa_export_items (export_id, payout_id, position, amount_cents, reference, user_id, recipient_fp) VALUES (?,?,?,?,?,?,?)`,
        eid, p.id, i + 1, p.amount_cents, p.reference, p.user_id, recipientFp(p)));
      // Status nur für die geprüften Auszahlungen einzeln; weicht die Zahl ab → Rücknahme
      let changed = Number(run(`UPDATE payouts SET status = 'processing' WHERE id IN (${ps.map(() => '?').join(',')}) AND status = 'requested'`, ...ps.map(p => p.id)).changes);
      if (sepaFaults.statusRows) changed = sepaFaults.statusRows(changed);
      if (changed !== ps.length) throw new Error(`Statuswechsel unvollständig (${changed} von ${ps.length})`);
      sepaFaults.beforeCommit?.();
      audit(actor, 'SEPA-Export erstellt', eid, `${msgId}; ${ps.length} Auszahlung(en); ${money(total)}; Schlüsselkennung ${sealed.keyId}`);
      return { id: eid, msgId, count: ps.length, total: total / 100, keyId: sealed.keyId };
    });
  } catch (e) {
    // Protokoll außerhalb der zurückgerollten Transaktion (Plan 2.7)
    const code = (e as any).code ?? 'error';
    if (code !== 'empty') audit(actor, 'SEPA-Export abgebrochen', null, `${code}: ${(e as Error).message}${(e as any).details ? ' ' + JSON.stringify((e as any).details).slice(0, 300) : ''}`);
    throw e;
  }
}

type Deviation = { payoutId: string | null; field: string; atExport: string; current: string };
/** Abgleich gespeicherte Datei ↔ aktueller Datenbankstand (Plan 2.8.5a) – nur lesend, IBANs werden nicht entschlüsselt */
function deviationsOf(ex: Row, doc: string): Deviation[] {
  const dev: Deviation[] = [];
  const items = all('SELECT * FROM sepa_export_items WHERE export_id = ? ORDER BY position', ex.id);
  const fileCount = Number(/<NbOfTxs>(\d+)<\/NbOfTxs>/.exec(doc)?.[1] ?? -1);
  const fileSum = Math.round(Number(/<CtrlSum>([\d.]+)<\/CtrlSum>/.exec(doc)?.[1] ?? -1) * 100);
  const itemSum = items.reduce((s, i) => s + i.amount_cents, 0);
  if (fileCount !== items.length || fileCount !== ex.tx_count) dev.push({ payoutId: null, field: 'Anzahl', atExport: `Datei ${fileCount}`, current: `Posten ${items.length}, Export ${ex.tx_count}` });
  if (fileSum !== itemSum || fileSum !== ex.total_cents) dev.push({ payoutId: null, field: 'Summe', atExport: `Datei ${money(fileSum)}`, current: `Posten ${money(itemSum)}, Export ${money(ex.total_cents)}` });
  const ustrd = new Map<string, string>();
  for (const m of doc.matchAll(/<EndToEndId>([^<]*)<\/EndToEndId>.*?<Ustrd>([^<]*)<\/Ustrd>/g)) ustrd.set(unxml(m[1]), unxml(m[2]));
  for (const it of items) {
    if (ustrd.get(it.payout_id) !== it.reference) dev.push({ payoutId: it.payout_id, field: 'Verwendungszweck (Datei)', atExport: ustrd.get(it.payout_id) ?? '–', current: it.reference });
    const p = one('SELECT * FROM payouts WHERE id = ?', it.payout_id);
    if (!p) { dev.push({ payoutId: it.payout_id, field: 'Auszahlung', atExport: 'vorhanden', current: 'fehlt' }); continue; }
    if (p.amount_cents !== it.amount_cents) dev.push({ payoutId: p.id, field: 'Betrag', atExport: money(it.amount_cents), current: money(p.amount_cents) });
    if (p.user_id !== it.user_id) dev.push({ payoutId: p.id, field: 'Fahrer', atExport: '–', current: 'geändert' });
    if (p.reference !== it.reference) dev.push({ payoutId: p.id, field: 'Verwendungszweck', atExport: it.reference, current: p.reference });
    if (recipientFp(p) !== it.recipient_fp) dev.push({ payoutId: p.id, field: 'Empfänger/IBAN', atExport: '–', current: 'geändert' });
    if (!['processing', 'paid', 'failed'].includes(p.status)) dev.push({ payoutId: p.id, field: 'Status', atExport: 'in Überweisung', current: STATUS_LABEL[p.status] ?? p.status });
  }
  return dev;
}

/** Datei lesen und Prüfwert vergleichen; null, wenn gestört (nicht entschlüsselbar oder Prüfwert weicht ab) */
function readExport(ex: Row): { doc: string } | { error: string } {
  try { const doc = openSepaExport(ex.xml_enc, ex.key_id); return sha256(doc) === ex.xml_sha256 ? { doc } : { error: 'Prüfwert weicht ab' }; }
  catch (e) { return { error: (e as Error).message }; }
}
const exportOpen = (eid: string) => !!one(`SELECT 1 FROM sepa_export_items i JOIN payouts p ON p.id = i.payout_id WHERE i.export_id = ? AND p.status = 'processing'`, eid);

/** Gespeicherte Datei abrufen: ohne Statusänderung, wiederholbar, mit Prüfwertvergleich und Protokoll */
export function fetchSepaExport(eid: string, actor: Staff | null = null) {
  assertRealPayoutsOpen(actor, 'SEPA-Datei abrufen', eid);
  const ex = one('SELECT * FROM sepa_exports WHERE id = ?', eid) ?? fail(404, 'not_found', 'Export nicht gefunden.');
  const r = readExport(ex!);
  if ('error' in r) {
    audit(actor, 'SEPA-Datei nicht verfügbar (gestört)', eid, `${ex!.msg_id}; Schlüsselkennung ${ex!.key_id}; ${r.error}`);
    fail(409, 'export_unavailable', `Die gespeicherte SEPA-Datei ${ex!.msg_id} ist nicht verfügbar. Status bleibt unverändert – Verfahren in docs/SECURITY.md (gestörter Export).`);
  }
  const doc = (r as { doc: string }).doc;
  const dev = deviationsOf(ex!, doc);
  run('UPDATE sepa_exports SET fetch_count = fetch_count + 1, last_fetched_at = ? WHERE id = ?', now(), eid);
  audit(actor, 'SEPA-Datei abgerufen', eid, `${ex!.msg_id}; Abruf ${ex!.fetch_count + 1}${dev.length ? `; Abweichung: ${[...new Set(dev.map(d => d.field))].join(', ')}` : ''}`);
  return { xml: doc, msgId: ex!.msg_id as string, fetchCount: ex!.fetch_count + 1, deviations: dev.length };
}

/** Bestehender Pfad GET /api/admin/payouts.sepa.xml: erstellen, danach die gespeicherte Datei abrufen (erst nach dem Commit) */
export function sepaExport(actor: Staff | null = null) {
  const c = createSepaExport(actor);
  return fetchSepaExport(c.id, actor).xml;
}

/** Liste der Exporte mit Status, Abrufstand, Schlüsselkennung, Lesbarkeit und Abweichungen; dazu der Schlüsselstatus (nie Werte) */
export function listSepaExports() {
  const key = sepaKeyStatus();
  const exports = all('SELECT * FROM sepa_exports ORDER BY created_at DESC, rowid DESC LIMIT 100').map(ex => {
    const r = readExport(ex), open = exportOpen(ex.id);
    const deviations = 'doc' in r ? deviationsOf(ex, r.doc) : [];
    return { id: ex.id, msgId: ex.msg_id, createdAt: ex.created_at, executionDate: ex.execution_date, createdBy: ex.created_by_label, count: ex.tx_count, total: ex.total_cents / 100,
      keyId: ex.key_id, fetchCount: ex.fetch_count, lastFetchedAt: ex.last_fetched_at ?? null, state: 'error' in r ? 'gestört' : open ? 'offen' : 'abgeschlossen', open,
      readable: !('error' in r), deviations };
  });
  const openIds = new Set(all(`SELECT DISTINCT i.export_id FROM sepa_export_items i JOIN payouts p ON p.id = i.payout_id WHERE p.status = 'processing'`).map(r => r.export_id));
  const openKeyCount = (kid: string) => all('SELECT id FROM sepa_exports WHERE key_id = ?', kid).filter(e => openIds.has(e.id)).length;
  return { key: { status: key.status, reason: key.reason, keyId: key.keyId, dev: key.dev,
      previous: key.previous.map(p => ({ keyId: p.keyId, openExports: openKeyCount(p.keyId) })), invalidPrevious: key.invalidPrevious }, exports };
}

/** Startprüfung (Fail-closed): jeder offene Export muss mit dem SEPA-Schlüsselbund lesbar sein und seinen Prüfwert erfüllen.
 *  Liest ausschließlich gespeicherte SEPA-Dateien – keine IBANs, keine Zwei-Faktor-Geheimnisse. */
export function checkOpenSepaExports() {
  const failures: { id: string; msgId: string; keyId: string; error: string }[] = [];
  for (const ex of all(`SELECT * FROM sepa_exports e WHERE EXISTS (SELECT 1 FROM sepa_export_items i JOIN payouts p ON p.id = i.payout_id WHERE i.export_id = e.id AND p.status = 'processing')`)) {
    const r = readExport(ex);
    if ('error' in r) failures.push({ id: ex.id, msgId: ex.msg_id, keyId: ex.key_id, error: r.error });
  }
  return failures;
}
