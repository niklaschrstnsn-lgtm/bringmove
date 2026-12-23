/* Neutrale Hinweise zu Gewerbe und Steuern, in Stufen nach den Jahressummen (psttg.ts).
 * Nur Information: kein Punktestand, keine Sperre, kein Einfluss auf Sichtbarkeit, Reihenfolge oder Aufträge – `hints` wird
 * ausschließlich hier, im Profil, in der Datenauskunft und in der Konsole gelesen. Je Jahr und Stufe höchstens ein Hinweis; wer
 * mehrere Stufen auf einmal erreicht, bekommt nur die höchste. „Gelesen“ speichert Zeitpunkt und den angezeigten Wortlaut.
 * Texte und Stufen sind ein Entwurf (Anwalt/Steuerberatung, docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md). */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now } from './db.ts';
import { berlinDate, fail } from './domain.ts';
import { requireAuth } from './auth.ts';
import { notify } from './messaging.ts';

/** Stufen: Aufträge ODER Umsatz im Kalenderjahr. Stufe 3 = die im PStTG genannten Werte (gelten dort für Waren, siehe psttg.ts) */
export const HINT_STAGES = [{ stage: 1, count: 10, cents: 700_00 }, { stage: 2, count: 20, cents: 1400_00 }, { stage: 3, count: 30, cents: 2000_00 }] as const;
const HINT_VERSION = '2026-12-21';
const END = 'Das ist nur eine Information, keine Rechts- oder Steuerberatung. Sie ändert nichts an deinem Konto, deiner Sichtbarkeit oder deinen Aufträgen.';
type Kind = 'private' | 'commercial' | 'company';

export function hintText(kind: Kind, stage: number): { title: string; text: string } {
  const trade = kind === 'private'
    ? 'Privat möglich sind gelegentliche Mitnahmen auf eigenen Wegen gegen reine Fahrtkostenbeteiligung. Wer regelmäßig oder mit Gewinn liefert, braucht in der Regel ein Gewerbe. Du kannst deinen Status jederzeit ändern lassen – schreib uns dafür im Support-Chat.'
    : kind === 'commercial' ? 'Bewahre deine Belege aus der App für deine Steuer auf. Ob du Umsatzsteuer ausweisen musst, hängt von deinen gesamten Einnahmen ab.'
      : 'Die Belege zu euren Aufträgen findet ihr unter „Meine Einnahmen“.';
  const tax = 'BringMove kann gesetzlich verpflichtet sein, deine Jahressummen an das Bundeszentralamt für Steuern zu melden. Vor einer Meldung informieren wir dich.';
  if (stage === 1) return { title: 'Gut zu wissen: Gewerbe und Steuern', text: `${trade}\n\n${END}` };
  if (stage === 2) return { title: 'Deine Jahressumme wächst', text: `Um Gewerbe und Steuern kümmerst du dich selbst. ${trade}\n\n${tax}\n\n${END}` };
  return { title: '30 Aufträge oder 2.000 € in diesem Jahr', text: `${tax} Halte dafür deine Steuer-Identifikationsnummer bereit – in der App musst du sie jetzt nicht angeben.\n\n${trade}\n\n${END}` };
}

/** Nach jeder Neuberechnung der Jahressummen: höchste erreichte Stufe des laufenden Jahres anlegen (mehrfach aufrufbar) */
export function raiseHint(uid: string) {
  const year = Number(berlinDate().slice(0, 4));
  const t = one('SELECT transactions, revenue_cents FROM provider_year_totals WHERE user_id = ? AND year = ?', uid, year); if (!t) return;
  const s = HINT_STAGES.filter(x => t.transactions >= x.count || t.revenue_cents >= x.cents).at(-1); if (!s) return;
  if (one('SELECT 1 FROM courier_hints WHERE user_id = ? AND year = ? AND stage >= ?', uid, year, s.stage)) return;
  const d = one('SELECT account_type, courier_status FROM drivers WHERE user_id = ?', uid); if (!d) return;
  if (d.account_type === 'individual' && d.courier_status === 'private_cost_sharing') return; // Private haben seit 23.12.2026 eine feste Grenze mit eigenen Hinweisen (privatelimit.ts)
  const h = hintText(d.account_type === 'company' ? 'company' : d.courier_status === 'private_cost_sharing' ? 'private' : 'commercial', s.stage);
  run('INSERT INTO courier_hints (id, user_id, year, stage, text_version, title, text, created_at) VALUES (?,?,?,?,?,?,?,?)', id('ch'), uid, year, s.stage, HINT_VERSION, h.title, h.text, now());
  notify(uid, { type: 'hint', title: h.title, body: 'Im Profil findest du eine kurze Information dazu.', link: { screen: 'driver/profile' } });
}

const out = (r: Record<string, any>) => ({ id: r.id as string, year: r.year as number, stage: r.stage as number, title: r.title as string, text: r.text as string, version: r.text_version as string, at: r.created_at as number, confirmedAt: r.confirmed_at as number | null });
export const hintsOf = (uid: string) => all('SELECT * FROM courier_hints WHERE user_id = ? ORDER BY created_at DESC', uid).map(out);
/** Der neueste Hinweis, solange er nicht als gelesen bestätigt ist (ältere Stufen erledigen sich damit) */
export function openHint(uid: string) { const h = hintsOf(uid)[0]; return h && !h.confirmedAt ? h : null; }

export function registerHintRoutes(app: FastifyInstance) {
  app.post('/api/driver/hints/:hid/confirm', async req => {
    const a = requireAuth(req, 'driver');
    const h = one('SELECT id FROM courier_hints WHERE id = ? AND user_id = ?', (req.params as any).hid, a.userId) ?? fail(404, 'not_found', 'Hinweis nicht gefunden.');
    if ((req.body as any)?.confirm !== true) fail(400, 'validation', 'Bitte bestätige, dass du den Hinweis gelesen hast.');
    run('UPDATE courier_hints SET confirmed_at = ? WHERE id = ? AND confirmed_at IS NULL', now(), h!.id);
    return { ok: true, confirmedAt: one('SELECT confirmed_at FROM courier_hints WHERE id = ?', h!.id)!.confirmed_at };
  });
}
