/* „In deiner Nähe“ (Backend: nearby.ts): neue Inserate, Beiträge und Geschäfte nach festen Regeln */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { get, isDemo } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useMarketLive, useMarketPlace } from '@/lib/market';
import { useGroupsLive } from '@/lib/groups';

export type NearbyItem = { key: string; kind: 'item' | 'post' | 'shop'; id: string; title: string; text: string; image: string | null; label: string; from: string; where: string; at: number; km: number | null; reason: string; link: string };
export type NearbyPage = { place: string | null; more: boolean; items: NearbyItem[] };

/** Live entscheidet der Schalter in der Konsole (meta.nearby). Demo und Entwicklung: an, zum Nachstellen von „noch aus“: bringmove.preview.nearby = 0 */
export function useNearbyLive(): boolean {
  const { me } = useSession(), meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ nearby?: boolean }>('/meta'), staleTime: 3600_000 });
  if (!me || me.shopAccount) return false;
  if (!isDemo() && !__DEV__) return meta.data?.nearby === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.nearby') !== '0'; } catch { return true; }
}
/** Bereiche, die in der App ausgeblendet sind, sollen auch hier nicht auftauchen (in der Demo weiß der Server davon nichts) */
function useParams(sort: 'best' | 'new') {
  const { zip } = useMarketPlace(), market = useMarketLive(), groups = useGroupsLive();
  return `sort=${sort}${zip ? `&zip=${zip}` : ''}${market ? '' : '&market=0'}${groups ? '' : '&groups=0'}`;
}
export function useNearbyTop(n: number) {
  const on = useNearbyLive(), p = useParams('best');
  return useQuery({ queryKey: ['nearby', 'top', p], queryFn: () => get<NearbyPage>(`/nearby?${p}&n=${n}`), enabled: on, staleTime: 60_000 });
}
export function useNearby(sort: 'best' | 'new') {
  const on = useNearbyLive(), p = useParams(sort);
  return useInfiniteQuery({ queryKey: ['nearby', 'list', p], queryFn: ({ pageParam }) => get<NearbyPage>(`/nearby?${p}&from=${pageParam}`), initialPageParam: 0, getNextPageParam: (last, _all, from) => (last.more ? from + 20 : undefined), enabled: on, staleTime: 60_000 });
}
