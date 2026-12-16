/*
 * Simulierte KI – Teil 1: Absichten (Intents) mit Erkennungsregeln, Angaben (Slots) und Rückfragen.
 * Deterministisch und regelbasiert, damit die Demo immer gleich läuft. Später ersetzbar durch ein Sprachmodell,
 * das dieselbe Struktur (intent, slots, fehlende Fragen) liefert – siehe adapter.ts.
 */
import type { ProtoIconName } from '../components/ProtoIcon';
import type { Skill } from '../data/categories';

export type Slots = Record<string, string>;
export type Question = {
  key: string; ask: string;
  kind: 'address' | 'slot' | 'choice' | 'text';
  options?: string[]; optional?: boolean; placeholder?: string;
  /** Knopf zum Überspringen (nur bei optional) */
  skip?: string;
  /** Vorschlag als Schnellantwort (z. B. Beispieltext für die Grußkarte) */
  suggest?: string;
};
export type ProposalKind = 'flowers' | 'shop' | 'service' | 'delivery' | 'market';
export type Intent = {
  id: string; label: string; icon: ProtoIconName; skill: Skill; proposal: ProposalKind;
  /** Erkennungsmuster auf normalisiertem Text (klein, ae/oe/ue/ss) */
  patterns: RegExp[];
  questions: Question[];
  /** Was BringMove daraus macht – Satz nach der Erkennung */
  plan: string;
};

/** Text für die Erkennung vereinheitlichen (keine Umlaute im Regex nötig) */
export function norm(s: string) {
  return s.toLowerCase().replace(/€/g, ' euro').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/\s+/g, ' ');
}

const ADDRESS: Question = { key: 'address', ask: 'Wohin soll es gehen? Bitte gib die Adresse an.', kind: 'address', placeholder: 'Straße, Hausnummer, PLZ Ort' };
const WHEN_DAYS: Question = { key: 'when', ask: 'Wann passt es dir?', kind: 'choice', options: ['So bald wie möglich', 'Diese Woche', 'Nächste Woche'] };

