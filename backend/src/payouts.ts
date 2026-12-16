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
export function bookEarning(orderId: string) {
  const o = one('SELECT price_cents FROM orders WHERE id = ?', orderId)!;
  const fee = Math.round(o.price_cents * config.platformFeePercent / 100);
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
    .map((r): Row => { const e = earningForBalance(r); return { ...r, net: e.net, inReview: e.inReview }; });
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
  return { available: earned - paidOut - offsetTotal(uid), held, inReview, rows };
}
const payoutOut = (p: Row) => ({ id: p.id, amount: p.amount_cents / 100, status: p.status, iban: p.iban_masked, reference: p.reference, createdAt: p.created_at, paidAt: p.paid_at, failReason: p.fail_reason });
export function account(uid: string) {
  const a = one('SELECT holder, iban_masked, updated_at FROM payout_accounts WHERE user_id = ?', uid);
  return a ? { holder: a.holder, iban: a.iban_masked, updatedAt: a.updated_at } : null;
}

export function earningsOverview(auth: Auth, weekOffset = 0) {
  const { available, held, inReview, rows } = balance(auth.userId);
  // aktuelle Woche (Mo–So, Berliner Zeit)
  const today = berlinDate();
  const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const monday = addDays(today, -dow - 7 * Math.max(0, Math.min(52, weekOffset)));
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), amount: 0, rides: 0 }));
  for (const r of rows) {
    const d = berlinDate(r.delivered_at); const slot = days.find(x => x.date === d);
    if (slot) { slot.amount += r.net / 100; slot.rides++; }
  }
  const lastWeekStart = addDays(monday, -7);
  const lastWeek = rows.filter(r => { const d = berlinDate(r.delivered_at); return d >= lastWeekStart && d < monday; }).reduce((s, r) => s + r.net, 0) / 100;
  return {
    available: available / 100, held: held / 100, inReview: inReview / 100,
    // Mit ausdrücklicher Zustimmung zur Verrechnung vorgemerkt (wird bei der nächsten Auszahlung abgezogen)
    offsetPending: consentedOffsets(auth.userId).reduce((s, x) => s + x.open, 0) / 100, minPayout: config.minPayoutCents / 100, feePercent: config.platformFeePercent,
    week: { start: monday, offset: weekOffset, days, total: Math.round(days.reduce((s, d) => s + d.amount, 0) * 100) / 100, rides: days.reduce((s, d) => s + d.rides, 0), lastWeek },
    totalEarned: rows.reduce((s, r) => s + r.net, 0) / 100,
    items: rows.slice(0, 30).map(r => {
      const m = orderMoney(r);
      // Ursprüngliche Werte bleiben sichtbar; Erstattungen stehen als eigene Zeilen dabei
      return { orderId: r.id, title: r.title, image: uploadUrl(r.image), price: r.price_cents / 100, fee: m.feeNetCents / 100, earning: m.earningNetCents / 100,
        original: { fee: r.fee_cents / 100, earning: r.driver_earning_cents / 100 }, inReview: m.earningInReviewCents / 100,
        refunds: m.refunds.map(x => ({ at: x.at, amount: x.amount, liability: x.liability, liabilityLabel: x.liabilityLabel, claim: x.claim })), at: r.delivered_at, held: !!r.held };
    }),
    claims: claimsOf(auth.userId),
    payouts: all('SELECT * FROM payouts WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', auth.userId).map(payoutOut),
    account: account(auth.userId),
  };
}

/* ---------- Konto verbinden ---------- */
export function setAccount(auth: Auth, b: Record<string, any>) {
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
  const acc = one('SELECT * FROM payout_accounts WHERE user_id = ?', auth.userId) ?? fail(400, 'no_account', 'Bitte verbinde zuerst dein Auszahlungskonto.');
  return tx(() => {
    if (one(`SELECT 1 FROM payouts WHERE user_id = ? AND status IN ('requested','processing')`, auth.userId)) fail(409, 'payout_running', 'Es läuft bereits eine Auszahlung.');
    const { available, rows } = balance(auth.userId);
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
    for (const r of [...rows].filter(r => !r.held).sort((a, b) => a.delivered_at - b.delivered_at)) {
      if (rest <= 0) break;
      const parts = payoutParts(r.id);
      const free = r.net - parts.paid - parts.requested;
      if (free <= 0) continue;
      const take = Math.min(free, rest);
      run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?,?, 'earning', ?, ?)`, pid, r.id, take, now());
      rest -= take;
    }
    if (rest !== 0) run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'unassigned', ?, ?)`, pid, rest, now());
    for (const x of offsets) run(`INSERT INTO payout_items (payout_id, order_id, claim_id, kind, amount_cents, created_at) VALUES (?, (SELECT order_id FROM driver_claims WHERE id = ?), ?, 'claim_offset', ?, ?)`, pid, x.id, x.id, x.cents, now());
    settleOffsets(auth.userId);
    if (offsetOnly) notify(auth.userId, { type: 'payout_offset', title: 'Rückforderung verrechnet', body: `${money(offset)} wurden wie von dir vereinbart mit deinem Verdienst verrechnet. Es wird nichts überwiesen.`, important: true });
    else notify(auth.userId, { type: 'payout_requested', title: 'Auszahlung beantragt', body: `${money(amount)} gehen in 1–2 Werktagen auf ${acc!.iban_masked}.${offset ? ` Mit deiner Zustimmung verrechnet: ${money(offset)}.` : ''}` });
    return payoutOut(one('SELECT * FROM payouts WHERE id = ?', pid)!);
  });
}

