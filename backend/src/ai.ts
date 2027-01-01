/* KI-Hilfe: Schalter, Zustimmung, Kostengrenzen, Protokoll (docs/VERSCHMELZEN.md Teile a und b; Tabellen vom Eigentümer am 31.12.2026 freigegeben).
 *  - ASSISTANT_ENABLED: leer = aus für alle, „test“ = nur Konten aus AI_PREVIEW_EMAILS (leer = PHONE_EXEMPT_EMAILS), „on“ = alle Kunden. Ohne MISTRAL_API_KEY immer aus (503).
 *  - Ohne gültige Zustimmung (CONSENT.version) kein Aufruf. Widerruf wirkt sofort und geht immer, auch wenn die KI-Hilfe aus ist.
 *  - Vor jedem Aufruf wird der höchstmögliche Preis im Protokoll vorgemerkt, danach durch den echten ersetzt. So halten die Grenzen auch bei gleichzeitigen Anfragen.
 *  - Im Protokoll steht nie der Text. Löschung nach KEEP_DAYS und mit dem Konto.
 *  - Nichts in Buchung, Zahlung oder Storno darf dieses Modul benutzen. */
import type { FastifyInstance } from 'fastify';
import { readFileSync } from 'node:fs';
import { dayFrom, timeFrom } from './kizeit.ts';
import { AI_MODEL, ASKING, MAX_ANSWER_TOKENS, MAX_CHAT_TOKENS, PHOTO_ANSWER_TOKENS, PHOTO_TOKENS, chat, costMicros, describe, recognize, suggest, type ChatFields, type ChatLine } from './assistant.ts';
import { filePath, isPrivateFile } from './files.ts';
import { MARKET_CATEGORIES } from './market.ts';
import { stripMetadata } from './images.ts';
import { requireAuth } from './auth.ts';
import { config } from './config.ts';
import { all, id, now, one, run } from './db.ts';
import { DISTRICTS, SLOTS, addDays, berlinDate, fail } from './domain.ts';
import { estimateFor } from './orders.ts';
import { searchTowns, town } from './plz.ts';
import { serviceCents } from './pricing.ts';
import { isServiced, serviceAreas } from './serviceareas.ts';
import { isShopAccount } from './shopaccount.ts';
import { throttle } from './ratelimit.ts';
import { requireStaff } from './staff.ts';

const DAY = 86400_000;
export const KEEP_DAYS = 90, PER_DAY = 30, AHEAD_DAYS = 14;
/** Gespräch: ein Aufruf je Antwort des Kunden, deshalb eigene Grenzen (alle Zwecke zusammen) */
export const CHAT_PER_DAY = 150, CHAT_PER_MINUTE = 20, MAX_CHAT_LINES = 60;
/** Text geändert → neue Fassung, dann fragt die App erneut */
export const CONSENT = { version: '2026-12-31-gespraech', text: [
  'Die KI versteht, was du schreibst oder sagst, fragt nach und füllt die Anfrage mit dir aus. Kurze Fragen zu BringMove beantwortet sie auch. Deine Nachrichten gehen dafür an Mistral AI in Frankreich. Adressen, Telefonnummern und E-Mail-Adressen nehmen wir vorher heraus, soweit unser Filter sie erkennt.',
  'Bitte nenne nichts Vertrauliches, zum Beispiel zu deiner Gesundheit.',
  'Die KI kann sich irren. Prüfe die Angaben, bevor du sie abschickst. Preise sind nur Richtwerte der App, den Preis nennt der Kurier. Die KI bucht und bezahlt nie für dich.'] };
/** Frühere Fassungen, zum Nachlesen (Text geändert → neue Fassung oben) */
export const CONSENT_ARCHIVE = [{ version: '2026-12-31', text: [
  'Die KI versteht, was du schreibst oder sagst, und füllt die Anfrage für dich aus. Dein Text geht dafür an Mistral AI in Frankreich. Adressen, Telefonnummern und E-Mail-Adressen nehmen wir vorher heraus, soweit unser Filter sie erkennt.',
  'Bitte nenne nichts Vertrauliches, zum Beispiel zu deiner Gesundheit.',
  'Die KI kann sich irren. Prüfe die Angaben, bevor du sie abschickst. Die KI bucht und bezahlt nie für dich.'] }];
