/* Preise: Fahrerpreis vs. Kundenpreis
 *
 * Fahrer/Unternehmen nennen ihren Preis (offers.price_cents, listings.price_cents, orders.price_cents).
 * Kunden sehen und zahlen überall den Endpreis = Fahrerpreis + Servicepauschale (Entscheidung Eigentümer,
 * 01.12.2026: immer 2,00 €). Die Pauschale wird nicht gesondert beworben, steht aber auf dem Kundenbeleg
 * („inkl. Servicepauschale“). Die Vermittlungsprovision (Standard 8 %, je Auftrag in orders.fee_percent festgeschrieben) wird vom Kurierpreis berechnet.
 * Bei Bestätigung wird die Pauschale im Auftrag festgeschrieben (orders.service_cents), damit spätere
 * Änderungen der Einstellung bestehende Aufträge nicht verändern. Alte Aufträge ohne Wert: 0 €.
 */
import { config } from './config.ts';

export const serviceCents = () => config.serviceFeeCents;
/** Höchstpreis (Kurierpreis in Cent) für Kuriere ohne Gewerbe bei einer Strecke von km; null = kein Deckel */
export function privateCapCents(km: number | null): number | null {
  if (!config.privatePriceCap) return null;
  const raw = Math.round(Math.max(km ?? 0, 1) * config.privateCapCentsPerKm / 50) * 50; // auf 0,50 € gerundet
  return Math.max(config.privateCapMinCents, raw);
}
/** Endpreis für den Kunden zu einem Fahrerpreis (vor der Bestätigung: aktuelle Pauschale) */
// Nachbarschaftshilfe (Lieferpreis 0 €): keine Servicepauschale, keine Zahlung – nur freiwilliges Trinkgeld
export const customerCents = (driverCents: number) => (driverCents <= 0 ? 0 : driverCents + serviceCents());
/** Servicepauschale, die bei Bestätigung zu einem Lieferpreis festgeschrieben wird */
export const serviceCentsFor = (driverCents: number) => (driverCents <= 0 ? 0 : serviceCents());
/** Endpreis eines bestätigten Auftrags (festgeschriebene Pauschale) */
export const orderCustomerCents = (o: { price_cents?: number | null; service_cents?: number | null }) =>
  o.price_cents == null ? null : o.price_cents + (o.service_cents ?? 0);

/* Marktplatz mit BringMove-Zahlung (Entscheidung 06.12.2026): Käufer zahlt 5 % Servicegebühr, mindestens 0,50 €,
 * der Verkäufer erhält den vollen Preis. Private Zahlung: keine Gebühr. Die Gebühr wird beim Kauf festgeschrieben. */
export const MARKET_FEE_PERCENT = 5;
export const MARKET_FEE_MIN_CENTS = 50;
export const marketFeeCents = (priceCents: number) => (priceCents <= 0 ? 0 : Math.max(MARKET_FEE_MIN_CENTS, Math.round((priceCents * MARKET_FEE_PERCENT) / 100)));
