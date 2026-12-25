/* E-Mail an das Team, wenn in der Konsole etwas Neues zu prüfen ist (Marktplatz-Start 25.12.2026): Meldungen, Inserate, Anzeigen und Webseiten.
 * Nur Anzahl und Art, nie Namen oder Inhalte. Höchstens eine Mail je Stunde, bei roten Meldungen (Betrug, Gefahr) alle zehn Minuten.
 * Jeder Fall wird nur einmal gemeldet (Tabelle team_news). Alles andere steht im Cockpit unter „Wartet auf dich“. */
import { all, now, one, run, tx } from './db.ts';
import { sendSafe, templates } from './email.ts';
import { triageOf } from './moderation.ts';

const HOUR = 3600_000, plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

export function teamNews(t = now()) {
  const known = new Set(all('SELECT ref FROM team_news').map(r => r.ref as string)), fresh = (refs: string[]) => refs.filter(r => !known.has(r));
  const reports = all(`SELECT id, reason, triage FROM reports WHERE status = 'open'`), red = fresh(reports.filter(r => triageOf(r) === 'red').map(r => 'r:' + r.id));
  const parts: [string[], string, string][] = [
    [fresh(reports.map(r => 'r:' + r.id)), 'neue Meldung', 'neue Meldungen'],
    [fresh(all(`SELECT id, updated_at FROM items WHERE status = 'review' AND deleted_at IS NULL`).map(i => 'i:' + i.id)), 'Inserat in Prüfung', 'Inserate in Prüfung'],
    [fresh(all(`SELECT id FROM business_ads WHERE status = 'review'`).map(a => 'a:' + a.id)), 'Anzeige zu prüfen', 'Anzeigen zu prüfen'],
    [fresh(all('SELECT id, review_at FROM local_sites WHERE review IS NOT NULL').map(s => `s:${s.id}:${s.review_at}`)), 'Webseite zu prüfen', 'Webseiten zu prüfen'],
  ];
  const refs = parts.flatMap(p => p[0]); if (!refs.length) return 0;
  const last = (one('SELECT MAX(created_at) t FROM team_news')?.t ?? 0) as number; if (!red.length && t - last < HOUR) return 0; // kommt in der nächsten Mail mit
  tx(() => { for (const r of refs) run('INSERT INTO team_news (ref, created_at) VALUES (?,?)', r, t); run('DELETE FROM team_news WHERE created_at < ?', t - 365 * 24 * HOUR); });
  const lines = parts.filter(p => p[0].length).map(p => plural(p[0].length, p[1], p[2]));
  for (const s of all(`SELECT u.email, u.first_name FROM staff s JOIN users u ON u.id = s.user_id WHERE s.active = 1 AND s.staff_role IN ('owner','admin') AND u.deleted_at IS NULL`)) void sendSafe(s.email, 'teamNews', templates.teamNews(s.first_name, lines, red.length > 0));
  return refs.length;
}