/** Obergrenze für einen Aufruf: Anweisung, Antwortformat und Text bleiben sicher unter 2.500 Token */
const RESERVE = costMicros(2500, MAX_ANSWER_TOKENS), CHAT_RESERVE = costMicros(6000, MAX_CHAT_TOKENS);
const REASON = 'Die KI-Hilfe ist gerade nicht verfügbar. Füll die Anfrage bitte selbst aus.';

export function aiAvailable(uid: string): boolean {
  if (config.assistant === 'off' || !config.mistralKey || isShopAccount(uid)) return false;
  if (config.assistant === 'on') return true;
  const u = one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid);
  return !!u?.email_verified && config.aiPreviewEmails.includes(String(u.email).toLowerCase());
}
const consentRow = (uid: string) => one("SELECT * FROM ai_consents WHERE user_id = ? AND revoked_at IS NULL AND version NOT LIKE 'foto-%' ORDER BY granted_at DESC LIMIT 1", uid);
/* Fotos brauchen eine eigene Zustimmung. Wortlaut vom Eigentümer freigegeben am 31.12.2026; Änderungen ihm vorher zeigen. */
export const PHOTO_CONSENT = { version: 'foto-2026-12-31-chat', text: [
  'Die KI schaut sich dein Foto an. Beim Inserieren schlägt sie Titel, Beschreibung und Kategorie vor, im Chat den Gegenstand und die ungefähre Größe. Dafür geht das Foto an Mistral AI in Frankreich.',
  'Fotografiere nur den Gegenstand. Auf dem Bild sollten keine Personen, Kennzeichen, Adressen, Briefe oder Ausweise zu sehen sein. So etwas kann die KI nicht vorher unkenntlich machen.',
  'Die KI kann sich irren. Prüfe alle Angaben, vor allem Größe, Marke, Zustand und Maße. Abgeschickt oder veröffentlicht wird erst, wenn du es bestätigst.',
  'Ohne Zustimmung kannst du alles wie gewohnt selbst eingeben. Du kannst die Zustimmung jederzeit zurücknehmen.'] };
export const PHOTO_CONSENT_ARCHIVE = [{ version: 'foto-2026-12-31', text: [
  'Die KI schaut sich dein Foto an und schlägt Titel, Beschreibung und Kategorie vor. Dafür geht das Foto an Mistral AI in Frankreich.',
  'Fotografiere nur den Gegenstand. Auf dem Bild sollten keine Personen, Kennzeichen, Adressen, Briefe oder Ausweise zu sehen sein. So etwas kann die KI nicht vorher unkenntlich machen.',
  'Die KI kann sich irren. Prüfe alle Angaben, vor allem Marke, Zustand und Maße. Den Preis legst du selbst fest. Veröffentlicht wird erst, wenn du es bestätigst.',
  'Ohne Zustimmung kannst du deine Anzeige wie gewohnt selbst schreiben. Du kannst die Zustimmung jederzeit zurücknehmen.'] }];
export const PHOTO_PER_DAY = 10;
const PHOTO_REASON = 'Die KI kann das Foto gerade nicht ansehen. Schreib deine Anzeige bitte selbst.';
/** Bis die Datenschutzerklärung die Fotos nennt, nur für Testkonten (AI_PHOTO=on öffnet es für alle mit KI-Hilfe) */
export function photoAvailable(uid: string): boolean {
  if (!aiAvailable(uid)) return false;
  if (config.aiPhoto) return true;
  const u = one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid);
  return !!u?.email_verified && config.aiPreviewEmails.includes(String(u.email).toLowerCase());
}
const photoConsent = (uid: string) => !!one('SELECT 1 FROM ai_consents WHERE user_id = ? AND revoked_at IS NULL AND version = ?', uid, PHOTO_CONSENT.version);
export const aiConsent = (uid: string) => consentRow(uid)?.version === CONSENT.version;
/** Für /api/me. null = weder verfügbar noch eingeschaltet, dann zeigt die App nichts */
export const aiOut = (uid: string) => { const available = aiAvailable(uid), on = !!consentRow(uid), photoOn = photoConsent(uid); return available || on || photoOn ? { available, on: on && aiConsent(uid), given: on, photo: photoAvailable(uid), photoOn } : null; };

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


