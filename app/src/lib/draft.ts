import { post, uploadPhoto, type Order } from './api';
import { addDays, isoDate } from './format';
import { itemsTitle, largestSize, type ItemIn } from '@/components/Items';
import { effectiveNeed, type VehicleNeed } from '@/components/VehicleNeed';
import { expressOpenNow } from '@/components/Express';
import { detailsBody, type Details } from '@/components/RequestDetails';

export type Photo = { id?: string; url: string; local?: string };
export type Req = { title: string; category: string; size: string; value: string; photos: Photo[]; pickupStreet: string; pickupZip: string; sellerName: string; sellerPhone: string;
  /** Verkäufer möchte keine Handynummer angeben → Kunde gibt den Abholcode selbst weiter */
  noSellerPhone?: boolean; dropStreet: string; dropZip: string; notes: string; day: string; slot: string;
  helpers?: number; pickupFloor?: number; pickupElevator?: boolean; dropFloor?: number; dropElevator?: boolean;
  /** Gewichtseinschätzung (light/medium/heavy/unknown) und Link zur Verkaufsanzeige */
  weight?: string; adUrl?: string;
  /** Montage-Service: none/disassemble/assemble/both (nur Möbel) */
  assembly?: string;
  /** Mehrere Gegenstände: Liste statt Bezeichnung/Größe (Titel und Größe ergeben sich daraus) */
  multi?: boolean; items?: ItemIn[];
  /** Fahrzeug auswählen: Mindeststufe (fehlt/„any“ = passend) */
  vehicleNeed?: VehicleNeed;
  /** Sofort-Transport: Abholung und Lieferung in den nächsten 2 Stunden */
  express?: boolean;
  /** Geschäfte → Kunden: Lieferung an einen Empfänger (nur freigegebene Händler), Empfänger bekommt eine E-Mail */
  toCustomer?: boolean; recipientName?: string; recipientEmail?: string;
  /** Anfrage verfeinern: Art, Haken, Übergabeort, Zugangshinweise, Ansprechpartner (alles freiwillig) */
  details?: Details;
  /** Gewählte Kachel in Schritt 1 (nur Anzeige, geht nicht an den Server) */
  kind?: 'einzeln' | 'moebel' | 'mehrere' | 'waren';
  /** Unklare Bezeichnung („Messer“): der bestätigte Satz (lib/regeln.ts). Ändert sich die Frage, zählt er nicht mehr */
  itemOk?: string;
  /** Entfallen (23.12.2026): steht nur noch in älteren Entwürfen auf dem Gerät und wird nicht mehr gesendet */
  wishPrice?: string;
  /** Direktbuchung über ein Fahrer-Angebot (Festpreis) */
  listingId?: string;
  /** Transport zu einem Marktplatz-Kauf: Gegenstand und Abholung kommen vom Server aus dem Kauf */
  purchaseId?: string };
export const DAYS = ['Heute', 'Morgen', 'Übermorgen'];
export const dayToDate = (d: string) => addDays(isoDate(), Math.max(0, DAYS.indexOf(d)));

/** Wandelt den Entwurf in den API-Body um (lädt lokale Fotos vorher hoch) */
/** extra: z. B. { withdrawalConsent: true } bei Direktbuchung (Zustimmung wird nicht im Entwurf gespeichert) */
export async function publishDraft(r: Req, extra: Record<string, unknown> = {}): Promise<Order> {
  const photoIds: string[] = [];
  for (const p of r.photos ?? []) photoIds.push(p.id ?? (await uploadPhoto(p.local ?? p.url)).id);
  const { noSellerPhone, wishPrice: _wish, multi, items, vehicleNeed, express, toCustomer, recipientName, recipientEmail, details, kind: _kind, itemOk, ...rest } = r;
  const det = detailsBody(details, r.category);
  // Mehrere Gegenstände: Liste mitschicken, Titel/Größe wie im Backend daraus ableiten
  const list = multi && items?.length ? { items: items.map(i => ({ ...i, name: i.name.trim() })), title: itemsTitle(items), size: largestSize(items) } : {};
  // Fahrzeugstufe nur, wenn sie zur Größe noch passt (Festpreis-Buchungen haben keine)
  const need = r.listingId ? 'any' : effectiveNeed(vehicleNeed, multi && items?.length ? largestSize(items) : r.size, multi ? items : null);
  return post<Order>('/orders', { ...rest, ...list, ...(itemOk ? { itemOk: true } : {}), ...(need !== 'any' ? { vehicleNeed: need } : {}), ...(express && !r.listingId && expressOpenNow() ? { express: true } : {}), ...(det ? { details: det } : {}), ...(toCustomer && !r.listingId ? { recipient: { name: (recipientName ?? '').trim(), email: (recipientEmail ?? '').trim() } } : {}), weight: r.weight ?? 'unknown', sellerPhone: noSellerPhone ? '' : r.sellerPhone, value: String(r.value).replace(',', '.'), date: dayToDate(r.day), photoIds, ...extra });
}