export const INTENTS: Intent[] = [
  {
    id: 'flowers', label: 'Blumen verschicken', icon: 'flower', skill: 'florist', proposal: 'flowers',
    patterns: [/rose/, /blume/, /strauss/, /tulpe/, /bouquet/],
    plan: 'Ich suche in den Beispieldaten Blumenläden in der Nähe, passende Sträuße und einen Fahrer für deinen Wunschtermin.',
    questions: [
      { ...ADDRESS, ask: 'Schön! Wohin sollen die Blumen geliefert werden? (Adresse der Empfängerin)' },
      { key: 'slot', ask: 'Wann sollen sie ankommen?', kind: 'slot' },
      { key: 'card', ask: 'Möchtest du eine Grußkarte beilegen? Schreib einfach den Text.', kind: 'text', optional: true, skip: 'Ohne Grußkarte', suggest: 'Alles Liebe, Mama! Ich denk an dich.', placeholder: 'Text für die Karte' },
    ],
  },
  {
    id: 'buy_deliver', label: 'Kaufen und liefern lassen', icon: 'sofa', skill: 'furniture_transport', proposal: 'market',
    patterns: [/(kauf|bestell|\bneue?s?\b).*(sofa|couch|sessel|schrank|\bbett\b|moebel|tisch)/, /(sofa|couch|sessel|schrank|\bbett\b|moebel|tisch).*(kauf|bestell)/],
    plan: 'Ich vergleiche Angebote vom Marktplatz und von lokalen Händlern und plane den Transport bis in deine Wohnung.',
    questions: [
      { key: 'budget', ask: 'Was darf es höchstens kosten?', kind: 'choice', options: ['bis 400 €', 'bis 700 €', 'Egal'] },
      { key: 'condition', ask: 'Neu oder gebraucht?', kind: 'choice', options: ['Neu', 'Gebraucht ist okay', 'Egal'] },
      { key: 'floor', ask: 'In welchem Stock wohnst du?', kind: 'choice', options: ['Erdgeschoss', '1.–2. Stock mit Aufzug', '3. Stock ohne Aufzug'] },
      { ...ADDRESS, ask: 'An welche Adresse soll geliefert werden?' },
    ],
  },
  {
    id: 'furniture', label: 'Möbeltransport', icon: 'sofa', skill: 'furniture_transport', proposal: 'delivery',
    patterns: [/transport/, /sofa|couch|schrank|moebel|waschmaschine|kuehlschrank/],
    plan: 'Ich suche Fahrer mit passendem Transporter – auf Wunsch mit zweitem Helfer zum Tragen.',
    questions: [
      { key: 'from', ask: 'Wo soll abgeholt werden?', kind: 'address', placeholder: 'Abholadresse' },
      { key: 'address', ask: 'Und wohin soll es gehen?', kind: 'address', placeholder: 'Zieladresse' },
      { key: 'floor', ask: 'In welchem Stock wird geliefert?', kind: 'choice', options: ['Erdgeschoss', '1.–2. Stock mit Aufzug', '3. Stock ohne Aufzug'] },
      { key: 'slot', ask: 'Wann soll der Transport stattfinden?', kind: 'slot' },
    ],
  },
  {
    id: 'groceries', label: 'Lebensmittel bestellen', icon: 'cart', skill: 'grocery_delivery', proposal: 'shop',
    patterns: [/lebensmittel/, /wocheneinkauf/, /supermarkt/, /getraenke/, /einkauf(?!en hilf)/],
    plan: 'Ein Fahrer kauft deine Liste im Laden ein und bringt sie dir.',
    questions: [
      { key: 'shop', ask: 'Aus welchem Laden?', kind: 'choice', options: ['Frischmarkt Nord', 'Bio-Laden Kornblume', 'Egal – Hauptsache schnell'] },
      { key: 'list', ask: 'Was soll auf die Einkaufsliste?', kind: 'text', placeholder: 'z. B. Milch, Brot, Äpfel, Nudeln', suggest: 'Milch, Brot, Äpfel, Nudeln, Kaffee, Tomaten' },
      { key: 'slot', ask: 'Wann soll der Einkauf bei dir sein?', kind: 'slot' },
      ADDRESS,
    ],
  },
  {
    id: 'food', label: 'Essen bestellen', icon: 'utensils', skill: 'restaurant', proposal: 'shop',
    patterns: [/\bessen\b/, /pizza/, /restaurant/, /hunger/, /curry/, /pasta/],
    plan: 'Ich suche ein Restaurant in deiner Nähe und einen Fahrer, der das Essen warm zu dir bringt.',
    questions: [
      { key: 'cuisine', ask: 'Worauf hast du Lust?', kind: 'choice', options: ['Italienisch', 'Curry & Bowls', 'Egal'] },
      { key: 'slot', ask: 'Wann möchtest du essen?', kind: 'slot' },
      ADDRESS,
    ],
  },
  {
    id: 'kitchen', label: 'Handwerker für die Küche', icon: 'hammer', skill: 'craft_kitchen', proposal: 'service',
    patterns: [/handwerk/, /kueche/, /tischler/, /schreiner/, /fliese/, /sanitaer/, /reparier/],
    plan: 'Ich suche geprüfte Handwerker mit passender Erfahrung, die bald einen Termin frei haben.',
    questions: [
      { key: 'job', ask: 'Was genau soll gemacht werden?', kind: 'choice', options: ['Neue Küche aufbauen', 'Küche reparieren oder anpassen', 'Geräte anschließen'] },
      WHEN_DAYS,
      { ...ADDRESS, ask: 'Wo ist die Küche? Die Adresse reicht.' },
    ],
  },
  {
    id: 'electric', label: 'Elektriker', icon: 'zap', skill: 'craft_electric', proposal: 'service',
    patterns: [/elektri/, /herd anschl/, /steckdose/, /lampe/],
    plan: 'Ich suche Elektro-Fachbetriebe mit freien Terminen in deiner Nähe.',
    questions: [
      { key: 'job', ask: 'Worum geht es?', kind: 'choice', options: ['Herd anschließen', 'Lampen montieren', 'Steckdose / Fehlersuche'] },
      WHEN_DAYS, ADDRESS,
    ],
  },
  {
    id: 'garden', label: 'Gartenpflege', icon: 'sprout', skill: 'garden', proposal: 'service',
    patterns: [/garten/, /rasen/, /hecke/, /laub/, /beet/, /unkraut/],
    plan: 'Ich suche Gartenprofis und Helfer aus der Nachbarschaft – einmalig oder regelmäßig.',
    questions: [
      { key: 'job', ask: 'Was soll gemacht werden?', kind: 'choice', options: ['Rasen mähen', 'Hecke schneiden', 'Komplette Pflege'] },
      { key: 'freq', ask: 'Wie oft?', kind: 'choice', options: ['Einmalig', 'Alle 2 Wochen', 'Monatlich'] },
      { key: 'gsize', ask: 'Wie groß ist der Garten ungefähr?', kind: 'choice', options: ['Klein (bis 100 m²)', 'Mittel (100–300 m²)', 'Groß (über 300 m²)'] },
      ADDRESS,
    ],
  },
  {
    id: 'carry', label: 'Tragen & Aufbauen', icon: 'users', skill: 'assembly', proposal: 'service',
    patterns: [/tragen/, /aufbau/, /montage/, /montier/, /schlepp/, /zusammenbau/],
    plan: 'Ich suche Helfer, die anpacken und Möbel aufbauen – auf Wunsch mit Transporter.',
    questions: [
      { key: 'what', ask: 'Um welche Möbel geht es?', kind: 'text', placeholder: 'z. B. Kleiderschrank und 2 Kommoden', suggest: 'Kleiderschrank und 2 Kommoden' },
      { key: 'floor', ask: 'In welchem Stock?', kind: 'choice', options: ['Erdgeschoss', '1.–2. Stock mit Aufzug', '3. Stock ohne Aufzug'] },
      WHEN_DAYS, ADDRESS,
    ],
  },
  {
    id: 'cleaning', label: 'Reinigung', icon: 'sparkles', skill: 'cleaning', proposal: 'service',
    patterns: [/reinig/, /putz/, /sauber/, /fenster/],
    plan: 'Ich suche Reinigungskräfte mit guten Bewertungen und freien Terminen.',
    questions: [
      { key: 'job', ask: 'Welche Reinigung?', kind: 'choice', options: ['Wohnung', 'Fenster', 'Endreinigung beim Auszug'] },
      { key: 'rooms', ask: 'Wie groß ist die Wohnung?', kind: 'choice', options: ['1–2 Zimmer', '3–4 Zimmer', '5+ Zimmer'] },
      WHEN_DAYS, ADDRESS,
    ],
  },
  {
    id: 'moving', label: 'Umzugshilfe', icon: 'van', skill: 'moving', proposal: 'service',
    patterns: [/umzug/, /umzieh/],
    plan: 'Ich stelle dir Helfer und einen Transporter zusammen.',
    questions: [
      { key: 'rooms', ask: 'Wie groß ist die Wohnung?', kind: 'choice', options: ['1–2 Zimmer', '3–4 Zimmer', '5+ Zimmer'] },
      WHEN_DAYS, ADDRESS,
    ],
  },
  {
    id: 'helper', label: 'Private Hilfe', icon: 'heart', skill: 'private_help', proposal: 'service',
    patterns: [/helfer/, /hilfe/, /begleit/, /hilft/, /unterstuetz/],
    plan: 'Ich suche geprüfte private Helfer aus deiner Nachbarschaft.',
    questions: [
      { key: 'what', ask: 'Wobei brauchst du Hilfe?', kind: 'text', placeholder: 'z. B. Einkaufen, Arztbesuch begleiten', suggest: 'Einkaufen und Tasche tragen' },
      WHEN_DAYS, ADDRESS,
    ],
  },
  {
    id: 'courier', label: 'Kurierfahrt', icon: 'box', skill: 'courier', proposal: 'delivery',
    patterns: [/paket/, /kurier/, /zustell/, /liefern lassen/, /bringen/, /abhol/, /apotheke/, /\bpost\b/, /dokument/, /schluessel/, /lieferung/],
    plan: 'Ich suche Fahrer in der Nähe – zu Fuß, mit dem Rad oder mit dem Auto, je nach Größe.',
    questions: [
      { key: 'size', ask: 'Wie groß ist die Sendung?', kind: 'choice', options: ['Passt in eine Tasche', 'Karton bis 15 kg', 'Groß oder schwer'] },
      { key: 'from', ask: 'Wo soll abgeholt werden?', kind: 'address', placeholder: 'Abholadresse' },
      { key: 'address', ask: 'Und wohin soll es gehen?', kind: 'address', placeholder: 'Zieladresse' },
      { key: 'slot', ask: 'Bis wann soll es da sein?', kind: 'slot' },
    ],
  },
];

