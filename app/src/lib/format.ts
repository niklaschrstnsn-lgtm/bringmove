export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const EUR = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1234.5 → „1.234,50 €“ (geschütztes Leerzeichen vor €, damit der Betrag nicht umbricht) */
export const money = (n: number | null | undefined) => EUR.format(Number(n) || 0) + '\u00a0€';
/** Uhrzeit und Datum immer in Darmstädter Zeit anzeigen (wie das Backend), nicht in der Zeitzone des Handys */
export const hm = (ts: number) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ts);
export const dmy = (ts: number) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(ts);
export const isoToDmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
export function ago(ts: number) {
  const m = Math.max(0, Math.round((Date.now() - ts) / MIN));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  if (new Date(ts).toDateString() === new Date(Date.now() - DAY).toDateString()) return `Gestern, ${hm(ts)}`;
  return dmy(ts);
}
export const rating = (r: number | null | undefined) => (r ?? 0).toFixed(1).replace('.', ',');
/** Geschützte Leerzeichen: Kennzeichen, Uhrzeiten („08:00 – 10:00 Uhr“) brechen nicht mitten im Ausdruck um */
export const nb = (s: string | null | undefined) => (s ?? '').replace(/(\d) (–|Uhr)/g, '$1\u00A0$2').replace(/– (\d)/g, '–\u00A0$1').replace(/^([A-ZÄÖÜ]{1,3}-[A-Z]{1,2}) (\d)/, '$1\u00A0$2');
export const short = (district: string) => district.replace('Darmstadt-', '');
/** Alle Zeitfenster gelten in Darmstadt – unabhängig von der Zeitzone des Handys (wie im Backend, domain.ts). */
const TZ = 'Europe/Berlin';
const berlinHour = () => Number(new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
/** Ohne Argument: heutiges Datum in Berlin; mit Argument: Kalenderdatum des übergebenen Date-Objekts */
export const isoDate = (d?: Date) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
export const PRICE_HINT: Record<string, [number, number]> = { XS: [8, 12], S: [12, 18], M: [18, 26], L: [28, 40] };
/** Kurzname der Größe („Mittel“ statt „M“) */
export const sizeName = (s: string) => ({ XS: 'Sehr klein', S: 'Klein', M: 'Mittel', L: 'Groß' } as Record<string, string>)[s] ?? s;
export const SIZES: Record<string, string> = { XS: 'Sehr klein (passt in einen Rucksack, bis ca. 5 kg)', S: 'Klein (z. B. Karton)', M: 'Mittel (z. B. Stuhl)', L: 'Groß (z. B. Waschmaschine)' };
export const CATEGORIES = ['Möbel', 'Elektrogeräte', 'Kartons & Kisten', 'Fahrrad & Sport', 'Sonstiges'];
export const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
export const DISTRICTS: Record<string, string> = {
  '64283': 'Darmstadt-Mitte', '64285': 'Darmstadt-Bessungen', '64287': 'Darmstadt-Ost', '64289': 'Darmstadt-Kranichstein', '64291': 'Darmstadt-Arheilgen',
  '64293': 'Darmstadt-Nord', '64295': 'Darmstadt-West', '64297': 'Darmstadt-Eberstadt', '64347': 'Griesheim', '64319': 'Pfungstadt',
};
/** Verfügbarkeit eines Fahrers (gleiche Regeln wie backend/src/availability.ts) */
export type Schedule = { limited: boolean; days: Record<string, string[]>; awayFrom: string | null; awayUntil: string | null; summary?: string };
export const weekdayOf = (date: string) => { const w = new Date(date + 'T12:00:00Z').getUTCDay(); return w === 0 ? 7 : w; };
export const isAwayOn = (s: Schedule, date: string) => !!s.awayUntil && date <= s.awayUntil && date >= (s.awayFrom ?? '0000-00-00');
export function fitsSchedule(s: Schedule | null | undefined, date: string, slot: string) {
  if (!s) return true;
  if (isAwayOn(s, date)) return false;
  return !s.limited || (s.days[String(weekdayOf(date))]?.includes(slot) ?? false);
}
export function availableSlots(date: string) {
  const today = isoDate();
  if (date > today) return SLOTS;
  const h = berlinHour();
  return SLOTS.filter(s => parseInt(s.slice(6, 8), 10) - 1 > h);
}
export const firstName = (n: string) => n.split(' ')[0];

/* Tragehilfe */
export const floorLabel = (n: number) => n < 0 ? 'Keller' : n === 0 ? 'Erdgeschoss' : `${n}. OG`;
export const FLOORS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ value: String(n), label: floorLabel(n) }));
const place = (floor: number, elevator: boolean) => floor === 0 ? 'Erdgeschoss' : `${floorLabel(floor)}${floor > 0 ? (elevator ? ' mit Aufzug' : ' ohne Aufzug') : ''}`;
/** „inkl. 1 Helfer“ – leer ohne Helfer */
export const helpersIncl = (n?: number | null) => n ? `inkl. ${n} Helfer` : '';
/** Kurz für Karten: „2 Helfer · 3. OG ohne Aufzug“ – leer, wenn nichts Besonderes */
export function carryShort(c?: { helpers: number; pickupFloor: number; pickupElevator: boolean; dropFloor: number; dropElevator: boolean }) {
  if (!c) return '';
  const parts = [c.helpers ? `${c.helpers} Helfer` : '', ...[c.pickupFloor, c.dropFloor].some(f => f !== 0) ? [`Treppen: ${floorLabel(c.pickupFloor)} → ${floorLabel(c.dropFloor)}`] : []];
  return parts.filter(Boolean).join(' · ');
}
/** Ausführlich für Details */
export function carryLong(c?: { helpers: number; pickupFloor: number; pickupElevator: boolean; dropFloor: number; dropElevator: boolean }) {
  if (!c) return 'Keine Angaben';
  return `${c.helpers ? `${c.helpers} Helfer zum Tragen` : 'Keine Helfer nötig'}\nAbholung: ${place(c.pickupFloor, c.pickupElevator)}\nLieferung: ${place(c.dropFloor, c.dropElevator)}`;
}

