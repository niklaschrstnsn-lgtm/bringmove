/*
 * KI-Nachrichten im Prototyp (Entscheidung des Eigentümers, 17.12.2026):
 * - Die KI schreibt nur Entwürfe. Gesendet wird erst, wenn du tippst – jedes Mal.
 * - Ausnahme, nur wenn du es im Profil erlaubst: feste Standard-Rückfragen ohne Zusagen, Preise oder Zahlungen.
 *   Jederzeit widerrufbar, jede Nachricht wird protokolliert.
 * - Buchen lässt sich nie vorab erlauben. Geld, Erstattungen, Sperren, Prüfungen und Streitfälle bleiben beim Menschen.
 * - Alles ist simuliert: Es geht keine Nachricht an echte Personen.
 * Ohne React, damit die Regeln auch in den Regeltests laufen.
 */
import { contactHint } from '../../lib/format';

export type MsgTo = 'shop' | 'driver' | 'provider' | 'seller';

/** Hinweis an jeder Nachricht, die mit der KI entstanden ist */
export const AI_NOTE = 'mit Hilfe der BringMove-KI verfasst';
/** Zusatz an Standard-Rückfragen, die ohne erneutes Tippen gesendet wurden */
export const AUTO_NOTE = 'automatisch gesendet – von dir erlaubt';

export type Template = { id: string; to: MsgTo; label: string; text: string; reply: string };

/** Feste Standard-Rückfragen: keine Zusagen, keine Preise, keine Zahlungen, keine Kontaktdaten */
export const TEMPLATES: Template[] = [
  { id: 'eta', to: 'driver', label: 'Fahrer fragen, wann er ungefähr ankommt',
    text: 'Hallo! Kannst du mir kurz Bescheid geben, wann du ungefähr da bist? Danke!',
    reply: 'Klar, ich gebe dir rund 15 Minuten vorher Bescheid.' },
  { id: 'still', to: 'seller', label: 'Verkäufer fragen, ob der Artikel noch wie beschrieben ist',
    text: 'Hallo! Ist der Artikel noch da und so wie beschrieben? Danke!',
    reply: 'Ja, alles wie beschrieben – der Artikel ist für dich reserviert.' },
  { id: 'prepare', to: 'provider', label: 'Monteur fragen, ob du etwas vorbereiten sollst',
    text: 'Hallo! Soll ich für den Termin noch etwas vorbereiten? Danke!',
    reply: 'Bitte nur etwas Platz freiräumen und die Anleitung bereitlegen, falls vorhanden.' },
];
export const templateById = (id?: string) => TEMPLATES.find(t => t.id === id);

/** Diese Dinge lassen sich nie vorab erlauben – immer mit deinem Tippen bzw. beim Menschen */
export const NEVER_AUTO = ['Buchen und Bestellen', 'Preise vorschlagen oder zusagen', 'Bezahlen, Erstattungen und Auszahlungen', 'Sperren, Prüfungen und Streitfälle'];

/** Was eine erlaubte Vorlage nie enthalten darf (Prüfung für die Liste oben und für Tests) */
const COMMITMENT = /\b(\d+([.,]\d+)?\s?(€|euro)|zahl|überweis|buche|bestell|zusag|versprech|garantier)/i;
export const templateIsSafe = (t: Template) => !COMMITMENT.test(t.text) && !contactHint(t.text).length;

/** Entwurf der KI für eine freie Nachricht – nur ein Vorschlag, du kannst alles ändern */
export function draftFor(to: MsgTo, ctx: { title: string; slot: string }) {
  const item = ctx.title.replace(/:.*$/, '');
  switch (to) {
    case 'seller': return `Hallo! Ist „${item}“ noch da? Passt dir die Abholung ${ctx.slot}?`;
    case 'driver': return `Hallo! Danke, dass du die Lieferung übernimmst. Passt ${ctx.slot} weiterhin für dich?`;
    case 'provider': return `Hallo! Passt der Termin ${ctx.slot} weiterhin? Gibt es etwas, das ich vorher wissen sollte?`;
    case 'shop': return `Hallo! Kurze Frage zu meiner Bestellung „${item}“: Klappt das wie geplant ${ctx.slot}?`;
  }
}

/** simulierte Antwort auf eine freie Nachricht (eine echte Person bekommt nichts) */
export function replyFor(to: MsgTo, text: string, templateId?: string) {
  const t = templateById(templateId);
  if (t && t.text === text) return t.reply;
  if (contactHint(text).length) return 'Lass uns lieber hier in BringMove schreiben – so ist es für uns beide sicherer.';
  return { seller: 'Ja, passt! Bis dann.', driver: 'Passt, danke für die Nachricht!', provider: 'Passt, ich bin pünktlich da.', shop: 'Ja, alles läuft wie geplant – danke!' }[to];
}

/** Hinweis bei Kontaktdaten im Entwurf (blockiert nichts, wie im echten Chat) */
export const contactFindings = (text: string) => contactHint(text);

/** Protokoll „Was die KI für dich getan hat“ – nur Art und Empfänger, kein Nachrichtentext */
export type AiLogKind = 'booking' | 'sent' | 'auto' | 'discarded' | 'allow' | 'revoke';
export type AiLogEntry = { at: number; kind: AiLogKind; text: string };
export const LOG_LABEL: Record<AiLogKind, string> = {
  booking: 'Buchung vorbereitet – von dir bestätigt',
  sent: 'Nachricht vorbereitet – von dir gesendet',
  auto: 'Standard-Rückfrage automatisch gesendet',
  discarded: 'Vorschlag verworfen',
  allow: 'Standard-Rückfrage erlaubt',
  revoke: 'Erlaubnis widerrufen',
};
