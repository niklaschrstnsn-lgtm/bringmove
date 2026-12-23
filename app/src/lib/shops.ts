/* Läden aus der Region (backend/src/shops.ts): Typen, Schalter und gemeinsame Abfragen.
 * Nur Vorschau: im Live-Betrieb aus (Server antwortet 404), sichtbar in der Demo und in der Entwicklung. */
import { useQuery } from '@tanstack/react-query';
import { get, isDemo } from './api';

export const shopsLive = () => isDemo() || __DEV__;

export type Hours = Record<string, { open: string; close: string } | null>;
export type ShopCard = {
  id: string; name: string; category: string; categoryLabel: string; city: string; zip: string; logoUrl: string | null; coverUrl: string | null;
  rating: { count: number; avg: number | null }; followers: number; openNow: boolean; products: number; km?: number;
};
export type Product = { id: string; title: string; description: string; price: number | null; imageUrl: string | null; imageId: string | null; available: boolean; at: number };
export type Review = { id: string; stars: number; comment: string; at: number; author: string; reply: string | null; replyAt: number | null };
export type Shop = ShopCard & {
  description: string; street: string; website: string; hours: Hours; owner: boolean; following: boolean; myReview: Review | null;
  catalog: Product[]; reviews: Review[]; maxProducts: number; status: 'active' | 'hidden';
};
export type ShopsMeta = { categories: Record<string, string>; days: string[]; maxProducts: number };

export const DAY_LABEL: Record<string, string> = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
export const useShopsMeta = () => useQuery({ queryKey: ['shops-meta'], queryFn: () => get<ShopsMeta>('/shops/meta'), staleTime: 3600_000 });
export const useMyShop = () => useQuery({ queryKey: ['my-shop'], queryFn: () => get<{ shop: Shop | null; stats: { followers: number; reviews: number } | null }>('/me/shop') });

/** „Mo–Fr 09:00–18:00“ statt sieben Zeilen, wenn die Tage gleich sind */
export function hoursLines(h: Hours): { days: string; time: string }[] {
  const keys = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
  const short: Record<string, string> = { mo: 'Mo', di: 'Di', mi: 'Mi', do: 'Do', fr: 'Fr', sa: 'Sa', so: 'So' };
  const out: { days: string; time: string }[] = [];
  let i = 0;
  while (i < keys.length) {
    const t = h[keys[i]] ? `${h[keys[i]]!.open}–${h[keys[i]]!.close}` : 'geschlossen';
    let j = i;
    while (j + 1 < keys.length && (h[keys[j + 1]] ? `${h[keys[j + 1]]!.open}–${h[keys[j + 1]]!.close}` : 'geschlossen') === t) j++;
    out.push({ days: i === j ? short[keys[i]] : `${short[keys[i]]}–${short[keys[j]]}`, time: t });
    i = j + 1;
  }
  return out;
}