/* Gewicht ohne Waage */
/** Montage-Service (gleiche Werte wie ASSEMBLY in backend/src/orders.ts) */
export const ASSEMBLY_OPTIONS: { value: string; label: string }[] = [
  { value: 'none', label: 'Keine' }, { value: 'disassemble', label: 'Abbau' }, { value: 'assemble', label: 'Aufbau' }, { value: 'both', label: 'Abbau + Aufbau' },
];
export const ASSEMBLY_LABEL: Record<string, string> = { none: 'Keine Montage', disassemble: 'Abbau beim Abholen', assemble: 'Aufbau beim Liefern', both: 'Abbau und Aufbau' };
export const WEIGHTS: Record<string, { label: string; hint: string }> = {
  light: { label: 'Leicht', hint: 'Eine Person trägt es locker (z. B. Karton, Stuhl)' },
  medium: { label: 'Mittel', hint: 'Eine Person schafft es, aber anstrengend (z. B. Sessel, kleine Kommode)' },
  heavy: { label: 'Schwer', hint: 'Braucht zwei Personen (z. B. Waschmaschine, Sofa)' },
  unknown: { label: 'Weiß ich nicht', hint: 'Der Kurier schätzt selbst, am besten anhand der Anzeige' },
};
export const weightLabel = (w?: string | null) => (w && WEIGHTS[w] ? WEIGHTS[w].label : null);
/** Erlaubte Marktplätze für den Anzeigen-Link (gleiche Liste wie backend/src/adlink.ts) */
const AD_DOMAINS = ['kleinanzeigen.de', 'ebay-kleinanzeigen.de', 'ebay.de', 'ebay.com', 'facebook.com', 'fb.com', 'vinted.de', 'markt.de'];
export function adLinkOk(raw: string) {
  const s = raw.trim(); if (!s) return true;
  try { const h = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase(); return AD_DOMAINS.some(d => h === d || h.endsWith(`.${d}`)); } catch { return false; }
}

