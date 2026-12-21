/* Gebühren für die Anzeige (Backend /api/meta.fees, gerechnet wird nur im Backend: pricing.ts, payouts.ts).
 * Modell (Eigentümer 21.12.2026): Kunde zahlt Lieferpreis + 2 € Servicepauschale, vom Lieferpreis gehen 8 % Provision ab. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

type Meta = { fees?: { serviceFee: number; commissionPercent: number }; privateCap?: { perKm: number; min: number } | null };
export function useFees() {
  const q = useQuery({ queryKey: ['meta'], queryFn: () => get<Meta>('/meta'), staleTime: 3600_000 });
  return { serviceFee: q.data?.fees?.serviceFee ?? 2, commissionPercent: q.data?.fees?.commissionPercent ?? 8, privateCap: q.data?.privateCap ?? null };
}
/** Auszahlung des Kuriers zu seinem Preis (gerundet wie payouts.ts bookEarning) */
export const payoutFor = (price: number, percent: number) => { const fee = Math.round(price * percent) / 100; return { fee, net: Math.round((price - fee) * 100) / 100 }; };
