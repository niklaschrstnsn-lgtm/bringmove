/* KI-Hilfe: Schalter, Zustimmung, Kostengrenzen, Protokoll (docs/VERSCHMELZEN.md Teile a und b; Tabellen vom Eigentümer am 31.12.2026 freigegeben).
 *  - ASSISTANT_ENABLED: leer = aus für alle, „test“ = nur Konten aus AI_PREVIEW_EMAILS (leer = PHONE_EXEMPT_EMAILS), „on“ = alle Kunden. Ohne MISTRAL_API_KEY immer aus (503).
 *  - Ohne gültige Zustimmung (CONSENT.version) kein Aufruf. Widerruf wirkt sofort und geht immer, auch wenn die KI-Hilfe aus ist.
 *  - Vor jedem Aufruf wird der höchstmögliche Preis im Protokoll vorgemerkt, danach durch den echten ersetzt. So halten die Grenzen auch bei gleichzeitigen Anfragen.
 *  - Im Protokoll steht nie der Text. Löschung nach KEEP_DAYS und mit dem Konto.
 *  - Nichts in Buchung, Zahlung oder Storno darf dieses Modul benutzen. */
import type { FastifyInstance } from 'fastify';
import { AI_MODEL, MAX_ANSWER_TOKENS, costMicros, suggest } from './assistant.ts';
import { requireAuth } from './auth.ts';
import { config } from './config.ts';
import { all, id, now, one, run } from './db.ts';
import { addDays, berlinDate, fail } from './domain.ts';
import { isShopAccount } from './shopaccount.ts';
import { throttle } from './ratelimit.ts';
import { requireStaff } from './staff.ts';

const DAY = 86400_000;
export const KEEP_DAYS = 90, PER_DAY = 30, AHEAD_DAYS = 14;
/** Text geändert → neue Fassung, dann fragt die App erneut */
export const CONSENT = { version: '2026-12-31', text: [
  'Die KI versteht, was du schreibst oder sagst, und füllt die Anfrage für dich aus. Dein Text geht dafür an Mistral AI in Frankreich. Adressen, Telefonnummern und E-Mail-Adressen nehmen wir vorher heraus, soweit unser Filter sie erkennt.',
  'Bitte nenne nichts Vertrauliches, zum Beispiel zu deiner Gesundheit.',
  'Die KI kann sich irren. Prüfe die Angaben, bevor du sie abschickst. Die KI bucht und bezahlt nie für dich.'] };
/** Obergrenze für einen Aufruf: Anweisung, Antwortformat und Text bleiben sicher unter 2.500 Token */
const RESERVE = costMicros(2500, MAX_ANSWER_TOKENS);
const REASON = 'Die KI-Hilfe ist gerade nicht verfügbar. Füll die Anfrage bitte selbst aus.';

export function aiAvailable(uid: string): boolean {
  if (config.assistant === 'off' || !config.mistralKey || isShopAccount(uid)) return false;
  if (config.assistant === 'on') return true;
  const u = one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid);
  return !!u?.email_verified && config.aiPreviewEmails.includes(String(u.email).toLowerCase());
}
const consentRow = (uid: string) => one('SELECT * FROM ai_consents WHERE user_id = ? AND revoked_at IS NULL ORDER BY granted_at DESC LIMIT 1', uid);
export const aiConsent = (uid: string) => consentRow(uid)?.version === CONSENT.version;
/** Für /api/me. null = weder verfügbar noch eingeschaltet, dann zeigt die App nichts */
export const aiOut = (uid: string) => { const available = aiAvailable(uid), on = !!consentRow(uid); return available || on ? { available, on: on && aiConsent(uid), given: on } : null; };

/** Monatsanfang in deutscher Zeit, eine Stunde früher gerechnet (Sommerzeit): zählt eher zu viel als zu wenig */
const monthStart = () => Date.parse(berlinDate().slice(0, 7) + '-01T00:00:00Z') - 2 * 3600_000;
const spent = () => one('SELECT COALESCE(SUM(cost_micros), 0) c FROM ai_calls WHERE at >= ?', monthStart())!.c as number;
export const aiStats = () => ({ mode: config.assistant, key: !!config.mistralKey, limit: config.aiMonthlyEuro, spent: spent() / 1e6, consents: one('SELECT COUNT(DISTINCT user_id) n FROM ai_consents WHERE revoked_at IS NULL')!.n as number,
  results: all('SELECT result, COUNT(*) n FROM ai_calls WHERE at >= ? GROUP BY result ORDER BY n DESC', monthStart()).map(r => ({ result: r.result as string, count: r.n as number })) });