/* ---------- Gespräch (docs/KI_GESPRAECH.md) ---------- */
/** Ort oder Stadtteil aus dem Gespräch → PLZ und ob wir dort fahren. null = kennen wir nicht */
export function townInfo(name: string): { name: string; zip: string; serviced: boolean } | null {
  const n = name.trim().toLowerCase();
  if (n.length < 2) return null;
  const d = Object.entries(DISTRICTS).find(([, x]) => x.name.toLowerCase() === n || x.name.toLowerCase().endsWith('-' + n));
  if (d) return { name: d[1].name, zip: d[0], serviced: isServiced(d[0]) };
  const hit = searchTowns(name, 3).find(t => t.name.toLowerCase() === n || t.name.toLowerCase().startsWith(n + ' ')) ?? null, t = hit && town(hit.name, hit.state);
  return t ? { name: t.name, zip: t.zips.find(isServiced) ?? t.zips[0], serviced: t.zips.some(isServiced) } : null;
}
const areaNames = () => { const n = serviceAreas().filter(a => a.active).map(a => a.name); return n.length ? n.slice(0, 4).join(', ') : ''; };
export const notStarted = (where: string) => { const areas = areaNames();
  return `In ${where} sind wir leider noch nicht gestartet${areas ? `, zurzeit fahren wir in ${areas}` : ''}. Abholung und Lieferung müssen dort liegen. Kann ich dir dort bei etwas helfen?`; };
const euro = (c: number) => `${Math.round(c / 100)}`;
/** Was noch fehlt, in der Reihenfolge, in der die KI fragt. Fertig = leer */
export function missingOf(f: ChatFields, have: { pickupAddress?: boolean; dropAddress?: boolean }): string[] {
  const big = f.size === 'M' || f.size === 'L';
  return [!f.title && 'item', !f.size && 'size', !have.pickupAddress && !f.pickupTown && 'pickupTown', !have.dropAddress && !f.dropTown && 'dropTown', !f.day && 'day', !f.slot && 'slot',
    big && f.pickupFloor === undefined && 'pickupFloor', big && f.dropFloor === undefined && 'dropFloor', !have.pickupAddress && 'pickupAddress', !have.dropAddress && 'dropAddress'].filter(Boolean) as string[];
}
const FIELD_KEYS = ['title', 'size', 'assembly', 'helpers', 'day', 'slot', 'pickupTown', 'dropTown', 'pickupFloor', 'pickupLift', 'dropFloor', 'dropLift', 'measure', 'weight'] as const;
/** Angaben der App: nur bekannte Felder und einfache Werte; geprüft werden sie beim Abschicken in der Übersicht wie immer */
function fieldsFrom(raw: unknown): ChatFields {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}, out: Record<string, unknown> = {};
  for (const k of FIELD_KEYS) { const v = r[k]; if ((typeof v === 'string' && v.length <= 80) || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v; }
  return out as ChatFields;
}
/** Die nächste Frage, wenn die KI keine brauchbare stellt: immer nach dem, was wirklich noch fehlt */
function ask(missing: string[], have: { pickupStreet?: boolean; dropStreet?: boolean }): string {
  const k = missing[0], street = k === 'pickupAddress' ? have.pickupStreet : have.dropStreet, at = k === 'pickupAddress' ? 'Abholadresse' : 'Lieferadresse';
  if (k === 'pickupAddress' || k === 'dropAddress') return street ? `Mir fehlt noch die Postleitzahl der ${at}. Wie lautet sie?` : `Wie lautet die ${at} mit Straße, Hausnummer und Postleitzahl?`;
  return ({ item: 'Was soll transportiert werden?', size: 'Wie groß ist es ungefähr?', pickupTown: 'Wo soll abgeholt werden?', dropTown: 'Wohin soll es gehen?', day: 'An welchem Tag soll abgeholt werden?',
    slot: 'Um wie viel Uhr soll abgeholt werden?', pickupFloor: 'In welchem Stockwerk wird abgeholt, und gibt es einen Aufzug?', dropFloor: 'In welches Stockwerk soll es, und gibt es einen Aufzug?' } as Record<string, string>)[k];
}
/** Woran man erkennt, dass eine Frage zur offenen Angabe passt */
const TOPIC: Record<string, RegExp> = { item: /\bwas\b|gegenstand|transportier/i, size: /gro(?:\u00df|ss)|ma(?:\u00df|ss)e/i, pickupTown: /\bwo\b|woher|abhol|abgeholt|welche[mn] (?:ort|stadtteil)|steht (?:es|er|sie|das)/i, dropTown: /wohin|liefer|\bhin\b|\bziel|welche[mn] (?:ort|stadtteil)/i,
  pickupAddress: /adresse|stra(?:\u00df|ss)e|hausnummer|postleitzahl|\bwo\b|abgeholt/i, dropAddress: /adresse|stra(?:\u00df|ss)e|hausnummer|postleitzahl|wohin|geliefert/i, day: /\btag\b|wann|datum|welche[mn] tag/i, slot: /uhr|zeit|wann/i,
  pickupFloor: /stock|etage|aufzug|treppe/i, dropFloor: /stock|etage|aufzug|treppe/i };
