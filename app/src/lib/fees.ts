/* Gebühren für die Anzeige (Backend /api/meta.fees, gerechnet wird nur im Backend: pricing.ts, payouts.ts).
 * Stand Code: Kunde zahlt Kurierpreis + Servicepauschale, vom Kurierpreis geht die Vermittlungsprovision ab.
 * Das 8-%-Modell (Beschluss 17.12.2026) ist noch nicht umgestellt – dann ändern sich nur die Werte vom Server. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

type Meta = { fees?: { serviceFee: number; commissionPercent: number }; privateCap?: { perKm: number; min: number } | null };
export function useFees() {
  const q = useQuery({ queryKey: ['meta'], queryFn: () => get<Meta>('/meta'), staleTime: 3600_000 });
  return { serviceFee: q.data?.fees?.serviceFee ?? 2, commissionPercent: q.data?.fees?.commissionPercent ?? 10, privateCap: q.data?.privateCap ?? null };
}
/** Auszahlung des Kuriers zu seinem Preis (gerundet wie payouts.ts bookEarning) */
export const payoutFor = (price: number, percent: number) => { const fee = Math.round(price * percent) / 100; return { fee, net: Math.round((price - fee) * 100) / 100 }; };
