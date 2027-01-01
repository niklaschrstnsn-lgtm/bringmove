/* Kontaktdaten und Umgehungsversuche in Texten erkennen (Eigentümer 21.12.2026: Filter statt Hinweis).
 *  - Vor bestätigter Zahlung (Fragen zu Kurier-Angeboten, Marktplatz-Chat, öffentliche Auftragstexte): Telefonnummern, E-Mail-Adressen,
 *    Links, Messenger, Bankdaten und Umgehungsversuche werden nicht zugestellt (400 contact_blocked).
 *  - Danach (Auftrags-Chat, angenommener Kauf): Kontaktdaten sind erlaubt, Bankdaten und Umgehungsversuche weiter nicht.
 *  - Support-Chat: kein Filter.
 * Der Filter ist ein Schutz, keine Garantie – wer gezielt verschleiert, wird über „Melden“ gefunden.
 *  - Der Filter wirkt im Marktplatz-Chat und im Auftrags-Chat (freier Text seit 25.12.2026). Versuche werden gezählt (watch.ts).
 * Die App prüft nicht selbst, sie zeigt nur die Fehlermeldung von hier. Keine Nicht-ASCII-Zeichen in Regex (Demo). */
import { fail } from './domain.ts';
import { config } from './config.ts';

const DIGIT = '(?:null|eins|zwei|zwo|drei|vier|fuenf|sechs|sieben|acht|neun)';
const PATTERNS: [RegExp, string][] = [
  [/\b[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){3,7}(?:\s?[a-z0-9]{1,3})?\b/, 'IBAN'],
  [/(?:\+|\b00)\d(?:[\s/().-]*\d){7,}|\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}\b|\b01[5-7](?:[\s/().-]*\d){7,}/, 'Telefonnummer'],
  [new RegExp(`${DIGIT}(?:[\\s,.-]*${DIGIT}){5,}`), 'Telefonnummer'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}|\S+\s*(?:\(at\)|\[at\]|\{at\})\s*\S+|@\s?(?:gmail|gmx|web|outlook|hotmail|icloud|yahoo|t-online)\b/, 'E-Mail-Adresse'],
  [/https?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(?:de|com|net|org|eu|app|info|io|me|link|shop|ly)\b/, 'Link'],
  [/whats ?app|\bwapp\b|telegram|\b(?:ueber|auf|per|bei|via) signal\b|\bsignal[ -](?:nummer|app|messenger)\b|\binsta(?:gram)?\b|snapchat|facebook|messenger(?![ -]?(?:bag|tasche|rucksack|bike|rad\b))|discord|western union|\bvenmo\b|\brevolut\b/, 'Kontakt oder Zahlung außerhalb von BringMove'],
];
/** Absprachen über das Bezahlen. Erlaubt, solange sich beide direkt bezahlen (config.directPay), sonst Umgehung */
const PAY_TALK = [
  /\bbar(?:geld|zahlung)?\s+(?:zahl|bezahl|geb|bei (?:abholung|uebergabe|lieferung)|auf die hand|in die hand)/, /\b(?:zahl|bezahl|geb)\w*\s+(?:\w+\s+){0,4}bar\b/,
  /\bbarzahlung\b|\bauf die hand\b/,
  /\b(?:direkt|privat)\s+(?:\w+\s+){0,2}(?:abrechn|abwickel|ueberweis|bezahl|zahl)/,
  /\b(?:in|mit|per|als|das|es|dir|mir|euro|eur|zahle?n?|bezahle?n?|gebe)\s+(?:cash|bargeld)\b|\b(?:cash|bargeld)\b.*\b(?:zahl|bezahl|geb|mach|bring|nehm)|^\W*(?:cash|bar)\W*$/,
  /\b(?:das|es|wir|alles)\s+(?:auch\s+|lieber\s+|einfach\s+)?(?:bar|privat|cash)\s+(?:mach|regel|klaer|loes)/,
  /\b(?:gib|gebe|gebt)\s+(?:mir|dir)\s+(?:das|dein|mein)\s+geld\b/,
];
/** An der Plattform vorbei buchen: immer Umgehung */
const CIRCUMVENT = [
  /\bschwarz (?:zahl|bezahl|mach|fahr)/, /\b(?:das|es|wir|alles)\s+(?:auch\s+|lieber\s+|einfach\s+)?privat\s+(?:mach|regel|klaer|loes)/,
  /\b(?:ohne|ausserhalb (?:von|der)|an|neben)\s+(?:die |der )?(?:bringmove|plattform|app)(?: vorbei)?\b(?=.*\b(?:zahl|bezahl|buch|mach|klaer|abwickel|abrechn|vorbei))/,
  /\b(?:gebuehr|provision)\w*\s+(?:spar|umgeh)/,
  // Bar, privat oder „ohne App“ ohne Zahl-Verb (Probe 23.12.2026)
  /\b(?:ohne|ausserhalb (?:von|der)|neben)\s+(?:die |der )?(?:bringmove|plattform|app)\b(?=.*\b(?:regel|loes|geht|gehen|treff|mach|guenstig|billig))/, /\b(?:regel|loes|mach|klaer|treff|kauf|verkauf)\w*\b.*\b(?:ohne|ausserhalb (?:von|der)|neben)\s+(?:die |der )?(?:bringmove|plattform|app)\b/,
  /\b(?:spar\w*|umgeh\w*)\s+(?:\w+\s+){0,3}(?:gebuehr|provision)/,
  /\bstornier\w*\b.*\b(?:direkt|privat|bar|guenstiger)\b/, /\b(?:deine|meine|ihre)\s+(?:handy|telefon)?nummer\b/,
];
const plain = (t: string) => t.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss');
const BYPASS = 'Absprache an BringMove vorbei';

