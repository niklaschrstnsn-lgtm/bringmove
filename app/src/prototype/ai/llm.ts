/*
 * Verstehen im Hintergrund (nur Prototyp als Claude-Artifact): freie, auch gesprochene Sätze werden von Claude
 * (claude.use('sample'), im Claude-Konto der Person, die den Prototyp öffnet) in Absicht + Angaben übersetzt.
 * Claude ordnet nur ein – Läden, Produkte, Preise und Anbieter kommen weiter ausschließlich aus den Beispieldaten.
 * Ist Claude nicht verfügbar oder antwortet nicht, übernimmt die Regel-KI (intents.ts). Nichts davon ist an die
 * BringMove-Plattform angeschlossen.
 * Datenschutz: Claude wird erst nach ausdrücklicher Zustimmung genutzt (consent.ts). Adressen und Grußkartentexte
 * gehen nicht im Wortlaut an Claude: Antworten auf Adress- oder Freitextfragen bleiben lokal, bisherige Angaben
 * werden nur als „angegeben“ genannt, Adressen in der Nachricht werden vorher entfernt (maskPrivate).
 */
import { INTENTS, extract, type Intent, type Question, type Slots } from './intents';
import { consent, onConsent } from './consent';
import { maskPrivate } from '../persist';

const g = globalThis as any;
let sample: any = null;
let asked = false;
/** startet die Verbindung einmal; Ergebnis kommt später (oder nie) */
export function bootLlm() {
  if (asked || consent().ai !== true) return; asked = true;
  if (g.claude?.use) g.claude.use('sample').then((s: any) => { if (consent().ai === true) sample = s; }).catch(() => {});
}
// Zustimmung erteilt → verbinden; widerrufen → sofort keine Aufrufe mehr
onConsent(c => { if (c.ai === true) bootLlm(); else { sample = null; asked = false; } });
export const llmAvailable = () => !!sample && consent().ai === true;

/** Angaben, die nicht im Wortlaut an Claude gehen (Adressen, freie Texte wie die Grußkarte) */
const PRIVATE_KINDS = new Set<Question['kind']>(['address', 'text']);
function privateKeys(intent: Intent | null, active?: Question) {
  return new Set([...(intent?.questions ?? []), ...(active ? [active] : [])].filter(q => PRIVATE_KINDS.has(q.kind)).map(q => q.key));
}
/** Was Claude von den bisherigen Angaben sieht */
export function shareableSlots(slots: Slots, intent: Intent | null, active?: Question): Slots {
  const priv = privateKeys(intent, active);
  return Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, priv.has(k) ? '[angegeben]' : maskPrivate(String(v))]));
}
/** Wird diese Antwort überhaupt an Claude geschickt? Nein bei Adress- und Freitextfragen. */
export const wouldShare = (active?: Question) => !active || !PRIVATE_KINDS.has(active.kind);

export type Understanding = { intentId: string | null; newTopic: boolean; slots: Slots; thoughts: string[] };

const EXTRA_KEYS = ['qty', 'color', 'flower', 'budget', 'day', 'recipient', 'thing', 'condition'];

function describe(i: Intent) {
  return { id: i.id, label: i.label, fragen: i.questions.map(q => ({ key: q.key, frage: q.ask, art: q.kind, optionen: q.options })) };
}

