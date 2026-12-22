/* Kontaktdaten und Umgehungsversuche in Texten erkennen (Eigentümer 21.12.2026: Filter statt Hinweis).
 *  - Vor bestätigter Zahlung (Fragen zu Kurier-Angeboten, Marktplatz-Chat, öffentliche Auftragstexte): Telefonnummern, E-Mail-Adressen,
 *    Links, Messenger, Bankdaten und Umgehungsversuche werden nicht zugestellt (400 contact_blocked).
 *  - Danach (Auftrags-Chat, angenommener Kauf): Kontaktdaten sind erlaubt, Bankdaten und Umgehungsversuche weiter nicht.
 *  - Support-Chat: kein Filter.
 * Der Filter ist ein Schutz, keine Garantie – wer gezielt verschleiert, wird über „Melden“ gefunden.
 * Die App prüft nicht selbst, sie zeigt nur die Fehlermeldung von hier. Keine Nicht-ASCII-Zeichen in Regex (Demo). */
import { fail } from './domain.ts';

const DIGIT = '(?:null|eins|zwei|zwo|drei|vier|fuenf|sechs|sieben|acht|neun)';
const PATTERNS: [RegExp, string][] = [
  [/\b[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){3,7}(?:\s?[a-z0-9]{1,3})?\b/, 'IBAN'],
  [/(?:\+|\b00)\d(?:[\s/().-]*\d){7,}|\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}\b|\b01[5-7](?:[\s/().-]*\d){7,}/, 'Telefonnummer'],
  [new RegExp(`${DIGIT}(?:[\\s,.-]*${DIGIT}){5,}`), 'Telefonnummer'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}|\S+\s*(?:\(at\)|\[at\]|\{at\})\s*\S+|@\s?(?:gmail|gmx|web|outlook|hotmail|icloud|yahoo|t-online)\b/, 'E-Mail-Adresse'],
  [/https?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(?:de|com|net|org|eu|app|info|io|me|link|shop|ly)\b/, 'Link'],
  [/whats ?app|\bwapp\b|telegram|\bsignal\b|\binsta(?:gram)?\b|snapchat|facebook|messenger|discord|pay ?pal|western union|\bvenmo\b|\brevolut\b/, 'Kontakt oder Zahlung außerhalb von BringMove'],
];
/** An der Plattform vorbei buchen oder zahlen */
const CIRCUMVENT = [
  /\bbar(?:geld|zahlung)?\s+(?:zahl|bezahl|geb|bei (?:abholung|uebergabe|lieferung)|auf die hand|in die hand)/, /\b(?:zahl|bezahl|geb)\w*\s+(?:\w+\s+){0,4}bar\b/,
  /\bbarzahlung\b|\bauf die hand\b|\bschwarz (?:zahl|bezahl|mach|fahr)/,
  /\b(?:ohne|ausserhalb (?:von|der)|an|neben)\s+(?:die |der )?(?:bringmove|plattform|app)(?: vorbei)?\b(?=.*\b(?:zahl|bezahl|buch|mach|klaer|abwickel|abrechn|vorbei))/,
  /\b(?:direkt|privat)\s+(?:\w+\s+){0,2}(?:abrechn|abwickel|ueberweis|bezahl|zahl)/, /\b(?:gebuehr|provision)\w*\s+(?:spar|umgeh)/,
  /\bstornier\w*\b.*\b(?:direkt|privat|bar|guenstiger)\b/, /\b(?:deine|meine|ihre)\s+(?:handy|telefon)?nummer\b/,
];
const plain = (t: string) => t.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss');
const BYPASS = 'Absprache an BringMove vorbei';

/** Welche Kontaktdaten stehen im Text? (leer = keine) */
export function contactFindings(text: string): string[] {
  const found: string[] = [];
  let rest = plain(text).replace(/\b(?:www\.)?bringmove\.de\b/g, ' ');
  for (const [re, label] of PATTERNS) {
    if (found.includes(label) || !re.test(rest)) continue;
    if (label === 'Link' && found.includes('E-Mail-Adresse') && !/https?:\/\/|\bwww\./.test(rest)) continue; // Domain der E-Mail-Adresse
    found.push(label);
    if (label === 'IBAN') rest = rest.replace(new RegExp(re.source, 'g'), ' '); // Ziffern der IBAN nicht nochmal als Telefonnummer zählen
  }
  return found;
}
export const bypassFindings = (text: string): string[] => { const t = plain(text); return CIRCUMVENT.some(re => re.test(t)) ? [BYPASS] : []; };

/** Nachricht prüfen. released = Zahlung bestätigt bzw. Kauf angenommen */
export function assertMessageAllowed(text: string, released: boolean) {
  const contact = contactFindings(text);
  const found = [...(released ? contact.filter(f => f === 'IBAN') : contact), ...bypassFindings(text)];
  if (!found.length) return;
  fail(400, 'contact_blocked', released
    ? `Nicht gesendet: ${found.join(', ')} erkannt. Bezahlt wird nur über BringMove – so bleibt deine Buchung geschützt.`
    : `Nicht gesendet: ${found.join(', ')} erkannt. Kontaktdaten und Adresse werden automatisch freigegeben, sobald die Buchung bezahlt ist.`);
}
/** Öffentliche Texte (Auftrag, Kurier-Angebot): keine Kontaktdaten */
export function assertNoContact(text: string, where: string) {
  const found = [...contactFindings(text), ...bypassFindings(text)];
  if (found.length) fail(400, 'contact_blocked', `Bitte entferne aus ${where}: ${found.join(', ')}. Kontaktdaten werden erst nach der bezahlten Buchung freigegeben.`);
}
