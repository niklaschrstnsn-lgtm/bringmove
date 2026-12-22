/* Gebühren für die Anzeige (Backend /api/meta.fees, gerechnet wird nur im Backend: pricing.ts, payouts.ts).
 * Modell (Eigentümer 21.12.2026): Der Auftraggeber zahlt Lieferpreis + Servicegebühr über BringMove, vom Lieferpreis
 * gehen 8 % Provision ab, Trinkgeld geht zu 100 % an den Kurier. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

/** Für feste Texte (Hilfe, Fragen) und bis /meta geladen ist – muss zu SERVICE_FEE_CENTS und PLATFORM_FEE_PERCENT im Backend passen */
export const SERVICE_FEE = 2.99;
export const SERVICE_FEE_TEXT = `${SERVICE_FEE.toFixed(2).replace('.', ',')} €`;
export const COMMISSION_PERCENT = 8;

/** Zahlungsmodell in einem Satz – überall derselbe Wortlaut (Kuriersicht) */
export const PAYMENT_MODEL = `Der Auftraggeber zahlt deinen Lieferpreis plus ${SERVICE_FEE_TEXT} Servicegebühr beim Buchen über BringMove. ${COMMISSION_PERCENT} % Provision vom Lieferpreis gehen an BringMove, der Rest wird nach Bestätigung durch den Übergabe-PIN für dich freigegeben. Trinkgeld geht zu 100 % an dich.`;
/** Was bei Kurieren geprüft wird – statt pauschal „geprüfte Kuriere“ */
export const CHECKED_TEXT = 'Geprüft werden bei Kurieren Ausweis und Live-Selfie, bei Lieferungen mit dem Auto auch Führerschein und Fahrzeugdaten. Versicherung und Steuern verantwortet jeder Kurier selbst.';

export function useFees() {
  const q = useQuery({ queryKey: ['meta'], queryFn: () => get<{ fees?: { serviceFee: number; commissionPercent?: number } }>('/meta'), staleTime: 3600_000 });
  return { serviceFee: q.data?.fees?.serviceFee ?? SERVICE_FEE, commissionPercent: q.data?.fees?.commissionPercent ?? COMMISSION_PERCENT };
}
/** Provision und Auszahlung zu einem Lieferpreis, auf Cent gerundet wie im Backend */
export function payoutFor(price: number, percent: number) {
  const cents = Math.round(price * 100), fee = Math.round(cents * percent / 100);
  return { fee: fee / 100, net: (cents - fee) / 100 };
}