export function forgetAi(uid: string) {
  // Kosten zählen weiter gegen das Monatsbudget, aber ohne Bezug zum Konto; im nächsten Monat räumt cleanupAi sie weg
  run('DELETE FROM ai_calls WHERE user_id = ? AND at < ?', uid, monthStart()); run('UPDATE ai_calls SET user_id = NULL WHERE user_id = ?', uid);
  run('DELETE FROM ai_consents WHERE user_id = ?', uid);
}
export function cleanupAi() { run('DELETE FROM ai_calls WHERE at < ? OR (user_id IS NULL AND at < ?)', now() - KEEP_DAYS * DAY, monthStart()); }
const iso = (ms?: number | null) => ms ? new Date(ms).toISOString() : null;
export const aiExport = (uid: string) => ({
  zustimmungen: all('SELECT version, granted_at, revoked_at FROM ai_consents WHERE user_id = ? ORDER BY granted_at', uid).map(r => ({ fassung: r.version, eingeschaltet: iso(r.granted_at), ausgeschaltet: iso(r.revoked_at) })),
  nutzung: all('SELECT at, purpose, model, input_tokens, output_tokens, cost_micros, result FROM ai_calls WHERE user_id = ? ORDER BY at', uid).map(r => ({ am: iso(r.at), zweck: r.purpose, modell: r.model, eingabe: r.input_tokens, antwort: r.output_tokens, kostenEuro: r.cost_micros / 1e6, ergebnis: r.result })) });

/** Für Tests austauschbar */
export const provider: { fetcher?: typeof fetch } = {};

export function registerAiRoutes(app: FastifyInstance) {
  app.get('/api/ai/consent', async req => { const a = requireAuth(req); return { ...CONSENT, state: aiOut(a.userId) }; });
  app.put('/api/ai/consent', async req => {
    const a = requireAuth(req), on = (req.body as { on?: unknown; version?: unknown } | null)?.on;
    if (typeof on !== 'boolean') fail(400, 'validation', 'Bitte wähle „ein“ oder „aus“.');
    if (on && !aiAvailable(a.userId)) fail(503, 'ai_off', REASON);
    if (on && (req.body as { version?: unknown }).version !== CONSENT.version) fail(409, 'consent_changed', 'Der Text hat sich geändert. Bitte lies ihn noch einmal.');
    if (!on || !aiConsent(a.userId)) {
      run('UPDATE ai_consents SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', now(), a.userId);
      if (on) run('INSERT INTO ai_consents (id, user_id, version, granted_at) VALUES (?,?,?,?)', id('aico'), a.userId, CONSENT.version, now());
    }
    return { ...CONSENT, state: aiOut(a.userId) };
  });
  /** Text → Vorschlag für die Anfrage. suggestion null = ohne KI weiter, die App zeigt message und das normale Formular */
  app.post('/api/ai/request', async req => {
    const a = requireAuth(req, 'customer'), text = (req.body as { text?: unknown } | null)?.text;
    if (!aiAvailable(a.userId)) fail(503, 'ai_off', REASON);
    if (!aiConsent(a.userId)) fail(403, 'ai_consent', 'Bitte schalte die KI-Hilfe zuerst ein.');
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) fail(400, 'validation', 'Bitte beschreib kurz, was transportiert werden soll.');
    if (one('SELECT COUNT(*) n FROM ai_calls WHERE user_id = ? AND at > ?', a.userId, now() - DAY)!.n >= PER_DAY) fail(429, 'ai_limit', 'Für heute ist die KI-Hilfe aufgebraucht. Füll die Anfrage bitte selbst aus.');
    if (spent() + RESERVE > config.aiMonthlyEuro * 1e6) fail(503, 'ai_budget', REASON);
    throttle('ai:' + a.userId, 6, 60_000, 'Einen Moment bitte, dann geht es weiter.');
    const cid = id('aic'), u = one('SELECT first_name, last_name FROM users WHERE id = ?', a.userId)!, today = berlinDate();
    run('INSERT INTO ai_calls (id, user_id, at, purpose, model, input_tokens, output_tokens, cost_micros, result) VALUES (?,?,?,?,?,0,0,?,?)', cid, a.userId, now(), 'anfrage', AI_MODEL, RESERVE, 'running');
    const r = await suggest({ text: text as string, names: [u.first_name, u.last_name], today, days: Array.from({ length: AHEAD_DAYS + 1 }, (_, i) => addDays(today, i)), key: config.mistralKey, fetcher: provider.fetcher });
    // Bei Zeitüberschreitung kann Mistral trotzdem gerechnet haben: der vorgemerkte Betrag bleibt stehen
    const cost = r.ok || r.reason !== 'timeout' ? r.costMicros : RESERVE;
    run('UPDATE ai_calls SET input_tokens = ?, output_tokens = ?, cost_micros = ?, result = ? WHERE id = ?', r.input, r.output, cost, r.ok ? 'ok' : r.reason, cid);
    if (!aiConsent(a.userId)) fail(403, 'ai_consent', 'Die KI-Hilfe ist ausgeschaltet.'); // während des Aufrufs widerrufen
    if (r.ok) return { suggestion: r.suggestion, message: null };
    return { suggestion: null, message: r.reason === 'private' ? 'In deinem Text steht noch etwas Persönliches. Wir haben ihn nicht gesendet. Adresse und Nummer trägst du gleich selbst ein.' : REASON };
  });
  app.get('/api/staff/ai', async req => { requireStaff(req, 'stats.read'); return aiStats(); });
}
