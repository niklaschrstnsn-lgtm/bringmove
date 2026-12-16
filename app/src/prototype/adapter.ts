/*
 * Austauschbare Schnittstelle zwischen Prototyp-Oberfläche und „Plattform“.
 * Heute: MockBackend – alles lokal, deterministisch, ohne Netzwerk.
 * Später: ein ApiBackend könnte dieselben Funktionen über neue, getrennte Endpunkte (z. B. /api/aio/*) anbieten
 * und die KI über einen Backend-Proxy an ein Sprachmodell anbinden. Das ist bewusst NICHT aktiviert.
 */
import { detect, extract, understood, type Intent, type Question, type Slots } from './ai/intents';
import { flowerProposal, offersFor, type FlowerProposal, type Offer } from './ai/proposals';
import { suggestionsFor, type Match } from './ai/matching';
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
}

const missing = (intent: Intent, slots: Slots) => intent.questions.filter(q => slots[q.key] == null);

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
    merged[key] = value;
    return merged;
  },
  missing,
  propose: offersFor,
  flowers: flowerProposal,
  providerFeed: suggestionsFor,
};

export const backend: PrototypeBackend = MockBackend;
