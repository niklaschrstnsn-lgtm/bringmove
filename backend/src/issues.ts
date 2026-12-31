/* Abholung oder Übergabe nicht möglich (z. B. Kunde/Verkäufer nicht da, passt nicht ins Fahrzeug, beschädigt).
 *
 * Fahrer meldet am Abhol- bzw. Lieferort → Auftrag bekommt einen offenen „Problem“-Vermerk (Status bleibt),
 * automatisch entsteht ein Support-Fall, der Kunde wird sofort benachrichtigt und kann wählen:
 *   - Abholung: neuen Termin vereinbaren (Fahrer bleibt) oder kostenlos stornieren (voller Betrag zurück)
 *   - Übergabe: neuen Liefertermin vereinbaren; alles Weitere klärt der Support
 * Über eine Anfahrtspauschale für den Fahrer entscheidet der Support im Fall (keine Automatik). */
import { endSharingFor } from './location.ts';
import { one, run, tx, now, type Row } from './db.ts';
import { fail, str, slotAvailable } from './domain.ts';
import { canDrive } from './team.ts';
import { notify, postMessage } from './messaging.ts';
import type { Auth } from './auth.ts';

export const ISSUE_REASONS: Record<string, string> = {
  customer_absent: 'Kunde nicht angetroffen',
  seller_absent: 'Verkäufer nicht angetroffen',
  not_fitting: 'Passt nicht ins Fahrzeug',
  damaged: 'Gegenstand beschädigt oder anders als beschrieben',
  wrong_address: 'Adresse nicht auffindbar',
  other: 'Anderer Grund',
};
const PICKUP_STATES = ['confirmed', 'at_pickup'], DELIVERY_STATES = ['in_transit', 'at_dropoff'];

const nextCaseId = () => `BM-${2051 + one('SELECT COUNT(*) n FROM cases')!.n}`;

/** Fahrer meldet: Abholung bzw. Übergabe nicht möglich */
export function reportIssue(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || !canDrive(o, auth.userId)) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  const stage = PICKUP_STATES.includes(o!.status) ? 'pickup' : DELIVERY_STATES.includes(o!.status) ? 'delivery' : fail(409, 'state', 'Für diesen Auftrag kann gerade kein Problem gemeldet werden.');
  if (o!.issue_at && !o!.issue_resolved_at) fail(409, 'issue_open', 'Du hast bereits ein Problem gemeldet. Der Support kümmert sich.');
  const reason = String(b.reason ?? '');
  if (!ISSUE_REASONS[reason]) fail(400, 'validation', 'Bitte wähle einen Grund.');
  const note = str(b, 'note', { optional: true, max: 500 });
  if (reason === 'other' && (note ?? '').length < 5) fail(400, 'validation', 'Bitte beschreibe kurz, was passiert ist.');
  const photoIds: string[] = Array.isArray(b.photoIds) ? b.photoIds.slice(0, 3) : [];
  for (const pid of photoIds) one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, auth.userId) ?? fail(400, 'upload', 'Foto nicht gefunden.');
  const label = ISSUE_REASONS[reason];
  const cid = nextCaseId();
  tx(() => {
    run('UPDATE orders SET issue_stage = ?, issue_reason = ?, issue_note = ?, issue_at = ?, issue_resolved_at = NULL, issue_case_id = ? WHERE id = ?', stage, reason, note || null, now(), cid, orderId);
    run('INSERT INTO cases (id, user_id, order_id, type, description, created_at, updated_at, priority, category) VALUES (?,?,?,?,?,?,?,?,?)', cid, auth.userId, orderId,
      stage === 'pickup' ? 'Abholung nicht möglich' : 'Übergabe nicht möglich', `${label}${note ? ` – ${note}` : ''}`, now(), now(), stage === 'delivery' ? 'high' : 'normal', 'Auftrag');
    endSharingFor(orderId, 'issue');
    photoIds.forEach(pid => run('INSERT INTO case_photos (case_id, upload_id) VALUES (?,?)', cid, pid));
    run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', cid, 'Vom Kurier gemeldet', now());
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, `${stage === 'pickup' ? 'Abholung' : 'Übergabe'} nicht möglich: ${label} (Fall ${cid})`, now());
    postMessage(`order:${orderId}`, null, `${stage === 'pickup' ? 'Abholung' : 'Übergabe'} nicht möglich: ${label}`, true);
  });
  notify(o!.customer_id, {
    orderId, type: 'issue', important: true,
    title: stage === 'pickup' ? 'Abholung war nicht möglich' : 'Übergabe war nicht möglich',
    body: `${label}. ${stage === 'pickup' ? 'Vereinbare einen neuen Termin oder storniere kostenlos.' : 'Vereinbare einen neuen Liefertermin – der Support hilft dir.'}`,
    link: { screen: 'customer/order', params: { id: orderId } },
  });
  return { ok: true, caseId: cid };
}

/** Kunde: neuer Termin (Abholung oder Lieferung) – Fahrer bleibt, Problem ist erledigt */
export function reschedule(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (!o!.issue_at || o!.issue_resolved_at) fail(409, 'state', 'Für diesen Auftrag ist kein neuer Termin nötig.');
  const date = str(b, 'date'), slot = str(b, 'slot');
  if (!slotAvailable(date, slot)) fail(400, 'slot', 'Bitte wähle ein gültiges Zeitfenster.');
  const back = o!.issue_stage === 'pickup' ? 'confirmed' : 'in_transit';
  tx(() => {
    run(`UPDATE orders SET win_date = ?, win_slot = ?, win_slot_original = NULL, status = ?, issue_resolved_at = ?, at_pickup_at = CASE WHEN ? = 'confirmed' THEN NULL ELSE at_pickup_at END, set_off_at = CASE WHEN ? = 'confirmed' THEN NULL ELSE set_off_at END, at_dropoff_at = CASE WHEN ? = 'in_transit' THEN NULL ELSE at_dropoff_at END WHERE id = ?`,
      date, slot, back, now(), back, back, back, orderId);
    run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, `Neuer Termin vereinbart: ${date.split('-').reverse().join('.')}, ${slot} Uhr`, now());
    if (o!.issue_case_id) run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', o!.issue_case_id, 'Kunde hat einen neuen Termin vereinbart', now());
  });
  for (const to of new Set([o!.driver_id, o!.assigned_driver_id].filter(Boolean))) notify(to, { orderId, type: 'rescheduled', important: true, title: 'Neuer Termin vereinbart', body: `${o!.title}: ${date.split('-').reverse().join('.')}, ${slot} Uhr (${o!.issue_stage === 'pickup' ? 'Abholung' : 'Lieferung'})`, link: { screen: 'driver/ride' } });
  return { ok: true };
}

/** Für Auftragsansichten */
export const issueOut = (o: Row) => o.issue_at ? {
  stage: o.issue_stage as 'pickup' | 'delivery', reason: o.issue_reason, label: ISSUE_REASONS[o.issue_reason] ?? o.issue_reason, note: o.issue_note,
  at: o.issue_at, resolved: !!o.issue_resolved_at, caseId: o.issue_case_id,
} : null;
/** Kunde darf nach gescheiterter Abholung auch am Abholort noch kostenlos stornieren */
export const pickupIssueOpen = (o: Row) => !!o.issue_at && !o.issue_resolved_at && o.issue_stage === 'pickup';
