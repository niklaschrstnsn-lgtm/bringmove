/* Live-Standort des Kuriers – nur freiwillig, je Auftrag, zeitlich begrenzt (Vorgabe Eigentümer 22.12.2026)
 *
 * - Teilen geht nur im Status „Unterwegs“ (in_transit: nach bestätigter Abholung, vor der Ankunft am Lieferort) und nur,
 *   wenn der Kurier es für genau diesen Auftrag selbst einschaltet. Ohne Freigabe läuft der Auftrag unverändert weiter;
 *   nichts im Auftragsmarkt, bei Bewertungen oder Sperren darf diese Tabelle lesen.
 * - Es endet automatisch: Ankunft am Lieferort, Zustellung, Storno, gemeldetes Problem, Fahrerwechsel, „Offline“, Abmelden,
 *   Sperre, spätestens nach MAX_SHARE. Beenden durch den Kurier jederzeit.
 * - Gespeichert wird nur die letzte Position, auf etwa 10 m gerundet (Wunsch Eigentümer 24.12.2026: der Kunde sieht die Straße),
 *   direkt bei der Freigabe – kein Verlauf, kein Tempo. Wer noch der alten Fassung zugestimmt hat, bleibt bei etwa 100 m. Beim Ende wird sie gelöscht; übrig bleibt das Protokoll der Einwilligung (wann, welcher Text, warum beendet).
 * - Sehen kann sie nur der Kunde dieses Auftrags und der Kurier selbst – nicht das Firmenkonto, nicht das Team.
 * Texte sind ein Entwurf und vor dem Start anwaltlich zu prüfen (docs/texte/RECHTSTEXTE_ENTWURF.md, Teil C). */
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { config } from './config.ts';
import { fail, num } from './domain.ts';
import type { Auth } from './auth.ts';

/** Text der Einwilligung. Ändert er sich: neue Fassung eintragen und die alte in SHARE_ARCHIVE behalten. */
export const SHARE_CONSENT = {
  version: '2026-12-24',
  text: 'Ich teile meinen genauen Live-Standort mit dem Kunden dieses Auftrags. Er sieht unterwegs auf einer Karte, in welcher Straße ich bin und wann ich ankomme. Das ist freiwillig und gilt nur für diesen Auftrag. Es endet automatisch, sobald ich am Lieferort bin oder der Auftrag abgebrochen wird. Ich kann es jederzeit beenden.',
} as const;
export const SHARE_ARCHIVE: { version: string; text: string }[] = [
  { version: '2026-12-22', text: 'Ich teile meinen ungefähren Live-Standort mit dem Kunden dieses Auftrags, damit er sieht, wann ich ankomme. Das ist freiwillig und gilt nur für diesen Auftrag. Es endet automatisch, sobald ich am Lieferort bin oder der Auftrag abgebrochen wird. Ich kann es jederzeit beenden.' },
];
/** Hat der Kurier der straßengenauen Fassung zugestimmt? Nur dann feiner runden. */
export const isPrecise = (s: Row) => s.text_version !== '2026-12-22';
const textOf = (v: string) => (v === SHARE_CONSENT.version ? SHARE_CONSENT.text : SHARE_ARCHIVE.find(a => a.version === v)?.text ?? null);

export type EndReason = 'courier' | 'arrived' | 'finished' | 'issue' | 'offline' | 'logout' | 'expired';
const END_LABEL: Record<EndReason, string> = {
  courier: 'Vom Kurier beendet', arrived: 'Am Lieferort angekommen', finished: 'Auftrag beendet', issue: 'Problem gemeldet',
  offline: 'Offline gegangen', logout: 'Abgemeldet', expired: 'Automatisch nach Zeitablauf',
};
const MAX_SHARE = 6 * 3600_000;
export const FRESH_POSITION = 10 * 60_000;
/** 4 Nachkommastellen = etwa 10 m, 3 = etwa 100 m (alte Fassung) */
const rounded = (x: number, precise: boolean) => { const f = precise ? 10_000 : 1000; return Math.round(x * f) / f; };

/** Darf für diesen Auftrag gerade geteilt werden? */
const shareable = (o: Row) => o.status === 'in_transit' && !(o.issue_at && !o.issue_resolved_at);
const rider = (o: Row): string | null => o.assigned_driver_id ?? o.driver_id ?? null;

function end(where: string, args: any[], reason: EndReason) {
  return run(`UPDATE location_shares SET ended_at = ?, end_reason = ?, lat = NULL, lng = NULL, heading = NULL, located_at = NULL WHERE ended_at IS NULL AND ${where}`, now(), reason, ...args);
}
export const endSharingOf = (uid: string, reason: EndReason) => end('user_id = ?', [uid], reason);
export const endSharingFor = (orderId: string, reason: EndReason) => end('order_id = ?', [orderId], reason);

