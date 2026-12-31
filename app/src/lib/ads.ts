/* Anzeigen von Geschäften auf Startseite und Community (Backend: bizads.ts) */
import { useQuery } from '@tanstack/react-query';
import { get, isDemo } from '@/lib/api';

export type AdPlace = 'home' | 'community' | 'market';
export type AdSize = 'small' | 'medium' | 'large';
export type AdSizeInfo = { id: AdSize; name: string; text: string; maxText: number; /** null = noch kein Preis */ price: number | null };
export type AdPlaceInfo = { id: AdPlace; name: string; text: string; days: number; sizes: AdSizeInfo[]; /** null = frei, 0 = noch nicht absehbar, sonst ab wann wieder frei */ fullUntil: number | null };
export type ShownAd = { id: string; size: AdSize; title: string; text: string; image: string | null; name: string; slug: string };
export type MyAd = {
  id: string; place: AdPlace; placeName: string; size: AdSize; sizeName: string; title: string; text: string; image: string | null; status: 'review' | 'accepted' | 'running' | 'ended' | 'rejected' | 'cancelled'; amount: number; at: number;
  startsAt: number | null; endsAt: number | null; reason: string | null; seen: number; taps: number; pay: { name: string; iban: string; code: string; dueAt: number } | null; invoice: string | null;
};
export type MyAds = { open: boolean; site: { name: string; slug: string; image: string | null; test: boolean } | null; places: AdPlaceInfo[]; ads: MyAd[] };

/** Live entscheidet der Schalter in der Konsole (meta.ads). Demo und Entwicklung: an, zum Nachstellen von „noch aus“: bringmove.preview.ads = 0 */
export function useAdsLive(): boolean {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ ads?: boolean }>('/meta'), staleTime: 3600_000 });
  if (!isDemo() && !__DEV__) return meta.data?.ads === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.ads') !== '0'; } catch { return true; }
}
