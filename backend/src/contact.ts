/* Kontaktdaten in Chat-Nachrichten erkennen (Masterplan H: „Bleib für deinen Schutz in BringMove“).
 * Entscheidung bis zur Klärung durch den Eigentümer: nur Hinweis, nichts wird maskiert oder blockiert.
 * Gilt für Gespräche VOR einem Auftrag bzw. Kauf (Marktplatz-Chat, Fragen zu Festpreis-Angeboten) –
 * im laufenden Auftrag tauschen Kunde und Fahrer Codes und Absprachen ohnehin über die App aus.
 * Gleiche Muster in app/src/lib/format.ts (contactHint) – bei Änderungen beide anpassen. Keine Nicht-ASCII-Zeichen in Regex (Demo). */
const PATTERNS: [RegExp, string][] = [
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/i, 'IBAN'],
  [/(\+|00)\d[\d\s/-]{7,}\d|\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}\b/, 'Telefonnummer'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'E-Mail-Adresse'],
  [/(whats ?app|telegram|signal|paypal ?(freunde|friends)|western union)/i, 'Kontakt oder Zahlung außerhalb von BringMove'],
];
export const CONTACT_WARNING = 'Bleib für deinen Schutz in BringMove: Wer dich aus der App lockt (Telefon, Messenger, Vorkasse per Überweisung oder PayPal Freunde), will oft betrügen. Bezahl am besten über BringMove oder bar bei Übergabe.';

/** Was in der Nachricht erkannt wurde (leer = nichts) */
export function contactFindings(text: string): string[] {
  const found: string[] = [];
  let rest = text;
  for (const [re, label] of PATTERNS) {
    if (!re.test(rest)) continue;
    found.push(label);
    if (label === 'IBAN') rest = rest.replace(new RegExp(re.source, 'gi'), ' '); // Ziffern der IBAN nicht nochmal als Telefonnummer zählen
  }
  return found;
}
/** Threads, in denen der Hinweis gilt */
export const warnsInThread = (thread: string) => thread.startsWith('item:') || thread.startsWith('listing:');
