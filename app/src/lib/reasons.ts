/* Gründe beim Stornieren und Punkte beim Bewerten. Schlüssel wie in backend/src/cancelreasons.ts */
import type { Order } from './api';

type Reason = { key: string; label: string };
const R = {
  solved: { key: 'solved', label: 'Anders gelöst' }, date: { key: 'date', label: 'Termin passt nicht mehr' }, price: { key: 'price', label: 'Preise zu hoch' },
  noOffer: { key: 'no_offer', label: 'Keine passenden Angebote' }, wrong: { key: 'wrong', label: 'Angaben waren falsch' },
  seller: { key: 'seller', label: 'Verkäufer hat abgesagt' }, noContact: { key: 'no_contact', label: 'Kurier meldet sich nicht' }, other: { key: 'other', label: 'Sonstiges' },
} satisfies Record<string, Reason>;
/** Kunde: offene Anfrage, wartende Direktbuchung oder gebuchter Auftrag */
export const customerReasons = (o: Order): Reason[] => o.status !== 'open' ? [R.seller, R.date, R.solved, R.noContact, R.other]
  : o.direct?.waiting ? [R.solved, R.date, R.noContact, R.wrong, R.other]
  : [R.solved, R.date, R.price, R.noOffer, R.wrong, R.other];
export const DRIVER_REASONS: Reason[] = [
  { key: 'vehicle', label: 'Fahrzeug defekt' }, { key: 'personal', label: 'Persönlicher Grund' }, { key: 'item', label: 'Gegenstand passt nicht' },
  { key: 'date', label: 'Termin nicht zu schaffen' }, { key: 'other', label: 'Sonstiges' },
];

/** Bewertung: ab 4 Sternen Lob, bis 3 Sterne Kritik; stehen wie bisher vor dem Kommentar */
const TAGS = {
  driver: { good: ['Pünktlich', 'Sorgfältig', 'Freundlich', 'Gute Kommunikation'], bad: ['Unpünktlich', 'Nicht sorgfältig', 'Unfreundlich', 'Schlecht erreichbar'] },
  customer: { good: ['Freundlich', 'Gut vorbereitet', 'Gut erreichbar', 'Angaben stimmten'], bad: ['Unfreundlich', 'Nicht vorbereitet', 'Schlecht erreichbar', 'Angaben stimmten nicht'] },
};
export const ratingTags = (about: 'driver' | 'customer', stars: number) => !stars ? [] : TAGS[about][stars >= 4 ? 'good' : 'bad'];
