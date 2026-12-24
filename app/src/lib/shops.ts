/* Laden-Profile: Typen und gemeinsame Hilfen (Backend: shops.ts) */
import { Linking } from 'react-native';
import { isDemo, post, type BusinessInfo, type Me } from '@/lib/api';
import { queryClient } from '@/lib/session';

/** Läden vorerst nur Vorschau: sichtbar in Demo und Entwicklung, im Live-Betrieb nur für Konten, die der Server freigibt (me.shops; sonst 404).
 *  Gerätespeicher bringmove.preview.shops = 0 zeigt in der Demo den Live-Zustand mit „Bald“. */
export function shopsLive(): boolean {
  if (!isDemo() && !__DEV__) return queryClient.getQueryData<Me>(['me'])?.shops === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.shops') !== '0'; } catch { return true; }
}

export type Day = 'mo' | 'di' | 'mi' | 'do' | 'fr' | 'sa' | 'so';
export type Hours = Partial<Record<Day, [string, string][]>>;
export const DAYS: [Day, string][] = [['mo', 'Montag'], ['di', 'Dienstag'], ['mi', 'Mittwoch'], ['do', 'Donnerstag'], ['fr', 'Freitag'], ['sa', 'Samstag'], ['so', 'Sonntag']];
export type ShopCard = { id: string; name: string; category: string; categoryName: string; logo: string | null; cover: string | null; street: string | null; zip: string | null; city: string | null;
  open: { open: boolean; label: string } | null; rating: number | null; ratingCount: number; followers: number; articleCount: number; following: boolean; mine: boolean; km: number | null; branchCount: number };
export type ShopArticle = { id: string; name: string; description: string | null; price: number | null; group: string | null; image: string | null; imageId: string | null; available: boolean; paused: boolean };
export type ShopPost = { id: string; text: string; image: string | null; at: number };
export type ShopReview = { id: string; stars: number; comment: string | null; at: number; name: string; reply: string | null; replyAt: number | null; mine: boolean };
export type Branch = { id: string; name: string; street: string; zip: string; city: string; hours: Hours; open: { open: boolean; label: string } | null };
export type ShopOffer = { id: string; title: string; text: string | null; lastDay: string };
export type ShopRules = { holdDays: number; pickupNote: string | null; deliveryFrom: number | null };
export type Shop = ShopCard & { offers: ShopOffer[]; branches: Branch[]; rules: ShopRules; about: string | null; website: string | null; hours: Hours; delivery: boolean; published: boolean; articles: ShopArticle[]; posts: ShopPost[]; reviews: ShopReview[]; businessInfo: BusinessInfo | null };
export type ShopList = { categories: Record<string, string>; shops: ShopCard[]; ads: ShopAd[] };
export type ShopAd = { id: string; shop: ShopCard; article: { id: string; name: string; price: number | null; image: string | null } | null };
export type PlanId = 'free' | 'plus' | 'business';
export type Interval = 'month' | 'year';
export type Plan = { id: PlanId; name: string; text: string; features: string[]; /** Icon je Leistung, gleiche Reihenfolge */ icons?: string[]; month: number | null; year: number | null; saving: number | null };
/** transfer = Bezahlung per Überweisung, das Abo startet nach dem Geldeingang */
export type Plans = { bookable: boolean; test: boolean; transfer?: boolean; plans: Plan[] };
export type PlanOrder = { id: string; code: string; plan: PlanId; interval: Interval; label: string; amount: number; credit: number; at: number; dueAt: number; pay: { name: string; iban: string } };
export type PlanInvoice = { number: string; at: number; paidAt: number; code: string; label: string; from: number; to: number; amount: number; credit: number; net: number; vat: number; vatRate: number; note: string | null; seller: { name: string; address: string; taxId: string }; buyer: { name: string; address: string } };
export type PlanQuote = { plan: PlanId; interval: Interval; price: number; kind: 'now' | 'later' | 'keep'; credit: number; amount: number; startsAt: number; endsAt: number };
export type Subscription = { plan: PlanId; name: string; interval: Interval | 'grant' | null; endsAt: number | null; cancelled: boolean; next: { plan: PlanId; name: string; interval: Interval } | null;
  /** Per Überweisung: endet von selbst, extend = jetzt verlängerbar */ transfer?: boolean; extend?: boolean; order?: PlanOrder | null; invoices?: { id: string; number: string; label: string; at: number; amount: number }[];
  payments: { id: string; label: string; amount: number; credit: number; test: boolean; from: number; to: number; at: number }[] };
