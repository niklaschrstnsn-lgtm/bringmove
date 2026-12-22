/* Sofort-Transport (Freigabe Eigentümer 22.12.2026): Abholung und Lieferung innerhalb von 2 Stunden ab Anfrage.
 *
 *  - Möglich zwischen 8 und 20 Uhr: Das 2-Stunden-Fenster muss bis 20 Uhr enden, also Anfragen von 8:00 bis 18:00 Uhr.
 *  - Kuriere können 15 Minuten lang anbieten. Gibt es bis dahin kein Angebot, endet die Anfrage (abgelaufen),
 *    der Kunde wird informiert und kann eine normale Anfrage mit Zeitfenster stellen.
 *  - Angebote annehmen geht bis zum Ende des 2-Stunden-Fensters.
 *  - Nicht bei Festpreis-Direktbuchungen.
 *  Für Termin-Prüfungen (Doppelbuchung, Fahrzeiten der Kuriere) zählt das feste Zeitfenster, in dem die 2 Stunden enden.
 *  Werte sind Freigaben vom 22.12.2026 bzw. Annahmen (EXPRESS).
 *
 * Gespeichert in der eigenen Tabelle order_express (Migration 2026-12-22-05): keine Zeile = normale Anfrage.
 */
import { one, run, now } from './db.ts';
import { fail, berlinDate, hm, SLOTS } from './domain.ts';

/** Berliner Stunde (0–23) – über formatToParts, weil neuere ICU-Versionen „10 Uhr“ statt „10“ ausgeben */
function berlinHour(ts: number): number {
  const h = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' }).formatToParts(ts).find(p => p.type === 'hour')?.value;
  return Number(h);
}

export const EXPRESS = { windowMin: 120, offerMin: 15, fromHour: 8, untilHour: 20 } as const;

/** Sind Sofort-Anfragen gerade möglich? */
export function expressOpen(ts = now()): boolean {
  const h = berlinHour(ts), endH = berlinHour(ts + EXPRESS.windowMin * 60_000 - 60_000);
  return h >= EXPRESS.fromHour && endH < EXPRESS.untilHour && berlinDate(ts + EXPRESS.windowMin * 60_000 - 60_000) === berlinDate(ts);
}
/** Termin einer Sofort-Anfrage: heute, im festen Zeitfenster, in dem die 2 Stunden enden */
export function expressWindow(ts = now()) {
  const end = ts + EXPRESS.windowMin * 60_000;
  const h = berlinHour(end - 60_000);
  const slot = SLOTS.find(s => Number(s.slice(0, 2)) <= h && h < Number(s.slice(6, 8))) ?? SLOTS[SLOTS.length - 1];
  return { date: berlinDate(ts), slot, windowEnd: end, offerDeadline: ts + EXPRESS.offerMin * 60_000 };
}
/** Prüfung beim Anlegen; liefert den Termin oder null (keine Sofort-Anfrage) */
export function expressFrom(b: Record<string, any>, direct: boolean) {
  if (b.express !== true) return null;
  if (direct) fail(400, 'express_direct', 'Festpreis-Angebote haben feste Zeiten. Sofort-Transport geht nur als normale Anfrage.');
  if (!expressOpen()) fail(400, 'express_closed', `Sofort-Transporte sind zwischen ${EXPRESS.fromHour} und ${EXPRESS.untilHour} Uhr möglich (Anfrage bis ${EXPRESS.untilHour - EXPRESS.windowMin / 60} Uhr). Bitte wähle ein Zeitfenster.`);
  return expressWindow();
}
export function saveExpress(orderId: string, w: { windowEnd: number; offerDeadline: number }) {
  run('INSERT INTO order_express (order_id, offer_deadline_at, window_end_at, created_at) VALUES (?,?,?,?)', orderId, w.offerDeadline, w.windowEnd, now());
}
export function expressOf(orderId: string | null | undefined): { offer_deadline_at: number; window_end_at: number } | null {
  return orderId ? (one('SELECT offer_deadline_at, window_end_at FROM order_express WHERE order_id = ?', orderId) as any) ?? null : null;
}
/** Für Ansichten, Konsole und Datenauskunft */
export function expressOut(orderId: string) {
  const x = expressOf(orderId);
  if (!x) return null;
  return { offerDeadline: x.offer_deadline_at, windowEnd: x.window_end_at, offersOpen: now() < x.offer_deadline_at,
    label: `Sofort · heute bis ${hm(x.window_end_at)} Uhr`, offerLabel: `Angebote bis ${hm(x.offer_deadline_at)} Uhr` };
}
/** Angebot noch möglich? */
export function assertExpressOffer(orderId: string) {
  const x = expressOf(orderId);
  if (x && now() >= x.offer_deadline_at) fail(409, 'express_offers_closed', 'Die 15 Minuten für Angebote zu diesem Sofort-Transport sind vorbei.');
}
/** Annehmen noch möglich? */
export function assertExpressAccept(orderId: string) {
  const x = expressOf(orderId);
  if (x && now() >= x.window_end_at) fail(409, 'express_over', 'Das 2-Stunden-Fenster dieses Sofort-Transports ist vorbei.');
}