const FURNITURE = /sofa|couch|schrank|bett|tisch|regal|kommode|sessel|k(?:\u00fc|ue)che|m(?:\u00f6|oe)bel|waschmaschine|k(?:\u00fc|ue)hlschrank|sp(?:\u00fc|ue)lmaschine|trockner|herd/i;
const NO = /^\s*(?:nein|ne|n\u00f6|nicht n\u00f6tig|brauche ich nicht|kein\w*)\b/i;
/** „Brauchst du noch etwas?“, obwohl noch etwas fehlt, oder Helfer und Aufbau bei etwas Kleinem: Das ersetzt die nächste echte Frage */
const EMPTY_ASK = /brauchst du (?:sonst )?noch (?:etwas|irgendetwas|irgendwas|was)\b|noch etwas besonderes/i, HELP_ASK = /(?:helfer|auf- oder abbau|aufbau\w*|abbau\w*)[^.!]*\?/i;
const FOUND = /\b(?:kurier|fahrer)\w*\b[^?]*\b(?:gefunden|in sicht|unterwegs)\b|\b(?:hast|gibt es|ist)\b[^?]*\bschon (?:einen |ein |jemand)/i;
const NOT_YET = 'Noch nicht: Die Anfrage ist noch nicht abgeschickt. Erst nach deinem Tipp sehen passende Kuriere sie und schicken dir Angebote.';
const DONE = 'Super, ich habe alles. Soll ich Kuriere dafür fragen? Tippe unten, schau noch einmal drüber, abgeschickt wird erst mit deinem Tipp.';