export const intentById = (id?: string | null) => INTENTS.find(i => i.id === id);

/** Angaben, die sich direkt aus dem Satz lesen lassen */
export function extract(raw: string, intent?: Intent): Slots {
  const t = norm(raw); const s: Slots = {};
  const qty = /(\d{1,3})\s*(stueck\s*)?(rote|roten|weisse|weissen|gelbe|gelben|rosa|bunte|bunten)?\s*(rosen|tulpen|blumen|nelken)/.exec(t);
  if (qty) s.qty = qty[1];
  const color = /\b(rot|rote|roten|weiss|weisse|weissen|gelb|gelbe|gelben|rosa|bunt|bunte|bunten)\b/.exec(t);
  if (color) s.color = color[1].replace(/e?n?$/, '').replace(/^ro$/, 'rot').replace(/^wei$/, 'weiss').replace(/^gel$/, 'gelb').replace(/^bun$/, 'bunt');
  const flower = /\b(rosen|tulpen|nelken|sonnenblumen)\b/.exec(t);
  if (flower) s.flower = flower[1];
  const budget = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(euro|eur)\b/.exec(t) ?? /budget\D{0,20}(\d{1,4})/.exec(t);
  if (budget) s.budget = budget[1].replace(',', '.');
  if (/\bheute\b/.test(t)) s.day = 'heute'; else if (/\bmorgen\b/.test(t)) s.day = 'morgen';
  const rec = /(mutter|mama|vater|papa|oma|opa|freundin|freund|schwester|bruder|kollegin|tante|frau|mann)\b/.exec(t);
  if (rec) s.recipient = rec[1];
  if (intent?.id === 'buy_deliver') {
    const thing = /(sofa|couch|sessel|kleiderschrank|bett|tisch|regal)/.exec(t); if (thing) s.thing = thing[1];
    if (/gebraucht/.test(t)) s.condition = 'Gebraucht ist okay'; else if (/\bneu(es|en)?\b/.test(t)) s.condition = 'Neu';
    if (s.budget) s.budget = `bis ${s.budget} €`;
  }
  return s;
}

