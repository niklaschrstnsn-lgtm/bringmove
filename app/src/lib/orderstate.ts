/* Ehrliche Zustände einer Anfrage an einer Stelle (Freigabe Eigentümer 31.12.2026, docs/KI_GESAMTVERMITTLUNG.md Schritt 4).
 * Wir unterscheiden immer: angefragt (Kuriere haben eine Meldung bekommen) · Angebot (ein Kurier hat zugesagt, zu seinem Preis) ·
 * gebucht (der Kunde hat ein Angebot gewählt). Vorher gibt es keinen „gefundenen“ Kurier. */
import type { Order } from './api';

export type StateTone = 'blue' | 'green' | 'orange' | 'grey';
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export function orderState(o: Pick<Order, 'status' | 'offerCount' | 'reopened'> & { reach?: number | null; times?: { setOff?: number | null } }): { label: string; tone: StateTone; text: string } {
  switch (o.status) {
    case 'open':
      if (o.offerCount) return { label: n(o.offerCount, 'Angebot', 'Angebote'), tone: 'green', text: `${n(o.offerCount, 'Kurier hat', 'Kuriere haben')} zugesagt, jeweils zu ihrem Preis. Gebucht ist erst, wenn du eins wählst.` };
      if (o.reach) return { label: `Bei ${n(o.reach, 'Kurier', 'Kurieren')} angefragt`, tone: 'blue', text: `Wir haben ${n(o.reach, 'Kurier', 'Kuriere')} mit passendem Fahrzeug angefragt. Zugesagt hat noch keiner.` };
      return { label: o.reopened ? 'Wieder offen' : 'Wartet auf Kuriere', tone: 'blue', text: 'Gerade ist kein passender Kurier gemeldet. Deine Anfrage bleibt sichtbar, auch für Kuriere, die später online gehen.' };
    case 'confirmed': return o.times?.setOff ? { label: 'Kurier auf dem Weg zur Abholung', tone: 'blue', text: '' } : { label: 'Gebucht', tone: 'green', text: '' };
    case 'at_pickup': return { label: 'Kurier am Abholort', tone: 'blue', text: '' };
    case 'in_transit': return { label: 'Unterwegs', tone: 'blue', text: '' };
    case 'at_dropoff': return { label: 'Kurier am Lieferort', tone: 'orange', text: '' };
    case 'delivered': return { label: 'Zugestellt', tone: 'green', text: '' };
    case 'cancelled': return { label: 'Storniert', tone: 'grey', text: '' };
    default: return { label: 'Abgelaufen', tone: 'grey', text: '' };
  }
}