/** Welche Kontaktdaten stehen im Text? (leer = keine) */
export function contactFindings(text: string): string[] {
  const found: string[] = [];
  if (!config.directPay && /pay ?pal/.test(plain(text))) found.push('Kontakt oder Zahlung außerhalb von BringMove');
  let rest = plain(text).replace(/\b(?:www\.)?bringmove\.de\b/g, ' ');
  for (const [re, label] of PATTERNS) {
    if (found.includes(label) || !re.test(rest)) continue;
    if (label === 'Link' && found.includes('E-Mail-Adresse') && !/https?:\/\/|\bwww\./.test(rest)) continue; // Domain der E-Mail-Adresse
    found.push(label);
    if (label === 'IBAN') rest = rest.replace(new RegExp(re.source, 'g'), ' '); // Ziffern der IBAN nicht nochmal als Telefonnummer zählen
  }
  return found;
}
export const bypassFindings = (text: string): string[] => { const t = plain(text); return [...CIRCUMVENT, ...(config.directPay ? [] : PAY_TALK)].some(re => re.test(t)) ? [BYPASS] : []; };

/** Genaue Adresse („Rheinstraße 12“), nur in Nachrichten vor der Freigabe. „Umweg 2 km“ ist keine Adresse. */
const STREET = /\b[a-z-]{3,}(?:strasse|str\.?|allee|gasse|chaussee|damm|ufer|weg|platz|ring)\s*\d{1,4}\s?[a-z]?\b(?!\s*(?:km|cm|mm|m|kg|min|minuten|std|stunden|euro|eur|mal|x|personen|stueck)\b)|\b[a-z-]+er\s+(?:strasse|str\.|allee|weg|platz|ring)\s*\d{1,4}\s?[a-z]?\b(?!\s*(?:km|cm|mm|m|kg|min|minuten|euro|personen)\b)/;
/** Verschleierte Nummer („o1s1 2345 6789“): Buchstaben, die wie Ziffern aussehen, ersetzen und nur ganze Handynummern suchen */
const hiddenPhone = (t: string) => /(?:^|\s)(?:0|49|0049)1[5-7]\d(?:[\s/.-]?\d){6,9}(?!\d)/.test(t.replace(/\b(?=[a-z\d]*\d)[osil\d]+\b/g, w => w.replace(/o/g, '0').replace(/s/g, '5').replace(/[il]/g, '1')));

/** Was in einer Nachricht nicht erlaubt ist (leer = in Ordnung). released = Zahlung bestätigt bzw. Kauf angenommen */
export function messageFindings(text: string, released: boolean): string[] {
  const contact = contactFindings(text), t = plain(text);
  if (!contact.includes('Telefonnummer') && hiddenPhone(t)) contact.push('Telefonnummer');
  if (STREET.test(t)) contact.push('Adresse');
  return [...(released ? contact.filter(f => f === 'IBAN') : contact), ...bypassFindings(text)];
}
/** Nachricht prüfen (ohne Zählen) */
export function assertMessageAllowed(text: string, released: boolean) {
  const found = messageFindings(text, released);
  if (!found.length) return;
  fail(400, 'contact_blocked', released
    ? `Nicht gesendet: ${found.join(', ')} erkannt. ${config.directPay ? 'Bitte schick keine Bankdaten im Chat. Bezahlt wird bei der Übergabe.' : 'Bezahlt wird nur über BringMove – so bleibt deine Buchung geschützt.'}`
    : `Nicht gesendet: ${found.join(', ')} erkannt. Kontaktdaten und Adresse werden automatisch freigegeben, sobald die Buchung ${config.directPay ? 'bestätigt' : 'bezahlt'} ist.`);
}
/** Öffentliche Texte (Auftrag, Kurier-Angebot): keine Kontaktdaten */
export function assertNoContact(text: string, where: string) {
  const found = [...contactFindings(text), ...bypassFindings(text)];
  if (found.length) fail(400, 'contact_blocked', `Bitte entferne aus ${where}: ${found.join(', ')}. Kontaktdaten werden erst nach der ${config.directPay ? 'bestätigten' : 'bezahlten'} Buchung freigegeben.`);
}
