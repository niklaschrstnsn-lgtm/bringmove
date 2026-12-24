/* Buchungssperre bis zum echten Start (backend/src/booking.ts): Ist sie an, können nur freigegebene Konten anfragen, anbieten und buchen. */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';
import { useSession } from './session';

/** Gäste: gilt für alle (/api/meta), angemeldet: für dieses Konto (/api/me). Ohne Angabe vom Server ist nichts gesperrt */
export function useBookingOpen(): boolean {
  const { token, me } = useSession();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ booking?: boolean }>('/meta'), staleTime: 3600_000 });
  return token && me ? me.booking !== false : meta.data?.booking !== false;
}