export type Reservation = { id: string; code: string; status: 'open' | 'ready' | 'declined' | 'done' | 'cancelled' | 'expired'; label: string; article: string; price: number | null; qty: number; note: string | null; answer: string | null;
  holdUntil: number | null; at: number; shopId: string; shop: string; place: string; address: string | null; pickupNote: string | null; customer: string | null };
type Pair = { now: number; before: number };
export type ShopStats = { level: 'basic' | 'more' | 'full'; views: Pair; routes?: Pair; articles?: Pair; ads?: Pair; followers?: Pair; reservations?: Pair; picked?: Pair; top?: { name: string; n: number }[];
  branches?: { name: string; routes: number; reservations: number }[]; months?: { month: string; views: number; routes: number }[] };
export type ImportResult = { applied: boolean; added: number; updated: number; errors: { line: number; name: string; error: string }[] };
export type MyShop = { business: null | 'pending' | 'approved' | 'rejected'; businessName: string | null; categories: Record<string, string>; owner: boolean;
  limits: { articles: number; postsPer30Days: number; media: boolean; offers: number; staff: number; ads: number; branches: number; import: boolean; rules: boolean };
  visible: boolean; hiddenByTeam: boolean; postsLeft: number; logoId: string | null; coverId: string | null; logoUrl: string | null; coverUrl: string | null; deliveryWanted: boolean; shop: Shop | null;
  extras: { plan: Subscription; offers: ShopOffer[]; rules: ShopRules; branches: Branch[]; openReservations: number; ads: { left: number; days: number; until: number | null };
    staff: { id: string; name: string; active: boolean }[]; invites: { code: string; name: string }[] } | null };

/** Artikel nach Abteilung, ohne Abteilung zuletzt */
export function byGroup(list: ShopArticle[]): [string | null, ShopArticle[]][] {
  const m = new Map<string | null, ShopArticle[]>();
  for (const a of list) m.set(a.group, [...(m.get(a.group) ?? []), a]);
  return [...m.entries()];
}
export const hoursText = (r?: [string, string][]) => r?.length ? r.map(([a, b]) => `${a}–${b}`).join(' und ') : 'Geschlossen';
/** Gleiche Tage hintereinander in einer Zeile: „Montag bis Freitag“ */
export function hoursLines(h: Hours): { days: string; time: string }[] {
  const out: { from: string; to: string; time: string }[] = [];
  for (const [d, name] of DAYS) { const time = hoursText(h[d]), last = out[out.length - 1]; if (last?.time === time) last.to = name; else out.push({ from: name, to: name, time }); }
  return out.map(x => ({ days: x.from === x.to ? x.from : `${x.from} bis ${x.to}`, time: x.time }));
}
/** Route in Google Maps öffnen und für die Statistik des Ladens zählen (ohne Bezug zur Person) */
export const openRoute = (s: Pick<ShopCard, 'id' | 'street' | 'zip' | 'city'>, b?: Branch) => { const a = b ?? s; seen(s.id, 'route', b?.id);
  void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${a.street}, ${a.zip} ${a.city}`)}`); };
export const seen = (shop: string, kind: 'route' | 'article', ref?: string) => { post(`/shops/${shop}/seen`, { kind, ref }).catch(() => {}); };
/** Adresse des Laden-Profils, auch im QR-Code */
export const shopUrl = (id: string) => `https://bringmove.de/app/shops/${id}`;
/** „2026-12-28“ → „28.12.“ */
export const dayShort = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
