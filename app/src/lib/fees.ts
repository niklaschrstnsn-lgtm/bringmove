/* Gebühren für die Anzeige (Backend /api/meta.fees, gerechnet wird nur im Backend: pricing.ts, payouts.ts).
 * Modell (Eigentümer 21.12.2026): Der Auftraggeber zahlt Lieferpreis + Servicegebühr über BringMove, vom Lieferpreis
 * gehen 8 % Provision ab, Trinkgeld geht zu 100 % an den Kurier. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

/* Zurzeit bezahlen sich beide direkt (Eigentümer 24.12.2026, backend/src/directpay.ts): /api/meta.paymentMode = 'direct', keine Gebühren.
 * Mit 'platform' gilt wieder das Modell oben. Alle Bildschirme fragen dafür useFees().direct. */

/** Für feste Texte (Hilfe, Fragen) und bis /meta geladen ist – muss zu SERVICE_FEE_CENTS und PLATFORM_FEE_PERCENT im Backend passen */
export const SERVICE_FEE = 2.99;
export const SERVICE_FEE_TEXT = `${SERVICE_FEE.toFixed(2).replace('.', ',')} €`;
export const COMMISSION_PERCENT = 8;

/** Zahlungsmodell in einem Satz – überall derselbe Wortlaut (Kuriersicht) */
export const DIRECT_MODEL = 'Der Auftraggeber zahlt deinen Lieferpreis direkt an dich, zum Beispiel bar bei der Übergabe. Du behältst alles, BringMove zieht nichts ab. Lass dir das Geld geben, bevor du den Übergabe-Code eingibst.';
export const PLATFORM_MODEL = `Der Auftraggeber zahlt deinen Lieferpreis plus ${SERVICE_FEE_TEXT} Servicegebühr beim Buchen über BringMove. ${COMMISSION_PERCENT} % Provision vom Lieferpreis gehen an BringMove, der Rest wird nach Bestätigung durch den Übergabe-Code für dich freigegeben. Trinkgeld geht zu 100 % an dich.`;
/** Was bei Kurieren geprüft wird – statt pauschal „geprüfte Kuriere“ */
export const CHECKED_TEXT = 'Geprüft werden bei Kurieren Ausweis und Live-Selfie, bei Lieferungen mit dem Auto auch Fahrzeugdaten. Führerschein, Versicherung und Steuern verantwortet jeder Kurier selbst.';

export function useFees() {
  const q = useQuery({ queryKey: ['meta'], queryFn: () => get<{ paymentMode?: 'direct' | 'platform'; fees?: { serviceFee: number; commissionPercent?: number } }>('/meta'), staleTime: 3600_000 });
  const direct = q.data ? q.data.paymentMode === 'direct' : true;
  return { direct, model: direct ? DIRECT_MODEL : PLATFORM_MODEL, ...(direct ? { serviceFee: 0, commissionPercent: 0 } : { serviceFee: q.data?.fees?.serviceFee ?? SERVICE_FEE, commissionPercent: q.data?.fees?.commissionPercent ?? COMMISSION_PERCENT }) };
}
export type PayMethod = 'cash' | 'paypal' | 'transfer';
export const PAY_METHODS: Record<PayMethod, string> = { cash: 'Bar', paypal: 'PayPal', transfer: 'Überweisung' };
/** „Bar, PayPal oder Überweisung“ */
export const payMethodText = (m?: PayMethod[]) => { const l = (m?.length ? m : ['cash' as const]).map(k => PAY_METHODS[k]); return l.length > 1 ? `${l.slice(0, -1).join(', ')} oder ${l[l.length - 1]}` : l[0]; };
/** Provision und Auszahlung zu einem Lieferpreis, auf Cent gerundet wie im Backend */
export function payoutFor(price: number, percent: number) {
  const cents = Math.round(price * 100), fee = Math.round(cents * percent / 100);
  return { fee: fee / 100, net: (cents - fee) / 100 };
}
