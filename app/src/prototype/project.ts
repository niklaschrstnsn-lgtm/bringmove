/*
 * Projekte: ein Vorhaben der Kundin aus mehreren Teilen mit jeweils eigenem Vertrag (Marktstart „Kaufen – Liefern – Aufbauen“).
 * Kauf (Verkäufer) · Transport (Fahrer) · Aufbau (Monteur). Die Kundin wählt je Teil selbst ein Angebot und bestätigt am Ende
 * einmal ausdrücklich – intern bleiben es getrennte Zahlungsposten und Belege. Alles Beispieldaten, nichts wird bezahlt.
 */
import { SERVICE_FEE } from './config';
import { LISTINGS, type Listing } from './data/listings';
import { providerById, type Slot } from './data/providers';
import { capOf, type Capability } from './data/capabilities';
import type { Line } from './ai/proposals';
import type { Candidate, MatchRun, Need, PartKind } from './ai/network';

/** Angebot eines Anbieters; `late` = nach Ablauf der Antwortfrist eingegangen (trotzdem wählbar, gekennzeichnet) */
export type PartOffer = { id: string; providerId: string; price: number; note: string; at: number; simulated: boolean; late?: boolean };
/** Einladung. `wave` = Vermittlungsrunde (1 oder 2), `search` = wievielte Suche für diesen Teil, `due` = Antwortfrist,
 *  `day` = Kalendertag für das Tageslimit, `cand` = Prüfergebnis (Gründe, Preis nach eigener Preisregel).
 *  `closed` = nicht mehr benötigt (Teil weggelassen oder neue Suche). */
export type Invite = {
  providerId: string; wave: number; search: number; at: number; due: number; day: string;
  status: 'invited' | 'offered' | 'declined' | 'closed'; reason?: string; late?: boolean; text: string; cand: Candidate;
};
/** Protokoll für das Team (mit Namen und Gründen) – Kundinnen sehen nur die anonyme Zusammenfassung */
export type PartLog = { at: number; search: number; wave: number; text: string };
export type Part = {
  id: string; kind: PartKind; title: string;
  need?: Need;
  /** Prüfergebnis der letzten Runde; alle Runden in `rounds` */
  run?: MatchRun; rounds?: { search: number; wave: number; at: number; run: MatchRun }[];
  invites: Invite[]; offers: PartOffer[];
  /** aktuelle Suche, Runde und Frist */
  search?: number; wave?: number; due?: number;
  /** Suche ohne Angebot beendet (B1) · von der Kundin weggelassen · Entscheidung später */
  exhausted?: boolean; skipped?: boolean; later?: boolean;
  log?: PartLog[];
  /** Auswahl der Kundin (noch nicht verbindlich) */
  chosen?: string;
  /** nach der Buchung: Auftrag im gemeinsamen Ablauf */
  orderId?: string;
};
export type Project = {
  id: string; title: string; createdAt: number; listingId: string; address: string; toDistrict: string;
  floor: number; lift: boolean; day: string; selfPickup: boolean; withAssembly: boolean;
  parts: Part[]; bookedAt?: number;
  /** ausdrückliche Zustimmung der Kundin, dass passende Anbieter die Anfrage sehen (ohne sie keine Einladung) */
  consentAt?: number;
};
export type ProjectInput = { listingId: string; address: string; floor: number; lift: boolean; day: string; slot: Slot; assemblySlot: Slot; selfPickup: boolean; withAssembly: boolean };

export const listingOf = (pr: Project): Listing => LISTINGS.find(l => l.id === pr.listingId)!;
/** Käuferschutz 5 %, mind. 0,50 € – wie im bestehenden Marktplatz (nur bei Zahlung über BringMove) */
export const buyerFee = (price: number) => (price > 0 ? Math.max(0.5, Math.round(price * 5) / 100) : 0);
/** ANNAHME – NICHT BESCHLOSSEN: Montage-Gebühr 12 % vom Monteurpreis. Nur für die interne Beispielrechnung
 * (Pilot-Kennzahlen, Einnahmen je Kategorie). Kundin und Monteur sehen „BringMove-Gebühr: noch nicht festgelegt“. */
export const ASSEMBLY_COMMISSION = 0.12;
/** Zeile für eine Gebühr, über die noch nicht entschieden ist – ohne Betrag */
export const FEE_OPEN: Line = { label: 'BringMove-Gebühr', amount: 0, open: 'noch nicht festgelegt' };

/** Bedarf für Transport und Aufbau aus den Projektangaben */
export function needsFor(input: ProjectInput, l: Listing, toDistrict: string): Need[] {
  const base = { from: { x: l.x, y: l.y }, to: { x: 0, y: 0 }, fromDistrict: l.district, toDistrict, size: l.size, floor: input.floor, lift: input.lift, day: input.day };
  const out: Need[] = [];
  if (!input.selfPickup) out.push({ ...base, kind: 'transport', title: `${l.title} (zerlegt)`, hours: 1, slot: input.slot });
  if (input.withAssembly) out.push({ ...base, kind: 'assembly', title: l.title, hours: 2.5, slot: input.assemblySlot });
  return out;
}

