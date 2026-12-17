/*
 * Speicherregeln des Prototyps (ohne React, damit sie auch in Regeltests laufen):
 * - Demo-Daten liegen nur im Browser und werden 7 Tage nach dem Anlegen automatisch gelöscht.
 * - Sensible Angaben werden möglichst gar nicht gespeichert: Hausnummern fallen weg (auch in deinen eigenen Nachrichten), Grußkartentexte werden nicht gespeichert.
 * - Was an Claude geht oder vorgelesen wird, läuft durch maskPrivate (Adressen und Postleitzahlen raus).
 */
export const RETENTION_DAYS = 7;
export const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const isExpired = (createdAt: number | undefined, now: number) => !createdAt || now - createdAt > RETENTION_MS;

/** Platzhalter, der statt eines Grußkartentexts gespeichert wird */
export const CARD_NOT_STORED = '\u0000nicht-gespeichert';
/** Anzeige einer Grußkarte – gespeicherte Texte gibt es nicht */
export const cardLabel = (card: string) => (card === CARD_NOT_STORED ? 'Mit Grußkarte (Text wird aus Datenschutzgründen nicht gespeichert)' : `„${card}“`);

const STREET = /\p{L}[\p{L}.-]*(?:\s+\p{L}[\p{L}.-]*)*\s+\d+\s*[a-zA-Z]?(?=\s*(?:,|$|\s\d{5}\b))/gu;
const STREET_SUFFIX = /\p{L}[\p{L}.-]*(?:straße|strasse|str\.|weg|gasse|platz|allee|ring|damm|ufer|steig|pfad|chaussee)\s+\d+\s*[a-zA-Z]?\b/giu;
const PLZ_CITY = /\b\d{5}(?:\s+\p{Lu}[\p{L}-]*)?/gu;

/** Hausnummern aus Adressen entfernen: „Lindenweg 8, 64285 Darmstadt“ → „Lindenweg, 64285 Darmstadt“ */
export const stripHouseNumbers = (s: string) => s.replace(STREET, m => m.replace(/\s+\d+\s*[a-zA-Z]?$/, ''));

/** Hausnummern in deinen eigenen Nachrichten entfernen – auch mitten im Satz („… im Lindenweg 8 ab.“) */
const STREET_NUMBER = /(\p{L}[\p{L}.-]*(?:straße|strasse|str\.|weg|gasse|platz|allee|ring|damm|ufer|steig|pfad|chaussee))\s+\d+(?:\s?[a-zA-Z](?!\p{L}))?/giu;
export const stripMessage = (s: string) => stripHouseNumbers(s).replace(STREET_NUMBER, '$1');

/** Adressen und Postleitzahlen aus einem Text entfernen (für Claude und fürs Vorlesen) */
export function maskPrivate(s: string, repl = '[Adresse]') {
  const out = s.replace(STREET_SUFFIX, repl).replace(PLZ_CITY, repl);
  const esc = repl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return out.replace(new RegExp(`${esc}(?:[\\s,]+${esc})+`, 'g'), repl);
}

type Storable = { orders: { address: string; card?: string; details: string[]; chat?: { text: string; mine?: boolean }[] }[]; projects: { address: string }[] };
/** Kopie des Zustands, wie er im Browser gespeichert wird */
export function forStorage<S extends Storable>(s: S): S {
  return {
    ...s,
    orders: s.orders.map(o => ({ ...o, address: stripHouseNumbers(o.address), card: o.card ? CARD_NOT_STORED : undefined, details: o.details.map(stripHouseNumbers), chat: o.chat?.map(m => (m.mine ? { ...m, text: stripMessage(m.text) } : m)) })),
    projects: s.projects.map(p => ({ ...p, address: stripHouseNumbers(p.address) })),
  };
}