const PHOTO_CHAT_REASON = 'Die KI kann das Foto gerade nicht ansehen. Sag mir bitte, was transportiert werden soll.';
/** Grenzen vor jedem Foto; gibt den vorzumerkenden Höchstbetrag zurück */
function photoBudget(uid: string) {
  if (one("SELECT COUNT(*) n FROM ai_calls WHERE user_id = ? AND at > ? AND purpose = 'foto'", uid, now() - DAY)!.n >= PHOTO_PER_DAY) fail(429, 'ai_limit', 'Für heute ist die KI-Hilfe für Fotos aufgebraucht.');
  const reserve = costMicros(PHOTO_TOKENS, PHOTO_ANSWER_TOKENS);
  if (spent() + reserve > config.aiMonthlyEuro * 1e6) fail(503, 'ai_budget', PHOTO_REASON);
  throttle('aifoto:' + uid, 4, 60_000, 'Einen Moment bitte, dann geht es weiter.');
  return reserve;
}
/** Protokoll ohne Inhalt; während des Aufrufs widerrufen → Antwort verwerfen */
async function photoCall<R extends { ok: boolean; reason?: string; input: number; output: number; costMicros: number }>(uid: string, reserve: number, call: () => Promise<R>): Promise<R> {
  const cid = id('aic');
  run('INSERT INTO ai_calls (id, user_id, at, purpose, model, input_tokens, output_tokens, cost_micros, result) VALUES (?,?,?,?,?,0,0,?,?)', cid, uid, now(), 'foto', AI_MODEL, reserve, 'running');
  const r = await call();
  run('UPDATE ai_calls SET input_tokens = ?, output_tokens = ?, cost_micros = ?, result = ? WHERE id = ?', r.input, r.output, r.ok || r.reason !== 'timeout' ? r.costMicros : reserve, r.ok ? 'ok' : r.reason!, cid);
  if (!photoConsent(uid)) fail(403, 'ai_consent', 'Die Zustimmung wurde zurückgenommen.');
  return r;
}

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
      // Ausschalten nimmt auch die Zustimmung für Fotos zurück; Einschalten lässt sie, wie sie ist
      run(`UPDATE ai_consents SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL${on ? " AND version NOT LIKE 'foto-%'" : ''}`, now(), a.userId);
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
    if (one("SELECT COUNT(*) n FROM ai_calls WHERE user_id = ? AND at > ? AND purpose = 'anfrage'", a.userId, now() - DAY)!.n >= PER_DAY) fail(429, 'ai_limit', 'Für heute ist die KI-Hilfe aufgebraucht. Füll die Anfrage bitte selbst aus.');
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

  /** Ein Schritt im Gespräch. Adressen, Namen und Nummern liest die App selbst aus und schickt nur „vorhanden“ und die PLZ (have).
   *  reply null = ohne KI weiter, die App zeigt message und bietet das Formular an. Preise und Gebiete kommen nie von der KI. */
  app.post('/api/ai/chat', async req => {
    const a = requireAuth(req, 'customer'), b = (req.body ?? {}) as { lines?: unknown; fields?: unknown; have?: { pickupAddress?: unknown; dropAddress?: unknown; pickupZip?: unknown; dropZip?: unknown }; priceWanted?: unknown };
    if (!aiAvailable(a.userId)) fail(503, 'ai_off', REASON);
    if (!aiConsent(a.userId)) fail(403, 'ai_consent', 'Bitte schalte die KI-Hilfe zuerst ein.');
    const lines = Array.isArray(b.lines) ? b.lines.slice(-MAX_CHAT_LINES) as { me?: unknown; text?: unknown }[] : [];
    if (!lines.length || lines.some(l => typeof l?.text !== 'string' || (l.text as string).length > 2000) || lines.at(-1)!.me !== true || !String(lines.at(-1)!.text).trim()) fail(400, 'validation', 'Bitte schreib kurz, was du brauchst.');
    if (one('SELECT COUNT(*) n FROM ai_calls WHERE user_id = ? AND at > ?', a.userId, now() - DAY)!.n >= CHAT_PER_DAY) fail(429, 'ai_limit', 'Für heute ist die KI-Hilfe aufgebraucht. Füll die Anfrage bitte selbst aus.');
    if (spent() + CHAT_RESERVE > config.aiMonthlyEuro * 1e6) fail(503, 'ai_budget', REASON);
    throttle('aichat:' + a.userId, CHAT_PER_MINUTE, 60_000, 'Einen Moment bitte, dann geht es weiter.');
    const zipOf = (v: unknown) => typeof v === 'string' && /^\d{5}$/.test(v) ? v : undefined;
    const have = { pickupAddress: b.have?.pickupAddress === true, dropAddress: b.have?.dropAddress === true, pickupZip: zipOf(b.have?.pickupZip), dropZip: zipOf(b.have?.dropZip), pickupStreet: (b.have as { pickupStreet?: unknown } | undefined)?.pickupStreet === true, dropStreet: (b.have as { dropStreet?: unknown } | undefined)?.dropStreet === true };
    const before = fieldsFrom(b.fields), today = berlinDate(), days = Array.from({ length: AHEAD_DAYS + 1 }, (_, i) => addDays(today, i));
    // Postleitzahl außerhalb: gar nicht erst fragen, sondern gleich sagen
    for (const k of ['pickupZip', 'dropZip'] as const) { const z = have[k]; if (z && !isServiced(z)) return { reply: notStarted(`der Postleitzahl ${z}`), fields: before, asking: null, missing: missingOf(before, have), done: false, clear: [k === 'pickupZip' ? 'pickupAddress' : 'dropAddress'] }; }
    const facts = (['pickupTown', 'dropTown'] as const).flatMap(k => { const t = before[k] && townInfo(before[k]!); return t ? [`${t.name}: ${t.serviced ? 'Wir fahren dort.' : 'Dort sind wir noch nicht gestartet.'}`] : []; });
    const state = { ...before, pickupAddress: have.pickupAddress ? 'vorhanden' : 'fehlt', dropAddress: have.dropAddress ? 'vorhanden' : 'fehlt', fehlt: missingOf(before, have) };
    const u = one('SELECT first_name, last_name FROM users WHERE id = ?', a.userId)!, cid = id('aic');
    run('INSERT INTO ai_calls (id, user_id, at, purpose, model, input_tokens, output_tokens, cost_micros, result) VALUES (?,?,?,?,?,0,0,?,?)', cid, a.userId, now(), 'gespraech', AI_MODEL, CHAT_RESERVE, 'running');
    const r = await chat({ lines: lines.map(l => ({ me: l.me === true, text: String(l.text) })) as ChatLine[], state, facts, names: [u.first_name, u.last_name], today, days, slots: SLOTS, key: config.mistralKey, fetcher: provider.fetcher });
    const cost = r.ok || r.reason !== 'timeout' ? r.costMicros : CHAT_RESERVE;
    run('UPDATE ai_calls SET input_tokens = ?, output_tokens = ?, cost_micros = ?, result = ? WHERE id = ?', r.input, r.output, cost, r.ok ? 'ok' : r.reason, cid);
    if (!aiConsent(a.userId)) fail(403, 'ai_consent', 'Die KI-Hilfe ist ausgeschaltet.');
    if (!r.ok) return { reply: null, message: r.reason === 'private' ? 'In deiner Nachricht steht etwas Persönliches, das ich nicht weitergeben darf. Schreib es bitte ohne Namen und Nummern.' : REASON };
    const fields: ChatFields = { ...before, ...r.answer.fields };
    let reply = r.answer.reply;
    // Ein Nein auf die Helfer- oder Aufbaufrage ist eine Antwort und wird gemerkt
    const asked = String(lines.at(-2)?.text ?? ''), answer = String(lines.at(-1)!.text);
    if (NO.test(answer) && /helfer/i.test(asked) && fields.helpers === undefined) fields.helpers = 0;
    if (NO.test(answer) && /aufbau|abbau/i.test(asked) && fields.assembly === undefined) fields.assembly = 'none';
    // Tag und Uhrzeit nur aus den Worten des Kunden (kizeit.ts): nichts raten, eine genannte Uhrzeit nie verschieben
    const said = String(lines.at(-1)!.text), prior = String(lines.at(-2)?.text ?? '');
    const day = dayFrom(said, today, days), time = timeFrom(said, /uhr|zeit|wann/i.test(prior));
    if (day.day) fields.day = day.day; else if (!day.named || day.ask) { if (before.day) fields.day = before.day; else delete fields.day; }
    if (time.slot) fields.slot = time.slot; else if (!time.named || time.ask) { if (before.slot) fields.slot = before.slot; else delete fields.slot; }
    const unclear = day.ask ?? time.ask;
    // Orte prüft der Server: Wo wir noch nicht fahren, sagt er es sofort und vergisst den Ort
    for (const k of ['pickupTown', 'dropTown'] as const) {
      if (!fields[k] || fields[k] === before[k]) continue;
      const t = townInfo(fields[k]!);
      if (t && !t.serviced) { reply = notStarted(t.name); delete fields[k]; return { reply, fields, asking: k, missing: missingOf(fields, have), done: false }; }
    }
    const missing = missingOf(fields, have), done = !missing.length;
    // Preis erst, wenn Größe und bei Großem beide Stockwerke bekannt sind; bis dahin merkt es sich die App (priceWanted)
    const wants = r.answer.wantsPrice || b.priceWanted === true, big = fields.size === 'M' || fields.size === 'L';
    const priceReady = !!fields.size && !(big && (fields.pickupFloor === undefined || fields.dropFloor === undefined));
    if (wants && priceReady) {
      const zip = (k: 'pickup' | 'drop') => have[`${k}Zip`] ?? (fields[`${k}Town`] ? townInfo(fields[`${k}Town`]!)?.zip : undefined);
      const est = estimateFor({ size: fields.size, helpers: fields.helpers ?? (fields.size === 'L' || fields.weight === 'heavy' ? 1 : 0), pickupFloor: fields.pickupFloor, dropFloor: fields.dropFloor, pickupElevator: fields.pickupLift, dropElevator: fields.dropLift,
        pickupZip: zip('pickup'), dropZip: zip('drop'), weight: fields.weight, assembly: fields.assembly, category: fields.assembly ? 'Möbel' : undefined }, serviceCents());
      reply = `Grob kannst du mit ${euro(est.min)} bis ${euro(est.max)} € rechnen, das ist nur ein Richtwert. Den endgültigen Preis nennt dir der Kurier. ${done ? '' : reply}`.trim();
    }
    const small = fields.size === 'XS' || fields.size === 'S';
    // Fehlt zu einer genannten Straße nur die Postleitzahl, fragt die App selbst danach (die KI sieht die Adresse nicht und drehte sich im Kreis)
    const onlyZip = !done && (missing[0] === 'pickupAddress' && have.pickupStreet || missing[0] === 'dropAddress' && have.dropStreet);
    let asking: string | null = done ? null : r.answer.asking ?? (ASKING as readonly string[]).find(x => x === missing[0]) ?? null;
    const next = (text: string) => { reply = text; asking = missing[0]; };
    if (!done && !(wants && priceReady)) {
      if (unclear) reply = unclear;
      else if (FOUND.test(said)) next(`${NOT_YET} ${ask(missing, have)}`);
      else if (onlyZip) next(ask(missing, have));
      else {
        // Die App führt: Eine Frage muss zu etwas passen, das wirklich noch fehlt. Sonst bleiben die Sätze davor, und die nächste offene Angabe wird gefragt
        const parts = reply.match(/[^.!?]+[.!?]*/g) ?? [], questions = parts.filter(x => x.includes('?')).join(' ');
        const helpOk = !small && FURNITURE.test(fields.title ?? '') && fields.helpers === undefined && fields.assembly === undefined;
        const fits = !!questions && !EMPTY_ASK.test(questions) && (missing.some(m => TOPIC[m]?.test(questions)) && !(HELP_ASK.test(questions) && !helpOk) || helpOk && HELP_ASK.test(questions));
        if (!fits) next([...parts.filter(x => !x.includes('?') && !EMPTY_ASK.test(x) && !HELP_ASK.test(x)).map(x => x.trim()), ask(missing, have)].join(' '));
      }
    }
    if (done) reply = FOUND.test(said) ? `${NOT_YET} ${DONE}` : wants && priceReady ? `${reply} ${DONE}` : DONE;
    return { reply, fields, priceWanted: wants && !priceReady, asking, missing, done };
  });
  app.get('/api/ai/photo-consent', async req => { requireAuth(req); return PHOTO_CONSENT; });
  app.put('/api/ai/photo-consent', async req => {
    const a = requireAuth(req), b = (req.body ?? {}) as { on?: unknown; version?: unknown };
    if (typeof b.on !== 'boolean') fail(400, 'validation', 'Bitte wähle „ein“ oder „aus“.');
    if (b.on && !photoAvailable(a.userId)) fail(503, 'ai_off', PHOTO_REASON);
    if (b.on && b.version !== PHOTO_CONSENT.version) fail(409, 'consent_changed', 'Der Text hat sich geändert. Bitte lies ihn noch einmal.');
    if (!b.on) run("UPDATE ai_consents SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND version LIKE 'foto-%'", now(), a.userId);
    else if (!photoConsent(a.userId)) run('INSERT INTO ai_consents (id, user_id, version, granted_at) VALUES (?,?,?,?)', id('aico'), a.userId, PHOTO_CONSENT.version, now());
    return aiOut(a.userId);
  });
  /** Ein eigenes, öffentliches Foto → Vorschlag für die Anzeige. idea null = selbst schreiben */
  app.post('/api/ai/photo', async req => {
    const a = requireAuth(req), imageId = (req.body as { imageId?: unknown } | null)?.imageId;
    if (!photoAvailable(a.userId)) fail(503, 'ai_off', PHOTO_REASON);
    if (!photoConsent(a.userId)) fail(403, 'ai_consent', 'Bitte erlaube der KI zuerst, dein Foto anzusehen.');
    const up = typeof imageId === 'string' ? one('SELECT file, mime FROM uploads WHERE id = ? AND user_id = ?', imageId, a.userId) : undefined;
    // Prüfunterlagen (private Ablage) gehen nie an die KI
    if (!up || isPrivateFile(up.file as string) || !/^image\/(jpeg|png|webp)$/.test(up.mime as string)) fail(400, 'validation', 'Dieses Foto kann die KI nicht ansehen.');
    const reserve = photoBudget(a.userId);
    let image = '';
    try { const raw = readFileSync(filePath(up!.file as string)) as Buffer | string; image = typeof raw === 'string' ? raw : `data:${up!.mime};base64,${raw.toString('base64')}`; } catch { /* Datei fehlt */ }
    if (!image || image.length > 6_000_000) fail(400, 'validation', 'Dieses Foto ist zu groß oder nicht mehr da. Lade es bitte noch einmal hoch.');
    const r = await photoCall(a.userId, reserve, () => describe({ image, categories: MARKET_CATEGORIES.map(c => ({ id: c.id, name: c.name })), key: config.mistralKey, fetcher: provider.fetcher }));
    return r.ok && r.idea.title ? { idea: r.idea, message: null } : { idea: null, message: r.ok ? 'Auf dem Foto erkenne ich keinen Gegenstand. Schreib deine Anzeige bitte selbst.' : PHOTO_REASON };
  });
  /** Foto aus dem KI-Chat → Gegenstand und Größe. Das Foto kommt direkt in der Anfrage und wird nirgends gespeichert */
  app.post('/api/ai/photo-chat', { bodyLimit: 6_500_000 }, async req => {
    const a = requireAuth(req, 'customer'), sent = (req.body as { image?: unknown } | null)?.image;
    if (!photoAvailable(a.userId)) fail(503, 'ai_off', PHOTO_CHAT_REASON);
    if (!photoConsent(a.userId)) fail(403, 'ai_consent', 'Bitte erlaube der KI zuerst, dein Foto anzusehen.');
    const m = typeof sent === 'string' && sent.length <= 6_000_000 ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(sent) : null;
    if (!m) fail(400, 'validation', 'Dieses Foto kann die KI nicht ansehen.');
    const reserve = photoBudget(a.userId);
    // Standort und Aufnahmedaten auch hier entfernen
    const image = `data:${m![1]};base64,${Buffer.from(stripMetadata(Buffer.from(m![2], 'base64'))).toString('base64')}`;
    const r = await photoCall(a.userId, reserve, () => recognize({ image, key: config.mistralKey, fetcher: provider.fetcher }));
    return r.ok && r.idea.title ? { idea: r.idea, message: null } : { idea: null, message: r.ok ? 'Auf dem Foto erkenne ich keinen Gegenstand. Sag mir bitte, was es ist.' : PHOTO_CHAT_REASON };
  });
  app.get('/api/staff/ai', async req => { requireStaff(req, 'stats.read'); return aiStats(); });
}