/** Positionen, die die Kundin für einen Teil sieht (weggelassene Teile: keine) */
export function partLines(pr: Project, part: Part): Line[] {
  if (part.skipped) return [];
  if (part.kind === 'purchase') {
    const l = listingOf(pr); const fee = buyerFee(l.price);
    return [{ label: `${l.title} (${l.seller})`, amount: l.price }, ...(fee ? [{ label: 'Käuferschutz & Service (5 %)', amount: fee }] : [])];
  }
  const o = part.offers.find(x => x.id === part.chosen);
  if (!o) return [];
  const name = providerById(o.providerId)?.name ?? 'Anbieter';
  if (part.kind === 'transport') return [{ label: `Transport (${name})`, amount: o.price }, { label: 'Servicepauschale', amount: SERVICE_FEE }];
  return [{ label: `Aufbau (${name})`, amount: o.price, note: 'Preis des Monteurs' }, FEE_OPEN];
}
export const partTotal = (pr: Project, part: Part) => Math.round(partLines(pr, part).reduce((n, l) => n + l.amount, 0) * 100) / 100;
export const projectTotal = (pr: Project) => Math.round(pr.parts.reduce((n, p) => n + partTotal(pr, p), 0) * 100) / 100;

/** Plattform-Umsatz je Teil (Beispielrechnung nach den Regeln oben) */
export function platformRevenue(pr: Project, part: Part) {
  if (part.skipped) return 0;
  if (part.kind === 'purchase') return buyerFee(listingOf(pr).price);
  const o = part.offers.find(x => x.id === part.chosen); if (!o) return 0;
  return Math.round((part.kind === 'transport' ? o.price * 0.1 + SERVICE_FEE : o.price * ASSEMBLY_COMMISSION) * 100) / 100;
}

export const PART_LABEL: Record<PartKind, string> = { purchase: 'Kauf', transport: 'Transport', assembly: 'Aufbau' };
export const PART_ICON: Record<PartKind, 'tag' | 'truck' | 'wrench'> = { purchase: 'tag', transport: 'truck', assembly: 'wrench' };
export const PARTNER_LABEL: Record<PartKind, string> = { purchase: 'Verkäufer', transport: 'Fahrer', assembly: 'Monteur' };
/** Teile, die gebucht werden (weggelassene zählen nicht) */
export const activeParts = (pr: Project) => pr.parts.filter(p => !p.skipped);
export const readyToBook = (pr: Project) => pr.parts.every(p => p.kind === 'purchase' || p.skipped || !!p.chosen);
/** B1: Suche ohne Angebot beendet – die Kundin entscheidet */
export const needsDecision = (pt: Part) => pt.kind !== 'purchase' && !pt.skipped && !!pt.exhausted && !pt.offers.length;

/** Capability mit Änderungen aus dem Anbieterbereich */
export const capWith = (overrides: Record<string, Partial<Capability>>) => (id: string): Capability | undefined => {
  const c = capOf(id); if (!c) return undefined;
  const o = overrides[id]; if (!o) return c;
  return { ...c, ...o, prefs: { ...c.prefs, ...o.prefs }, price: (o.price ?? c.price) as Capability['price'] };
};

/*
 * Datenschutz-Versprechen der Zustimmung „Anbieter dürfen meine Anfrage sehen“ – eine Quelle für Anzeige UND Tests:
 * Was Anbieter vor der Buchung sehen, entsteht ausschließlich über providerView(); e2e/tests/prototype prüft,
 * dass darin nichts aus NOT_SHARED_INFO vorkommt (Name, Straße, Hausnummer, PLZ, Telefon, E-Mail, Budget).
 */
export const SHARED_INFO = [
  'was transportiert oder aufgebaut wird (Artikel)',
  'nur die Stadtteile von Abholung und Ziel',
  'Tag und Zeitfenster',
  'Stockwerk und ob es einen Aufzug gibt',
  'beim Aufbau die geschätzte Dauer',
];
export const NOT_SHARED_INFO = ['deinen Namen', 'Straße, Hausnummer und Postleitzahl', 'Telefonnummer und E-Mail', 'dein Budget'];
export const SHARE_RULES = 'Höchstens 3 passende, geprüfte Anbieter je Runde, höchstens 2 Runden. Unverbindlich – niemand wird verpflichtet, du wählst selbst. Die genaue Adresse bekommt nur, wen du buchst, und erst nach der Buchung. Im Prototyp sind alle Anbieter simuliert.';

/** Alles, was ein eingeladener Anbieter vor der Buchung zu sehen bekommt */
export function providerView(pr: Project, pt: Part, iv: Invite) {
  return { title: listingOf(pr).title, kind: PART_LABEL[pt.kind], text: iv.text, reasons: iv.cand.reasons, price: iv.cand.price, priceNote: iv.cand.priceNote, due: iv.due, wave: iv.wave };
}
