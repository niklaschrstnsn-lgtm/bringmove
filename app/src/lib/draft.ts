import { patch, post, uploadPhoto, type Order } from './api';
import { addDays, isoDate } from './format';
import type { Data } from './gespraech';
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
  /** Maße in cm (freiwillig, cargo.ts im Backend): nur Kuriere, in deren Auto es passt */
  dims?: { length?: string; width?: string; height?: string };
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
/** So weit im Voraus nimmt das Backend Termine an (backend/src/domain.ts slotAvailable) */
export const MAX_DAYS = 14;
const ISO = /^\d{4}-\d\d-\d\d$/;
/** Tag aus dem Formular: „Heute“, „Morgen“, „Übermorgen“ oder ein Datum aus dem Kalender (2026-12-31) */
export const isDay = (d?: string) => !!d && (DAYS.includes(d) || ISO.test(d));
export const isIsoDay = (d?: string) => !!d && ISO.test(d);
export const dayToDate = (d: string) => ISO.test(d) ? d : addDays(isoDate(), Math.max(0, DAYS.indexOf(d)));
export const dateToDay = (iso: string) => DAYS.find(d => dayToDate(d) === iso) ?? iso;
/** Mit Datum: „Morgen (26.12.)“ oder „Di, 29.12.“ */
export const dayText = (d: string) => { const iso = dayToDate(d), dm = `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  return DAYS.includes(dateToDay(iso)) ? `${dateToDay(iso)} (${dm})` : `${new Intl.DateTimeFormat('de-DE', { weekday: 'short' }).format(new Date(iso + 'T12:00:00')).replace('.', '')}, ${dm}`; };

/** Angaben aus einem Auftrag ins Formular: für „Ähnlichen Transport erneut anfragen“ und „Anfrage bearbeiten“ */
export function reqFromOrder(o: Order): Partial<Req> {
  const d = o.details;
  return { title: o.title, category: o.category, size: o.size, value: o.value != null ? String(o.value).replace('.', ',') : '', pickupStreet: o.pickup.street ?? '', pickupZip: o.pickup.zip,
    sellerName: o.pickup.sellerName ?? '', sellerPhone: o.pickup.sellerPhone ?? '', noSellerPhone: !o.pickup.sellerPhone, dropStreet: o.drop.street ?? '', dropZip: o.drop.zip, notes: o.notes, ...(o.carry ?? {}),
    weight: o.weight ?? undefined, adUrl: o.ad?.url ?? '', ...(o.dims ? { dims: { length: o.dims.length ? String(o.dims.length) : '', width: o.dims.width ? String(o.dims.width) : '', height: o.dims.height ? String(o.dims.height) : '' } } : {}), assembly: o.assembly?.kind, vehicleNeed: o.vehicleNeed?.level, kind: d?.pickupPlace?.key === 'shop' ? 'waren' : undefined,
    ...(d ? { details: { furnitureType: d.furnitureType ?? undefined, fragile: d.fragile, sensitive: d.sensitive, packed: d.packed, pickupPlace: d.pickupPlace?.key, dropPlace: d.dropPlace?.key, dropPlaceNote: d.dropPlace?.note ?? undefined,
      pickupAccess: d.pickupAccess ?? undefined, dropAccess: d.dropAccess ?? undefined, dropContactName: d.dropContact?.name, dropContactPhone: d.dropContact?.phone ?? undefined } } : {}),
    ...(o.items ? { multi: true, items: o.items.list.map(i => ({ name: i.name, quantity: i.quantity, size: i.size })) } : {}) };
}

/** Maße fürs Backend: leere Felder = 0, nichts eingetragen = null */
export function dimsBody(d: Req['dims']) {
  const v = (x?: string) => Math.round(Number(String(x ?? '').replace(',', '.')) || 0);
  const out = { length: v(d?.length), width: v(d?.width), height: v(d?.height) };
  return out.length || out.width || out.height ? out : null;
}
/** Wandelt den Entwurf in den API-Body um (lädt lokale Fotos vorher hoch) */
async function bodyOf(r: Req) {
  const photoIds: string[] = [];
  for (const p of r.photos ?? []) photoIds.push(p.id ?? (await uploadPhoto(p.local ?? p.url)).id);
  const { noSellerPhone, wishPrice: _wish, multi, items, vehicleNeed, express, toCustomer, recipientName, recipientEmail, details, kind: _kind, itemOk, dims: rawDims, ...rest } = r;
  const dims = multi ? null : dimsBody(rawDims);
  const det = detailsBody(details, r.category);
  // Mehrere Gegenstände: Liste mitschicken, Titel/Größe wie im Backend daraus ableiten
  const list = multi && items?.length ? { items: items.map(i => ({ ...i, name: i.name.trim() })), title: itemsTitle(items), size: largestSize(items) } : {};
  // Fahrzeugstufe nur, wenn sie zur Größe noch passt (Festpreis-Buchungen haben keine)
  const need = r.listingId ? 'any' : effectiveNeed(vehicleNeed, multi && items?.length ? largestSize(items) : r.size, multi ? items : null);
  return { ...rest, ...list, dims, ...(itemOk ? { itemOk: true } : {}), ...(need !== 'any' ? { vehicleNeed: need } : {}), ...(express && !r.listingId && expressOpenNow() ? { express: true } : {}), ...(det ? { details: det } : {}), ...(toCustomer && !r.listingId ? { recipient: { name: (recipientName ?? '').trim(), email: (recipientEmail ?? '').trim() } } : {}), weight: r.weight ?? 'unknown', sellerPhone: noSellerPhone ? '' : r.sellerPhone, value: String(r.value).replace(',', '.'), date: dayToDate(r.day), photoIds };
}
/** extra: z. B. { withdrawalConsent: true } bei Direktbuchung (Zustimmung wird nicht im Entwurf gespeichert) */
export const publishDraft = async (r: Req, extra: Record<string, unknown> = {}) => post<Order>('/orders', { ...(await bodyOf(r)), ...extra });
/** Offene Anfrage ändern (nur solange kein Angebot angenommen ist) */
export const saveRequest = async (id: string, r: Req) => patch<Order>(`/orders/${id}`, await bodyOf(r));

/** Angaben aus „Sprechen wie am Telefon“ (customer/sprechen.tsx) und dem KI-Assistenten (customer/ki.tsx) */
export const reqFromTalk = (d: Data): Partial<Req> => ({ title: d.title ?? '', itemOk: d.itemOk, size: d.size ?? '', assembly: d.assembly as Req['assembly'], helpers: d.helpers,
  pickupStreet: d.pickup.street ?? '', pickupZip: d.pickup.zip ?? '', pickupFloor: d.pickup.floor, pickupElevator: d.pickup.lift, sellerName: d.person ?? '', sellerPhone: d.phone ?? '', noSellerPhone: !d.phone,
  dropStreet: d.drop.street ?? '', dropZip: d.drop.zip ?? '', dropFloor: d.drop.floor, dropElevator: d.drop.lift, ...(d.day ? { day: dateToDay(d.day), slot: d.slot ?? '' } : {}) });
