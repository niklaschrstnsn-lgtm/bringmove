/* Öffentliches Profil: Profilbild, „Über mich“ und Vertrauens-Merkmale (wie bei Kleinanzeigen).
 * Profilbild + Über mich für alle Konten (Kunde, Fahrer, Unternehmen). Merkmale werden aus echten Daten berechnet:
 *  - Zufriedenheit: Durchschnitt der Marktplatz-Bewertungen (ab 2 Bewertungen) – TOP ≥ 4,5 · OK ≥ 3,5 · sonst „Na ja“
 *  - Freundlich: mindestens 3 Bewertungen, Durchschnitt ≥ 4,5
 *  - Zuverlässig: mindestens 3 abgeschlossene Käufe/Verkäufe und höchstens 10 % selbst storniert
 *  - Antwortzeit: Median der ersten Antwort als Verkäufer in Marktplatz-Chats (ab 2 beantworteten Chats)
 * Keine Nicht-ASCII-Zeichen in Regex (Browser-Demo). */
import { one, all, run, now } from './db.ts';
import { config } from './config.ts';
import { fail } from './domain.ts';
import { contactFindings } from './contact.ts';

export const BIO_MAX = 400;

const fileUrl = (file?: string | null) => file ? `${config.publicUrl}/uploads/${file}` : null;
export function avatarUrlOf(uid: string): string | null {
  return fileUrl(one('SELECT up.file FROM users u JOIN uploads up ON up.id = u.avatar_upload WHERE u.id = ?', uid)?.file as string | undefined);
}
/** Gesprächspartner in der Chat-Liste: Bild (photo = Upload-ID, z. B. aus dem Festpreis-Angebot, sonst Profilbild) und Anfangsbuchstaben. Gelöschte Konten ohne Bild */
export function chatPerson(uid: string, photo?: string | null) {
  const u = one('SELECT first_name, last_name, deleted_at FROM users WHERE id = ?', uid);
  if (!u) return null;
  const own = photo ? fileUrl(one('SELECT file FROM uploads WHERE id = ?', photo)?.file as string | undefined) : null;
  return { avatarUrl: u.deleted_at ? null : own ?? avatarUrlOf(uid), initials: (String(u.first_name).slice(0, 1) + String(u.last_name).slice(0, 1)).toUpperCase() };
}
export function bioOf(uid: string): string | null {
  return (one('SELECT bio FROM users WHERE id = ? AND deleted_at IS NULL', uid)?.bio as string | null | undefined) ?? null;
}

/** „Über mich“ speichern – leer löscht. Keine Kontaktdaten (Schutz vor Betrug außerhalb der App). */
export function setBio(uid: string, raw: unknown) {
  const text = String(raw ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length > BIO_MAX) fail(400, 'bio', `Bitte höchstens ${BIO_MAX} Zeichen.`);
  const found = contactFindings(text);
  if (found.length) fail(400, 'bio', `Bitte keine Kontaktdaten ins Profil schreiben (erkannt: ${found.join(', ')}). Ihr könnt in der App schreiben.`);
  run('UPDATE users SET bio = ? WHERE id = ?', text || null, uid);
  return text || null;
}

/** Kundenprofil für Kuriere (Freigabe Eigentümer 23.12.2026): bewusst wenig – kein Nachname, keine Kontaktdaten, keine Kommentare.
 *  Sterne vergeben Kuriere; sie zählen wie beim Kurierprofil erst, wenn beide bewertet haben oder nach 14 Tagen. */
