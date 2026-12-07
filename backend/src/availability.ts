/* Verfügbarkeit der Fahrer: wann sie fahren (Wochentage × Zeitfenster) und Abwesenheiten (Urlaub/Pause).
 * - Standard: „immer verfügbar“ (limited = false) – alte Konten verhalten sich wie bisher.
 * - Neue/wieder freie Anfragen werden nur Fahrern gemeldet, deren Zeiten passen.
 * - Der Auftragsmarkt zeigt unpassende Anfragen erst bei „Alle Aufträge“ (mit Hinweis).
 * - Festpreis-Angebote: Direktbuchung nur zu Zeiten, an denen der Anbieter fährt; während einer Abwesenheit nicht buchbar. */
import { one, run, type Row } from './db.ts';
import { SLOTS, berlinDate, fail } from './domain.ts';

/** Wochentage 1 = Montag … 7 = Sonntag */
export const WEEKDAYS: [number, string][] = [[1, 'Montag'], [2, 'Dienstag'], [3, 'Mittwoch'], [4, 'Donnerstag'], [5, 'Freitag'], [6, 'Samstag'], [7, 'Sonntag']];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type Availability = { limited: boolean; days: Record<string, string[]>; awayFrom: string | null; awayUntil: string | null };

export function availabilityOf(d: Row): Availability {
  let days: Record<string, string[]> = {};
  try { days = d.availability ? JSON.parse(d.availability) : {}; } catch { days = {}; }
  return { limited: !!d.availability_limited, days, awayFrom: d.away_from ?? null, awayUntil: d.away_until ?? null };
}

export const weekdayOf = (date: string) => { const w = new Date(date + 'T12:00:00Z').getUTCDay(); return w === 0 ? 7 : w; };

/** Abwesend an diesem Tag? */
export function isAway(d: Row, date: string) {
  return !!d.away_until && date <= d.away_until && date >= (d.away_from ?? '0000-00-00');
}

/** Fährt der Fahrer an diesem Tag in diesem Zeitfenster? */
export function fitsSchedule(d: Row, date: string, slot: string) {
  if (isAway(d, date)) return false;
  if (!d.availability_limited) return true;
  return availabilityOf(d).days[String(weekdayOf(date))]?.includes(slot) ?? false;
}

/** Kurztext für Profil und Konsole */
export function availabilitySummary(a: Availability, today = berlinDate()) {
  const away = a.awayUntil && a.awayUntil >= today ? `abwesend ${a.awayFrom && a.awayFrom > today ? `ab ${fmt(a.awayFrom)} ` : ''}bis ${fmt(a.awayUntil)}` : '';
  const base = !a.limited ? 'Immer verfügbar'
    : WEEKDAYS.filter(([n]) => a.days[String(n)]?.length).map(([, name]) => name.slice(0, 2)).join(', ') || 'Keine Zeiten gewählt';
  return away ? `${base} · ${away}` : base;
}
const fmt = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.`;

/** PATCH /api/driver/availability */
export function setAvailability(uid: string, b: Record<string, any>) {
  const limited = !!b.limited;
  const days: Record<string, string[]> = {};
  if (b.days && typeof b.days === 'object') {
    for (const [k, v] of Object.entries(b.days)) {
      if (!WEEKDAYS.some(([n]) => String(n) === k)) fail(400, 'validation', 'Unbekannter Wochentag.');
      if (!Array.isArray(v) || v.some(s => !SLOTS.includes(String(s)))) fail(400, 'validation', 'Unbekanntes Zeitfenster.');
      const slots = SLOTS.filter(s => (v as string[]).includes(s));
      if (slots.length) days[k] = slots;
    }
  }
  if (limited && !Object.keys(days).length) fail(400, 'no_times', 'Wähle mindestens ein Zeitfenster – oder stell auf „Immer verfügbar“.');
  const awayUntil = b.awayUntil ? String(b.awayUntil) : null;
  const awayFrom = awayUntil && b.awayFrom ? String(b.awayFrom) : null;
  for (const x of [awayFrom, awayUntil]) if (x && !DATE.test(x)) fail(400, 'validation', 'Bitte prüfe das Datum.');
  if (awayFrom && awayUntil && awayFrom > awayUntil) fail(400, 'away_order', 'Das Ende der Abwesenheit liegt vor dem Beginn.');
  if (awayUntil && awayUntil < berlinDate()) fail(400, 'away_past', 'Das Ende der Abwesenheit liegt in der Vergangenheit.');
  run('UPDATE drivers SET availability_limited = ?, availability = ?, away_from = ?, away_until = ? WHERE user_id = ?',
    limited ? 1 : 0, JSON.stringify(limited ? days : (Object.keys(days).length ? days : {})), awayFrom, awayUntil, uid);
  return availabilityOut(uid);
}

export function availabilityOut(uid: string) {
  const d = one('SELECT * FROM drivers WHERE user_id = ?', uid) ?? fail(403, 'forbidden', 'Kein Fahrerkonto.');
  const a = availabilityOf(d!);
  return { ...a, summary: availabilitySummary(a), awayToday: isAway(d!, berlinDate()), slots: SLOTS, weekdays: WEEKDAYS.map(([n, name]) => ({ n, name })) };
}
