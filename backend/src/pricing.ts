/* Preise im Transport (Eigentümer 21.12.2026: reine Vermittlung)
 *
 * Kuriere/Unternehmen nennen ihren Lieferpreis (offers.price_cents, listings.price_cents, orders.price_cents) frei – ohne Mindest-
 * oder Höchstpreis von BringMove. Den Lieferpreis zahlt der Auftraggeber DIREKT an den Kurier (bar, PayPal, Überweisung).
 * BringMove bekommt nur die Servicegebühr (Standard 2,00 €) bei der Buchung, keine Provision. Der Gesamtpreis
 * (Lieferpreis + Servicegebühr) wird immer genannt, mit Aufschlüsselung, wer was bekommt.
 * Bei Bestätigung werden Gebühr und Abrechnungsart im Auftrag festgeschrieben (orders.service_cents, orders.settlement).
 * Frühere Aufträge (settlement NULL): Gesamtbetrag über BringMove, Provision je Auftrag in orders.fee_percent.
 */
import { config } from './config.ts';

export const serviceCents = () => config.serviceFeeCents;
export const directMode = () => config.settlement === 'direct';
/** Lieferpreis wird direkt zwischen Auftraggeber und Kurier abgerechnet? */
export const isDirect = (o: { settlement?: string | null; price_cents?: number | null }) => (o.price_cents == null ? directMode() : o.settlement === 'direct');
/** Unverbindlicher Richtwert für die reinen Fahrtkosten einer Strecke in Cent (auf 0,50 € gerundet); null ohne Strecke */
export const costGuideCents = (km: number | null) => (km == null ? null : Math.max(50, Math.round(Math.max(km, 1) * config.costGuideCentsPerKm / 50) * 50));
/** Servicegebühr, die bei Bestätigung festgeschrieben wird (früheres Modell: keine Pauschale bei 0 €) */
export const serviceCentsFor = (driverCents: number) => (directMode() || driverCents > 0 ? serviceCents() : 0);
/** Gesamtpreis für den Kunden zu einem Lieferpreis (vor der Bestätigung: aktuelle Gebühr) */
export const customerCents = (driverCents: number) => driverCents + serviceCentsFor(driverCents);
/** Gesamtpreis eines bestätigten Auftrags (festgeschriebene Gebühr) */
export const orderCustomerCents = (o: { price_cents?: number | null; service_cents?: number | null }) =>
  o.price_cents == null ? null : o.price_cents + (o.service_cents ?? 0);

/* Marktplatz mit BringMove-Zahlung (Entscheidung 06.12.2026): Käufer zahlt 5 % Servicegebühr, mindestens 0,50 €,
 * der Verkäufer erhält den vollen Preis. Private Zahlung: keine Gebühr. Die Gebühr wird beim Kauf festgeschrieben. */
export const MARKET_FEE_PERCENT = 5;
export const MARKET_FEE_MIN_CENTS = 50;
export const marketFeeCents = (priceCents: number) => (priceCents <= 0 ? 0 : Math.max(MARKET_FEE_MIN_CENTS, Math.round((priceCents * MARKET_FEE_PERCENT) / 100)));