/** Erkennung: Absicht mit den meisten Treffern; bei Gleichstand gewinnt die zuerst definierte */
export function detect(raw: string): { intent: Intent; hits: number } | null {
  const t = norm(raw); let best: { intent: Intent; hits: number } | null = null;
  for (const intent of INTENTS) {
    const hits = intent.patterns.filter(r => r.test(t)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { intent, hits };
  }
  return best;
}

const REC_LABEL: Record<string, string> = { mutter: 'deine Mutter', mama: 'deine Mama', vater: 'dein Vater', papa: 'dein Papa', oma: 'deine Oma', opa: 'dein Opa', freundin: 'deine Freundin', freund: 'dein Freund', schwester: 'deine Schwester', bruder: 'dein Bruder', kollegin: 'deine Kollegin', tante: 'deine Tante', frau: 'deine Frau', mann: 'dein Mann' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Erkannte Angaben als kurze Chips („20 Stück“, „Rot“, „Budget 40 €“) */
export function understood(intent: Intent, s: Slots): string[] {
  const out: string[] = [intent.label];
  if (s.qty) out.push(`${s.qty} Stück`);
  if (s.color) out.push(cap(s.color === 'weiss' ? 'weiß' : s.color));
  if (s.flower) out.push(cap(s.flower));
  if (s.thing) out.push(cap(s.thing));
  if (s.recipient) out.push(`Für ${REC_LABEL[s.recipient] ?? s.recipient}`);
  if (s.day) out.push(cap(s.day));
  if (s.budget) out.push(intent.id === 'flowers' ? `Budget ${s.budget.replace('.', ',')} €` : `Budget ${s.budget}`);
  return out;
}

export const recipientLabel = (r?: string) => (r ? REC_LABEL[r] ?? r : null);
