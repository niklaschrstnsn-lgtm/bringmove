/* Gebühren für die Anzeige (Backend /api/meta.fees, gerechnet wird nur im Backend: pricing.ts).
 * Modell (Eigentümer 21.12.2026): Über BringMove läuft nur die Servicegebühr. Den Lieferpreis rechnen Auftraggeber und Kurier
 * direkt miteinander ab – keine Provision, keine Bankdaten der Kuriere. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

/** Servicegebühr für feste Texte (Hilfe, Fragen) und bis /meta geladen ist – muss zu SERVICE_FEE_CENTS im Backend passen */
export const SERVICE_FEE = 2.99;
export const SERVICE_FEE_TEXT = `${SERVICE_FEE.toFixed(2).replace('.', ',')} €`;

export function useFees() {
  const q = useQuery({ queryKey: ['meta'], queryFn: () => get<{ fees?: { serviceFee: number } }>('/meta'), staleTime: 3600_000 });
  return { serviceFee: q.data?.fees?.serviceFee ?? SERVICE_FEE };
}
