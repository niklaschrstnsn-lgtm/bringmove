/* Automatische Einordnung von Support-Fällen (Roadmap P1 „KI-freie Support-Hilfe“): Aus Anliegen und
 * Beschreibung ergeben sich Kategorie (= Kategorie der Textbausteine, die in der Konsole zuerst angeboten
 * werden) und Start-Priorität. Nur Regeln, keine KI; das Team kann beides jederzeit ändern.
 * Keine Nicht-ASCII-Zeichen in Regex (Browser-Demo): ä/ö/ü als ä/ö/ü. */
type Rule = { re: RegExp; category: string; priority?: 'urgent' | 'high' | 'normal' };
const RULES: Rule[] = [
  // Gefahr, Straftat, Verletzung → sofort
  { re: /(betrug|betrogen|bedroh|polizei|gestohlen|diebstahl|unfall|verletz|gewalt|belästig)/i, category: 'Auftrag', priority: 'urgent' },
  { re: /(zahlung|bezahl|geld|erstatt|abgebucht|doppelt|rechnung|auszahl|iban|überweis|testzahlung)/i, category: 'Zahlung', priority: 'high' },
  { re: /(beschädigt|kaputt|schaden|zerkratzt|zerbrochen|abweichung|fehlt|verloren)/i, category: 'Auftrag', priority: 'high' },
  { re: /(nicht erschienen|nicht gekommen|nicht da|nicht erreichbar|zu spät|verspät)/i, category: 'Fahrer', priority: 'normal' },
  { re: /(passt nicht|fahrzeug|abholung|übergabe|lieferung|termin|storn)/i, category: 'Auftrag', priority: 'normal' },
  { re: /(konto|passwort|anmeld|login|gesperrt|e-?mail|handynummer|sms|code|identit|selfie|ausweis|lösch)/i, category: 'Konto', priority: 'normal' },
];
/** Kategorie und Start-Priorität eines neuen Falls */
export function classifyCase(type: string, description: string): { category: string; priority: 'urgent' | 'high' | 'normal' } {
  const text = `${type} ${description}`;
  const hit = RULES.find(r => r.re.test(type)) ?? RULES.find(r => r.re.test(text));
  // Höchste Priorität aller passenden Regeln (eine Gefahr im Freitext zählt auch bei harmlosem Anliegen)
  const order = ['normal', 'high', 'urgent'] as const;
  const prio = RULES.filter(r => r.re.test(text)).reduce<(typeof order)[number]>((p, r) => order.indexOf(r.priority ?? 'normal') > order.indexOf(p) ? r.priority ?? 'normal' : p, 'normal');
  return { category: hit?.category ?? 'Allgemein', priority: prio };
}