/** Gültige Freigabe eines Auftrags – immer hierüber lesen, damit ein abgelaufener Stand nie sichtbar wird */
export function activeShare(o: Row): Row | null {
  const s = one('SELECT * FROM location_shares WHERE order_id = ? AND ended_at IS NULL', o.id);
  return s && shareable(o) && s.user_id === rider(o) && now() - s.started_at < MAX_SHARE ? s : null;
}
/** Frische Position oder null */
export function sharedPosition(o: Row): { lat: number; lng: number; heading: number | null; at: number } | null {
  const s = activeShare(o);
  return s?.lat != null && now() - s.located_at < FRESH_POSITION ? { lat: s.lat, lng: s.lng, heading: s.heading, at: s.located_at } : null;
}
/** Für /api/me: laufende Freigabe des Kuriers (die App sendet nur, solange sie hier steht). precise: die App darf straßengenau senden */
export function currentShare(uid: string): { orderId: string; title: string; since: number; precise: boolean } | null {
  const s = one('SELECT order_id, started_at, text_version FROM location_shares WHERE user_id = ? AND ended_at IS NULL', uid);
  const o = s && one('SELECT * FROM orders WHERE id = ?', s.order_id);
  return s && o && activeShare(o) ? { orderId: o.id, title: o.title, since: s.started_at, precise: isPrecise(s) } : null;
}

/** POST /api/orders/:oid/location-sharing {share, version} */
export function setSharing(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || rider(o) !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (b.share !== true) { end('order_id = ? AND user_id = ?', [orderId, auth.userId], 'courier'); return currentShare(auth.userId); }
  if (!shareable(o!)) fail(409, 'not_in_transit', 'Den Live-Standort kannst du nur teilen, während du mit dem Gegenstand unterwegs bist.');
  if (b.version !== SHARE_CONSENT.version) fail(400, 'consent', 'Bitte bestätige den Hinweis zum Live-Standort noch einmal.');
  const d = one('SELECT online, account_type FROM drivers WHERE user_id = ?', auth.userId)!;
  // Teamfahrer haben keinen Online-Schalter – für alle anderen gilt: offline = kein Standort
  if (!d.online && d.account_type !== 'employee') fail(409, 'offline', 'Du bist offline. Im Offline-Modus teilt BringMove keinen Standort – geh zuerst online.');
  if (!activeShare(o!)) tx(() => {
    endSharingOf(auth.userId, 'expired'); endSharingFor(orderId, 'expired'); // abgelaufene Reste
    run('INSERT INTO location_shares (id, order_id, user_id, text_version, started_at) VALUES (?,?,?,?,?)', id('loc'), orderId, auth.userId, SHARE_CONSENT.version, now());
  });
  return currentShare(auth.userId);
}

/** POST /api/driver/location – ohne gültige Freigabe wird nichts gespeichert (active: false → App hört auf zu senden) */
export function recordPosition(uid: string, b: Record<string, any>) {
  const lat = num(b, 'lat', -90, 90), lng = num(b, 'lng', -180, 180);
  const cur = currentShare(uid);
  if (!cur) return { ok: true, active: false };
  const heading = Number.isFinite(Number(b.heading)) && b.heading != null ? Math.round(Number(b.heading)) % 360 : null;
  run('UPDATE location_shares SET lat = ?, lng = ?, heading = ?, located_at = ? WHERE order_id = ? AND user_id = ? AND ended_at IS NULL', rounded(lat, cur.precise), rounded(lng, cur.precise), heading, now(), cur.orderId, uid);
  return { ok: true, active: true };
}

/** Job: Freigaben beenden, deren Auftrag nicht mehr „Unterwegs“ ist oder die zu lange laufen; veraltete Positionen löschen */
export function cleanupSharing() {
  let n = 0;
  for (const s of all('SELECT * FROM location_shares WHERE ended_at IS NULL')) {
    const o = one('SELECT * FROM orders WHERE id = ?', s.order_id);
    if (o && activeShare(o)) continue;
    end('id = ?', [s.id], o && shareable(o) ? 'expired' : 'finished'); n++;
  }
  run('UPDATE location_shares SET lat = NULL, lng = NULL, heading = NULL, located_at = NULL WHERE located_at < ?', now() - FRESH_POSITION);
  return { ended: n };
}

/** Protokoll der Einwilligungen (ohne Orte) – für die Seite „Live-Standort“ und die Datenauskunft */
export const sharingLog = (uid: string, limit = 500) => all(`SELECT s.*, o.title FROM location_shares s JOIN orders o ON o.id = s.order_id WHERE s.user_id = ? ORDER BY s.started_at DESC LIMIT ${limit}`, uid)
  .map(s => ({ orderId: s.order_id as string, title: s.title as string, version: s.text_version as string, text: textOf(s.text_version), startedAt: s.started_at as number, endedAt: s.ended_at as number | null, endReason: s.end_reason ? END_LABEL[s.end_reason as EndReason] ?? s.end_reason : null }));
/** GET /api/driver/location-sharing */
export const sharingOut = (uid: string) => ({ consent: SHARE_CONSENT, active: currentShare(uid), log: sharingLog(uid, 10) });

/** Beim Abmelden endet das Teilen. Browser-Demo: dort meldet man sich im selben Browser ab, um die Kundensicht zu testen. */
export const endOnLogout = (uid: string) => { if (!config.simulateDrive) endSharingOf(uid, 'logout'); };