/* ---------- Admin ---------- */
export function setPayoutStatus(pid: string, status: 'processing' | 'paid' | 'failed', reason?: string) {
  const p = one('SELECT * FROM payouts WHERE id = ?', pid) ?? fail(404, 'not_found', 'Auszahlung nicht gefunden.');
  if (['paid', 'failed'].includes(p!.status)) fail(409, 'state', 'Diese Auszahlung ist bereits abgeschlossen.');
  run('UPDATE payouts SET status = ?, paid_at = ?, fail_reason = ? WHERE id = ?', status, status === 'paid' ? now() : null, reason ?? null, pid);
  if (status === 'failed') reopenOffsets(pid); // darin verrechnete Rückforderungen sind wieder offen
  if (status === 'paid') notify(p!.user_id, { type: 'payout_paid', title: 'Auszahlung überwiesen', body: `${money(p!.amount_cents)} wurden auf ${p!.iban_masked} überwiesen.`, important: true });
  if (status === 'failed') notify(p!.user_id, { type: 'payout_failed', title: 'Auszahlung fehlgeschlagen', body: reason || 'Bitte prüfe dein Auszahlungskonto. Der Betrag ist wieder verfügbar.', important: true });
  return payoutOut(one('SELECT * FROM payouts WHERE id = ?', pid)!);
}
export const listPayouts = (status?: string) => all(`SELECT p.*, u.email FROM payouts p JOIN users u ON u.id = p.user_id ${status ? 'WHERE p.status = ?' : ''} ORDER BY p.created_at`, ...(status ? [status] : [])).map(p => ({ ...payoutOut(p), email: p.email, holder: p.holder }));

const xml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
/** SEPA-Sammelüberweisung (pain.001.001.03) für alle beantragten Auszahlungen; setzt sie auf „processing“ */
export function sepaExport() {
  if (!config.sepa.iban) fail(400, 'sepa_config', 'SEPA_DEBTOR_IBAN und SEPA_DEBTOR_NAME sind nicht gesetzt.');
  const ps = all(`SELECT * FROM payouts WHERE status = 'requested' ORDER BY created_at`);
  if (!ps.length) fail(404, 'empty', 'Keine beantragten Auszahlungen.');
  const msgId = `BM${Date.now()}`, total = ps.reduce((s, p) => s + p.amount_cents, 0) / 100;
  const date = berlinDate(), created = new Date().toISOString().slice(0, 19);
  const tx = ps.map(p => `<CdtTrfTxInf><PmtId><EndToEndId>${xml(p.id)}</EndToEndId></PmtId><Amt><InstdAmt Ccy="EUR">${(p.amount_cents / 100).toFixed(2)}</InstdAmt></Amt><Cdtr><Nm>${xml(p.holder)}</Nm></Cdtr><CdtrAcct><Id><IBAN>${decrypt(p.iban_enc)}</IBAN></Id></CdtrAcct><RmtInf><Ustrd>${xml(p.reference)}</Ustrd></RmtInf></CdtTrfTxInf>`).join('');
  const doc = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03"><CstmrCdtTrfInitn><GrpHdr><MsgId>${msgId}</MsgId><CreDtTm>${created}</CreDtTm><NbOfTxs>${ps.length}</NbOfTxs><CtrlSum>${total.toFixed(2)}</CtrlSum><InitgPty><Nm>${xml(config.sepa.name)}</Nm></InitgPty></GrpHdr><PmtInf><PmtInfId>${msgId}-1</PmtInfId><PmtMtd>TRF</PmtMtd><NbOfTxs>${ps.length}</NbOfTxs><CtrlSum>${total.toFixed(2)}</CtrlSum><PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf><ReqdExctnDt>${date}</ReqdExctnDt><Dbtr><Nm>${xml(config.sepa.name)}</Nm></Dbtr><DbtrAcct><Id><IBAN>${config.sepa.iban}</IBAN></Id></DbtrAcct><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><ChrgBr>SLEV</ChrgBr>${tx}</PmtInf></CstmrCdtTrfInitn></Document>`;
  run(`UPDATE payouts SET status = 'processing' WHERE status = 'requested'`);
  return doc;
}
