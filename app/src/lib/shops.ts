/* Laden-Profile: Typen und gemeinsame Hilfen (Backend: shops.ts) */
import { Linking } from 'react-native';
import { isDemo, type BusinessInfo } from '@/lib/api';

/** Läden vorerst aus: In der App steht nur „Bald“. Nur in der Demo bzw. Entwicklung einschaltbar
 *  (Gerätespeicher bringmove.preview.shops = 1) – im Live-Betrieb nie. */
export function shopsLive(): boolean {
  if (!isDemo() && !__DEV__) return false;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.shops') === '1'; } catch { return false; }
}

export type Day = 'mo' | 'di' | 'mi' | 'do' | 'fr' | 'sa' | 'so';
export type Hours = Partial<Record<Day, [string, string][]>>;
export const DAYS: [Day, string][] = [['mo', 'Montag'], ['di', 'Dienstag'], ['mi', 'Mittwoch'], ['do', 'Donnerstag'], ['fr', 'Freitag'], ['sa', 'Samstag'], ['so', 'Sonntag']];
export type ShopCard = { id: string; name: string; category: string; categoryName: string; logo: string | null; cover: string | null; street: string | null; zip: string | null; city: string | null;
  open: { open: boolean; label: string } | null; rating: number | null; ratingCount: number; followers: number; articleCount: number; following: boolean; mine: boolean; km: number | null };
export type ShopArticle = { id: string; name: string; description: string | null; price: number | null; group: string | null; image: string | null; imageId: string | null; available: boolean };
export type ShopPost = { id: string; text: string; image: string | null; at: number };
export type ShopReview = { id: string; stars: number; comment: string | null; at: number; name: string; reply: string | null; replyAt: number | null; mine: boolean };
export type Shop = ShopCard & { about: string | null; hours: Hours; delivery: boolean; published: boolean; articles: ShopArticle[]; posts: ShopPost[]; reviews: ShopReview[]; businessInfo: BusinessInfo | null };
export type ShopList = { categories: Record<string, string>; shops: ShopCard[] };
export type MyShop = { business: null | 'pending' | 'approved' | 'rejected'; businessName: string | null; categories: Record<string, string>; limits: { articles: number; postsPer30Days: number };
  visible: boolean; hiddenByTeam: boolean; postsLeft: number; logoId: string | null; coverId: string | null; deliveryWanted: boolean; shop: Shop | null };

/** Artikel nach Abteilung, ohne Abteilung zuletzt */
export function byGroup(list: ShopArticle[]): [string | null, ShopArticle[]][] {
  const m = new Map<string | null, ShopArticle[]>();
  for (const a of list) m.set(a.group, [...(m.get(a.group) ?? []), a]);
  return [...m.entries()];
}
export const hoursText = (r?: [string, string][]) => r?.length ? r.map(([a, b]) => `${a}–${b}`).join(' und ') : 'Geschlossen';
export const openRoute = (s: ShopCard) => { void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${s.street}, ${s.zip} ${s.city}`)}`); };