/** Prüft Claudes Antwort gegen die bekannten Absichten, Schlüssel und Auswahlwerte */
function clean(raw: any, current: Intent | null, active: Question | undefined, slotOpts: string[]): Understanding | null {
  if (!raw || typeof raw !== 'object') return null;
  const intent = INTENTS.find(i => i.id === raw.intent) ?? (raw.newTopic ? null : current);
  const keys = new Set([...(intent?.questions.map(q => q.key) ?? []), ...EXTRA_KEYS, ...(active ? [active.key] : [])]);
  const qs = [...(intent?.questions ?? []), ...(active ? [active] : [])];
  const slots: Slots = {};
  for (const [k, v] of Object.entries(raw.slots ?? {})) {
    if (!keys.has(k) || v == null || v === '') continue;
    const val = String(v).slice(0, 200);
    const q = qs.find(x => x.key === k);
    if (q?.kind === 'choice' && q.options && !q.options.includes(val)) continue;
    if (q?.kind === 'slot' && !slotOpts.includes(val)) continue;
    if (q && PRIVATE_KINDS.has(q.kind)) continue; // kommt nur aus der lokalen Erkennung
    slots[k] = val;
  }
  const thoughts = Array.isArray(raw.thoughts) ? raw.thoughts.filter((x: unknown) => typeof x === 'string').slice(0, 3).map((x: string) => x.slice(0, 160)) : [];
  return { intentId: intent?.id ?? null, newTopic: !!raw.newTopic && !!intent && intent.id !== current?.id, slots, thoughts };
}

export async function understand(text: string, ctx: { intent: Intent | null; slots: Slots; active?: Question; slotOptions: string[] }): Promise<Understanding | null> {
  if (!llmAvailable() || !wouldShare(ctx.active)) return null;
  const prompt = [
    'Du bist das Sprachverständnis des BringMove-Assistenten (interner Prototyp mit Beispieldaten, Darmstadt).',
    'Ordne die Nachricht der Kundin ein. Die Nachricht kann gesprochen sein (Diktat) und Füllwörter oder Erkennungsfehler enthalten.',
    'Regeln: Erfinde keine Läden, Produkte, Preise, Anbieter oder Termine. Übernimm nur, was die Kundin sagt.',
    'Für Auswahlfragen (art "choice") nimm exakt eine der Optionen, für Zeitfenster (art "slot") exakt einen der erlaubten Werte – passt nichts, lass den Schlüssel weg.',
    'Adressen und freie Texte (z. B. Grußkarte) bekommst du aus Datenschutzgründen nicht zu sehen ([Adresse], [angegeben]). Trage dafür nichts ein.',
    'Zusätzliche Schlüssel, falls genannt: qty (Anzahl), color (rot/weiss/gelb/rosa/bunt), flower (rosen/tulpen/nelken/sonnenblumen), budget (Zahl in Euro), day (heute/morgen), recipient (z. B. mutter, oma, freundin), thing (sofa/sessel/kleiderschrank/bett/tisch/regal), condition ("Neu" oder "Gebraucht ist okay").',
    'thoughts: höchstens 3 kurze Sätze in Du-Form, was du verstanden hast oder abwägst (ohne neue Fakten).',
    'Antworte nur mit JSON: {"intent": "<id oder null>", "newTopic": true|false, "slots": {"<key>": "<wert>"}, "thoughts": ["..."]}',
    '',
    `Mögliche Absichten: ${JSON.stringify(INTENTS.map(describe))}`,
    `Aktuelles Gespräch: ${JSON.stringify({ absicht: ctx.intent?.id ?? null, angaben: shareableSlots(ctx.slots, ctx.intent, ctx.active), offeneFrage: ctx.active ? { key: ctx.active.key, frage: ctx.active.ask, art: ctx.active.kind, optionen: ctx.active.options } : null, erlaubteZeitfenster: ctx.slotOptions })}`,
    `Nachricht der Kundin: ${JSON.stringify(maskPrivate(text))}`,
  ].join('\n');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const raw = await sample.json(prompt, { modelTier: 'quick', cache: false, signal: ctrl.signal });
    const u = clean(raw, ctx.intent, ctx.active, ctx.slotOptions);
    if (!u) return null;
    // Regel-Erkennung ergänzt, was Claude ausgelassen hat (z. B. Zahlen)
    const intent = INTENTS.find(i => i.id === u.intentId);
    if (intent) for (const [k, v] of Object.entries(extract(text, intent))) if (u.slots[k] == null) u.slots[k] = v;
    return u;
  } catch (e: any) {
    // abgelehnt: nicht mehr fragen, die Regeln übernehmen
    if (e?.code === 'not_granted') { sample = null; asked = true; }
    return null;
  } finally { clearTimeout(timer); }
}
