/*
 * Austauschbare Schnittstelle zwischen Prototyp-Oberfläche und „Plattform“.
 * Heute: MockBackend – Daten nur lokal (localStorage), keine BringMove-API. Freie Sätze kann im Artifact
 * zusätzlich Claude einordnen (ai/llm.ts); Sprache und Vorlesen laufen über ai/voice.ts.
 * Später: ein ApiBackend könnte dieselben Funktionen über neue, getrennte Endpunkte (z. B. /api/aio/*) anbieten
 * und die KI über einen Backend-Proxy an ein Sprachmodell anbinden. Das ist bewusst NICHT aktiviert.
 */
import { detect, extract, norm, understood, type Intent, type Question, type Slots } from './ai/intents';
import { flowerProposal, offersFor, type FlowerProposal, type Offer } from './ai/proposals';
import { suggestionsFor, type Match } from './ai/matching';
import { think, type Thinking } from './ai/reasoning';
import type { OpenRequest } from './data/listings';
import type { Provider } from './data/providers';

export type Interpretation = { intent: Intent; slots: Slots; chips: string[]; missing: Question[] } | null;

export interface PrototypeBackend {
  /** Anliegen in natürlicher Sprache verstehen */
  interpret(text: string): Interpretation;
  /** Antwort auf eine Rückfrage einarbeiten (liest auch zusätzliche Angaben mit) */
  answer(intent: Intent, slots: Slots, key: string, value: string): Slots;
  missing(intent: Intent, slots: Slots): Question[];
  propose(intent: Intent, slots: Slots): Offer[];
  flowers(slots: Slots): FlowerProposal;
  /** Anbieter-KI: passende offene Anfragen */
  providerFeed(p: Provider, requests: OpenRequest[], load: number): Match[];
  /** Abwägen vor dem Vorschlag (Entfernung, Zeit, Kosten) – kann eine Rückfrage auslösen, z. B. „selbst abholen?“ */
  think(intent: Intent, slots: Slots): Thinking;
}

/** Offene Rückfragen: erst die festen Fragen der Absicht, dann ggf. eine aus dem Abwägen */
const missing = (intent: Intent, slots: Slots): Question[] => {
  const t = think(intent, slots);
  const skip = new Set(t.skip ?? []);
  const base = intent.questions.filter(q => slots[q.key] == null && !skip.has(q.key)).map(q => (t.reword?.[q.key] ? { ...q, ask: t.reword[q.key] } : q));
  const extra = t.ask && slots[t.ask.key] == null ? [t.ask] : [];
  return t.first ? [...extra, ...base] : [...base, ...extra];
};

/** Freie Antwort einer Auswahl zuordnen („ich hol sie selber“ → „Ich hole selbst ab“) */
const HINTS: Record<string, RegExp> = { 'Ich hole selbst ab': /selbst|selber|abhol|\bich hol|ich komm/, 'Liefern lassen': /liefer|fahrer|schick|bringen lassen/ };
export function matchOption(value: string, options: string[]): string | null {
  const v = norm(value).trim();
  const exact = options.find(o => norm(o) === v);
  if (exact) return exact;
  for (const o of options) if (HINTS[o]?.test(v)) return o;
  const words = (s: string) => new Set(norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 3));
  const vw = words(v);
  let best: string | null = null, score = 0;
  for (const o of options) { const n = [...words(o)].filter(w => vw.has(w)).length; if (n > score) { best = o; score = n; } }
  return best;
}
/** Nur eindeutige Hinweise (für spätere Änderungen wie „doch lieber selbst abholen“) */
export const hintOption = (value: string, options: string[]) => options.find(o => HINTS[o]?.test(norm(value))) ?? null;
/** Diese Auswahlfragen brauchen eine eindeutige Antwort, sonst wird erneut gefragt */
const STRICT = new Set(['handover']);

export const MockBackend: PrototypeBackend = {
  interpret(text) {
    const d = detect(text);
    if (!d) return null;
    const slots = extract(text, d.intent);
    return { intent: d.intent, slots, chips: understood(d.intent, slots), missing: missing(d.intent, slots) };
  },
  answer(intent, slots, key, value) {
    const extra = extract(value, intent);
    // Zusatzangaben aus der Antwort nur übernehmen, wenn noch nichts da ist
    const merged: Slots = { ...slots };
    for (const [k, v] of Object.entries(extra)) if (merged[k] == null && k !== key) merged[k] = v;
    const q = missing(intent, slots).find(x => x.key === key);
    if (q?.kind === 'choice' && q.options) {
      const hit = matchOption(value, q.options);
      if (hit) merged[key] = hit;
      else if (!STRICT.has(key)) merged[key] = value;
    } else merged[key] = value;
    return merged;
  },
  missing,
  propose: offersFor,
  flowers: flowerProposal,
  providerFeed: suggestionsFor,
  think,
};

export const backend: PrototypeBackend = MockBackend;