/** Name des Marktplatzes zum Link (für „Link von Kleinanzeigen erkannt“) */
export function adSiteName(raw: string): string | null {
  try {
    const h = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`).hostname.toLowerCase();
    const names: [string, string][] = [['kleinanzeigen.de', 'Kleinanzeigen'], ['ebay-kleinanzeigen.de', 'Kleinanzeigen'], ['ebay.de', 'eBay'], ['ebay.com', 'eBay'], ['facebook.com', 'Facebook Marketplace'], ['fb.com', 'Facebook Marketplace'], ['vinted.de', 'Vinted'], ['markt.de', 'markt.de']];
    return names.find(([d]) => h === d || h.endsWith(`.${d}`))?.[1] ?? null;
  } catch { return null; }
}

// Stichwörter → Kategorie und ungefähre Größe (nur Vorschlag, der Kunde prüft)
const GUESS: [RegExp, string, 'XS' | 'S' | 'M' | 'L'][] = [
  [/\b(sofa|couch|ecksofa|schlafsofa|kleiderschrank|schrank|bett|boxspring|matratze|wohnwand|sideboard|vitrine)/, 'Möbel', 'L'],
  [/\b(kommode|sessel|tisch|esstisch|schreibtisch|regal|stuhl|st(ue|ü)hle|hocker|nachttisch|couchtisch|spiegel|lampe)/, 'Möbel', 'M'],
  [/\b(waschmaschine|trockner|k(ue|ü)hlschrank|gefrierschrank|sp(ue|ü)lmaschine|geschirrsp(ue|ü)ler|herd|backofen)/, 'Elektrogeräte', 'L'],
  [/\b(fernseher|tv|monitor|mikrowelle|staubsauger|drucker|kaffeemaschine|pc|computer|lautsprecher|receiver)/, 'Elektrogeräte', 'M'],
  [/\b(iphone|handy|smartphone|kopfh(oe|ö)rer|airpods|tablet|ipad|kamera|uhr|smartwatch|konsole|controller|buch|schl(ue|ü)ssel)/, 'Sonstiges', 'XS'],
  [/\b(e-?bike|fahrrad|mountainbike|rennrad|kinderrad|laufband|ergometer|crosstrainer|hantel|kinderwagen)/, 'Fahrrad & Sport', 'M'],
  [/\b(karton|kartons|kisten|umzugskarton)/, 'Kartons & Kisten', 'S'],
];
/** Kategorie und Größe aus einer Bezeichnung vorschlagen (Suchfeld der Startseite) */
export function textGuess(text: string) {
  const low = text.toLowerCase(), hit = GUESS.find(([re]) => re.test(low));
  return hit ? { category: hit[1], size: hit[2] } : null;
}
/** Vorschlag aus dem Anzeigen-Link: nur aus der Adresse selbst (Titel im Pfad), die Anzeige wird NICHT abgerufen */
export function adGuess(raw: string): { site: string; title: string | null; category: string | null; size: 'XS' | 'S' | 'M' | 'L' | null } | null {
  const site = adSiteName(raw); if (!site) return null;
  let path = '';
  try { path = decodeURIComponent(new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`).pathname); } catch { return { site, title: null, category: null, size: null }; }
  const parts = path.split('/').filter(Boolean);
  // Kleinanzeigen: /s-anzeige/<titel>/<id>-… · eBay: /itm/<titel>/<id> · Vinted: /items/<id>-<titel> · markt.de: …/<titel>/a/<id>
  let slug = '';
  const at = (k: string) => { const i = parts.indexOf(k); return i >= 0 ? parts[i + 1] ?? '' : ''; };
  if (site === 'Kleinanzeigen') slug = at('s-anzeige');
  else if (site === 'eBay') slug = at('itm');
  else if (site === 'Vinted') slug = at('items').replace(/^\d+-?/, '');
  else if (site === 'markt.de') slug = parts.find(x => /[a-z]-[a-z]/i.test(x) && !/^\d+$/.test(x)) ?? '';
  const words = /^\d+$/.test(slug) ? '' : slug.replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const title = words.length >= 3 ? (words[0].toUpperCase() + words.slice(1)).slice(0, 80) : null;
  const low = (words || '').toLowerCase();
  const hit = low ? GUESS.find(([re]) => re.test(low)) : undefined;
  return { site, title, category: hit?.[1] ?? null, size: hit?.[2] ?? null };
}

/** Begrüßung nach Uhrzeit in Darmstadt: Guten Morgen (5–11), Guten Tag (11–18), Guten Abend (18–23), nachts „Hallo“ */
export function greeting(ts: number, name?: string | null) {
  const h = Number(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).formatToParts(ts).find(x => x.type === 'hour')?.value ?? 12);
  const g = h >= 5 && h < 11 ? 'Guten Morgen' : h >= 11 && h < 18 ? 'Guten Tag' : h >= 18 && h < 23 ? 'Guten Abend' : 'Hallo';
  return name ? `${g}, ${name}!` : `${g}!`;
}

/** Marktplatz mit BringMove-Zahlung: Käufer-Servicegebühr 5 %, mindestens 0,50 € (gleiche Regel wie backend/src/pricing.ts) */
export const marketFee = (price: number) => (price <= 0 ? 0 : Math.max(50, Math.round(price * 100 * 0.05)) / 100);

/* Kontaktdaten in Chat-Nachrichten (gleiche Muster wie backend/src/contact.ts – bei Änderungen beide anpassen).
 * Nur ein Hinweis vor Kauf/Buchung, nichts wird blockiert. */
const CONTACT_PATTERNS: [RegExp, string][] = [
  [/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/i, 'IBAN'],
  [/(\+|00)\d[\d\s/-]{7,}\d|\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}\b/, 'Telefonnummer'],
  [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'E-Mail-Adresse'],
  [/(whats ?app|telegram|signal|paypal ?(freunde|friends)|western union)/i, 'Kontakt oder Zahlung außerhalb von BringMove'],
];
export function contactHint(text: string): string[] {
  const found: string[] = []; let rest = text;
  for (const [re, label] of CONTACT_PATTERNS) {
    if (!re.test(rest)) continue;
    found.push(label);
    if (label === 'IBAN') rest = rest.replace(new RegExp(re.source, 'gi'), ' ');
  }
  return found;
}
export const CONTACT_WARNING = 'Bleib für deinen Schutz in BringMove: Wer dich aus der App lockt (Telefon, Messenger, Vorkasse per Überweisung oder PayPal Freunde), will oft betrügen. Bezahl am besten über BringMove oder bar bei Übergabe.';

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** „Aktiv seit März 2026“ */
export const monthYear = (ts: number) => { const d = new Date(ts); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