export function customerPublic(uid: string) {
  const u = one('SELECT first_name, created_at FROM users WHERE id = ? AND deleted_at IS NULL', uid) ?? fail(404, 'not_found', 'Dieses Konto gibt es nicht mehr.');
  const r = one(`SELECT AVG(r.stars) avg, COUNT(*) n FROM ratings r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = ? AND r.from_role = 'driver'
    AND (EXISTS (SELECT 1 FROM ratings r2 WHERE r2.order_id = r.order_id AND r2.from_role = 'customer') OR r.created_at < ?)`, uid, now() - 14 * 86400_000)!;
  return { firstName: u!.first_name as string, initial: String(u!.first_name).slice(0, 1).toUpperCase(), avatarUrl: avatarUrlOf(uid), memberSince: u!.created_at as number,
    rating: r.n ? Math.round(r.avg * 10) / 10 : null, ratingCount: r.n as number,
    transports: one(`SELECT COUNT(*) n FROM orders WHERE customer_id = ? AND status = 'delivered'`, uid)!.n as number };
}

export type Trust = {
  satisfaction: 'top' | 'ok' | 'low' | null;
  friendly: boolean;
  reliable: boolean;
  /** Median der ersten Antwort in Minuten, null = zu wenige Daten */
  replyMinutes: number | null;
  replyLabel: string | null;
  activeItems: number;
};

export function replyLabel(min: number | null): string | null {
  if (min == null) return null;
  if (min <= 60) return 'Antwortet meist innerhalb einer Stunde';
  if (min <= 6 * 60) return 'Antwortet meist innerhalb weniger Stunden';
  if (min <= 24 * 60) return 'Antwortet meist innerhalb eines Tages';
  return null;
}

/** Erste Antwort des Verkäufers je Chat (letzte 30 Chats mit Käufer-Nachricht) */
function replyMinutes(uid: string): number | null {
  const threads = all('SELECT thread, buyer_id FROM item_threads WHERE seller_id = ? ORDER BY last_at DESC LIMIT 30', uid);
  const waits: number[] = [];
  for (const t of threads) {
    const first = one('SELECT created_at FROM messages WHERE thread = ? AND sender_id = ? AND system = 0 ORDER BY created_at LIMIT 1', t.thread, t.buyer_id);
    if (!first) continue;
    const answer = one('SELECT created_at FROM messages WHERE thread = ? AND sender_id = ? AND system = 0 AND created_at >= ? ORDER BY created_at LIMIT 1', t.thread, uid, first.created_at);
    if (answer) waits.push((answer.created_at - first.created_at) / 60_000);
    else if (now() - first.created_at > 24 * 3600_000) waits.push(Infinity); // nie geantwortet zählt als langsam
  }
  if (waits.filter(Number.isFinite).length < 2) return null;
  waits.sort((a, b) => a - b);
  const mid = waits[Math.floor((waits.length - 1) / 2)];
  return Number.isFinite(mid) ? Math.max(1, Math.round(mid)) : null;
}

export function trustOf(uid: string): Trust {
  const r = one('SELECT COUNT(*) n, AVG(stars) avg FROM purchase_ratings WHERE to_id = ?', uid)!;
  const satisfaction = r.n >= 2 ? (r.avg >= 4.5 ? 'top' : r.avg >= 3.5 ? 'ok' : 'low') : null;
  const done = one(`SELECT COUNT(*) n FROM purchases WHERE (seller_id = ? OR buyer_id = ?) AND status = 'completed'`, uid, uid)!.n as number;
  const cancelled = one(`SELECT COUNT(DISTINCT p.id) n FROM purchases p JOIN purchase_events e ON e.purchase_id = p.id
    WHERE p.status = 'cancelled' AND ((p.seller_id = ? AND e.text LIKE 'Storniert von Verk%') OR (p.buyer_id = ? AND e.text LIKE 'Storniert von K%'))`, uid, uid)!.n as number;
  const min = replyMinutes(uid);
  return {
    satisfaction,
    friendly: r.n >= 3 && r.avg >= 4.5,
    reliable: done >= 3 && cancelled <= (done + cancelled) * 0.1,
    replyMinutes: min,
    replyLabel: replyLabel(min),
    activeItems: one(`SELECT COUNT(*) n FROM items WHERE seller_id = ? AND status = 'active' AND expires_at > ? AND deleted_at IS NULL`, uid, now())!.n as number,
  };
}
