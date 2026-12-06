/* Drosselung in der Datenbank (überlebt Neustarts und gilt für mehrere Server-Prozesse).
 * Schlüssel werden gehasht gespeichert – keine E-Mail-Adressen oder IPs im Klartext. */
import { createHash } from 'node:crypto';
import { one, run, now } from './db.ts';
import { fail } from './domain.ts';

const hashKey = (key: string) => createHash('sha256').update(key).digest('base64url').slice(0, 24);
let calls = 0;

/** Anzahl der Treffer für `key` im Zeitfenster */
export function hitsFor(key: string, windowMs: number) {
  return one('SELECT COUNT(*) n FROM rate_hits WHERE key = ? AND at > ?', hashKey(key), now() - windowMs)!.n as number;
}
/** Treffer zählen (ohne Prüfung) */
export function recordHit(key: string) {
  run('INSERT INTO rate_hits (key, at) VALUES (?, ?)', hashKey(key), now());
  // Aufräumen: alte Einträge (älter als 1 Tag) gelegentlich löschen
  if (++calls % 200 === 0) run('DELETE FROM rate_hits WHERE at < ?', now() - 86400_000);
}
/** Prüft das Limit und zählt den Treffer; wirft 429, wenn es überschritten ist */
export function throttle(key: string, limit: number, windowMs: number, message = 'Zu viele Versuche. Bitte warte ein paar Minuten.', code = 'rate_limited') {
  if (hitsFor(key, windowMs) >= limit) fail(429, code, message);
  recordHit(key);
}
/** Treffer für einen Schlüssel löschen (z. B. nach erfolgreicher Anmeldung) */
export function clearHits(key: string) { run('DELETE FROM rate_hits WHERE key = ?', hashKey(key)); }
/** Nur für Tests: alle Drosselungen mit diesem Präfix zurücksetzen geht nicht (gehasht) – daher alles löschen */
export function clearAllHits() { run('DELETE FROM rate_hits'); }
