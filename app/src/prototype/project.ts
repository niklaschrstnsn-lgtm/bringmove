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
import type { MatchRun, Need, PartKind } from './ai/network';

export type PartOffer = { id: string; providerId: string; price: number; note: string; at: number; simulated: boolean };
export type Invite = { providerId: string; wave: number; at: number; status: 'invited' | 'offered' | 'declined'; reason?: string; text: string };
export type Part = {
  id: string; kind: PartKind; title: string;
  need?: Need; run?: MatchRun; invites: Invite[]; offers: PartOffer[];
  /** Auswahl der Kundin (noch nicht verbindlich) */
  chosen?: string;
  /** nach der Buchung: Auftrag im gemeinsamen Ablauf */
  orderId?: string;
};
export type Project = {
  id: string; title: string; createdAt: number; listingId: string; address: string; toDistrict: string;
  floor: number; lift: boolean; day: string; selfPickup: boolean; withAssembly: boolean;
  parts: Part[]; bookedAt?: number;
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

/** Positionen, die die Kundin für einen Teil sieht */
export function partLines(pr: Project, part: Part): Line[] {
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
  if (part.kind === 'purchase') return buyerFee(listingOf(pr).price);
  const o = part.offers.find(x => x.id === part.chosen); if (!o) return 0;
  return Math.round((part.kind === 'transport' ? o.price * 0.1 + SERVICE_FEE : o.price * ASSEMBLY_COMMISSION) * 100) / 100;
}

export const PART_LABEL: Record<PartKind, string> = { purchase: 'Kauf', transport: 'Transport', assembly: 'Aufbau' };
export const PART_ICON: Record<PartKind, 'tag' | 'truck' | 'wrench'> = { purchase: 'tag', transport: 'truck', assembly: 'wrench' };
export const PARTNER_LABEL: Record<PartKind, string> = { purchase: 'Verkäufer', transport: 'Fahrer', assembly: 'Monteur' };
export const readyToBook = (pr: Project) => pr.parts.every(p => p.kind === 'purchase' || !!p.chosen);

/** Capability mit Änderungen aus dem Anbieterbereich */
export const capWith = (overrides: Record<string, Partial<Capability>>) => (id: string): Capability | undefined => {
  const c = capOf(id); if (!c) return undefined;
  const o = overrides[id]; if (!o) return c;
  return { ...c, ...o, prefs: { ...c.prefs, ...o.prefs }, price: (o.price ?? c.price) as Capability['price'] };
};
