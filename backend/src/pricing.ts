/* Preise im Transport – die eine Zahlungswahrheit (Eigentümer 21.12.2026, letzte Fassung)
 *
 *  - Kuriere/Unternehmen nennen ihren Lieferpreis (offers/listings/orders.price_cents) frei – ohne Mindest- oder Höchstpreis.
 *  - Der Auftraggeber zahlt Lieferpreis + feste Servicegebühr (Standard 2,99 €) in einer Zahlung über die Plattform.
 *  - Vom Lieferpreis geht die Vermittlungsprovision ab (Standard 8 %, trägt der Kurier); den Rest bekommt der Kurier.
 *  - Trinkgeld ist freiwillig und geht zu 100 % an den Kurier (tips.ts).
 * Gebühr und Provisionssatz werden bei der Bestätigung im Auftrag festgeschrieben (orders.service_cents, orders.fee_percent).
 */
import { config } from './config.ts';

export const serviceCents = () => config.serviceFeeCents;
/** Unverbindlicher Richtwert für die reinen Fahrtkosten einer Strecke in Cent (auf 0,50 € gerundet); null ohne Strecke */
export const costGuideCents = (km: number | null) => (km == null ? null : Math.max(50, Math.round(Math.max(km, 1) * config.costGuideCentsPerKm / 50) * 50));
/** Gesamtpreis für den Kunden zu einem Lieferpreis (vor der Bestätigung: aktuelle Gebühr) */
export const customerCents = (driverCents: number) => driverCents + serviceCents();
/** Gesamtpreis eines bestätigten Auftrags (festgeschriebene Gebühr) */
export const orderCustomerCents = (o: { price_cents?: number | null; service_cents?: number | null }) =>
  o.price_cents == null ? null : o.price_cents + (o.service_cents ?? 0);

/* Marktplatz mit BringMove-Zahlung (Entscheidung 06.12.2026): Käufer zahlt 5 % Servicegebühr, mindestens 0,50 €,
 * der Verkäufer erhält den vollen Preis. Private Zahlung: keine Gebühr. Die Gebühr wird beim Kauf festgeschrieben. */
export const MARKET_FEE_PERCENT = 5;
export const MARKET_FEE_MIN_CENTS = 50;
export const marketFeeCents = (priceCents: number) => (priceCents <= 0 ? 0 : Math.max(MARKET_FEE_MIN_CENTS, Math.round((priceCents * MARKET_FEE_PERCENT) / 100)));
