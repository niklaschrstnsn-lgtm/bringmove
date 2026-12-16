/*
 * Gemeinsamer Zustand des Prototyps: Bestellungen, Anfragen, Angebote der Anbieter, Anbieter-Profile.
 * Kundin, Geschäft, Fahrer und Dienstleister sehen denselben Vorgang – jede Aktion ist sofort in allen Perspektiven sichtbar.
 * Nur im Browser gespeichert (localStorage „bringmove.prototype.v1“), kein Backend, keine echten Konten oder Zahlungen.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Offer } from './ai/proposals';
import type { Slots } from './ai/intents';
import { OPEN_REQUESTS, type Listing, type OpenRequest } from './data/listings';
import { PROVIDERS, providerById, providerForShop, type Provider } from './data/providers';
import { productById, shopById } from './data/shops';
import type { ProtoIconName } from './components/ProtoIcon';

export type Who = 'shop' | 'driver' | 'provider' | 'seller';
export type Step = { key: string; who: Who; label: string; past: string; after: string[]; done?: number };
export type Order = {
  id: string; kind: Offer['kind']; title: string; icon: ProtoIconName; createdAt: number;
  intentId?: string; offer: Offer; address: string; slot: string; card?: string; recipient?: string; details: string[];
  steps: Step[];
};
export type ProviderOffer = { id: string; requestId: string; providerId: string; price: number; note: string; at: number; status: 'sent' | 'accepted' };
export type ProfileOverride = Partial<Pick<Provider, 'skills' | 'slots' | 'capacity' | 'radiusKm' | 'modes'>> & { online?: boolean };

type State = {
  orders: Order[]; requests: OpenRequest[]; offers: ProviderOffer[]; profiles: Record<string, ProfileOverride>;
  dismissed: string[]; listings: Listing[]; providerId: string;
};
const KEY = 'bringmove.prototype.v1';
const initial = (): State => ({ orders: [], requests: OPEN_REQUESTS, offers: [], profiles: {}, dismissed: [], listings: [], providerId: 'shp-blumenhaus' });

function load(): State {
  if (Platform.OS !== 'web') return initial();
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...initial(), ...JSON.parse(raw) }; } catch { /* privat-Modus */ }
  return initial();
}

/* ---------- Ablauf je Bestellart ---------- */
function stepsFor(o: Offer, flowers: boolean, now: number): Step[] {
  if (o.kind === 'shop') return [
    { key: 'shop_accept', who: 'shop', label: 'Auftrag annehmen', past: 'Geschäft hat bestätigt', after: [] },
    { key: 'driver_accept', who: 'driver', label: 'Lieferung annehmen', past: 'Fahrer hat bestätigt', after: [] },
    { key: 'ready', who: 'shop', label: flowers ? 'Strauß ist fertig' : 'Bestellung ist fertig', past: flowers ? 'Strauß ist gebunden' : 'Fertig zur Abholung', after: ['shop_accept'] },
    { key: 'pickup', who: 'driver', label: 'Abgeholt', past: 'Unterwegs', after: ['ready', 'driver_accept'] },
    { key: 'deliver', who: 'driver', label: 'Zugestellt', past: 'Zugestellt', after: ['pickup'] },
  ];
  if (o.kind === 'market') return [
    { key: 'seller_ok', who: 'seller', label: 'Verkauf bestätigen', past: 'Verkäufer hat bestätigt', after: [], done: now },
    { key: 'driver_accept', who: 'driver', label: 'Transport annehmen', past: 'Fahrer hat bestätigt', after: [] },
    { key: 'pickup', who: 'driver', label: 'Beim Verkäufer abgeholt', past: 'Unterwegs', after: ['driver_accept'] },
    { key: 'deliver', who: 'driver', label: 'Zugestellt', past: 'Zugestellt', after: ['pickup'] },
  ];
  if (o.kind === 'delivery') return [
    { key: 'driver_accept', who: 'driver', label: 'Auftrag annehmen', past: 'Fahrer hat bestätigt', after: [] },
    { key: 'pickup', who: 'driver', label: 'Abgeholt', past: 'Unterwegs', after: ['driver_accept'] },
    { key: 'deliver', who: 'driver', label: 'Zugestellt', past: 'Zugestellt', after: ['pickup'] },
  ];
  const s: Step[] = [{ key: 'provider_accept', who: 'provider', label: 'Termin bestätigen', past: 'Termin bestätigt', after: [] }];
  if (o.driverId) s.push({ key: 'driver_accept', who: 'driver', label: 'Transporter bestätigen', past: 'Transporter bestätigt', after: [] });
  s.push({ key: 'start', who: 'provider', label: 'Arbeit beginnen', past: 'Arbeit läuft', after: ['provider_accept'] });
  s.push({ key: 'finish', who: 'provider', label: 'Als erledigt melden', past: 'Erledigt', after: ['start'] });
  return s;
}

/** Welche Rolle hat ein Anbieter in einer Bestellung? */
export function roleIn(o: Order, providerId: string): Who | null {
  if (o.offer.shopId && providerForShop(o.offer.shopId)?.id === providerId) return 'shop';
  if (o.offer.driverId === providerId) return 'driver';
  if (o.offer.providerId === providerId) return 'provider';
  return null;
}
export const participantId = (o: Order, who: Who) => who === 'shop' ? providerForShop(o.offer.shopId)?.id : who === 'driver' ? o.offer.driverId : who === 'provider' ? o.offer.providerId : undefined;

export const isDone = (o: Order, key: string) => !!o.steps.find(s => s.key === key)?.done;
export function actionable(o: Order, s: Step) {
  if (s.done || !s.after.every(k => isDone(o, k))) return false;
  const mine = o.steps.filter(x => x.who === s.who);
  return mine.slice(0, mine.indexOf(s)).every(x => x.done);
}
export const nextFor = (o: Order, who: Who) => o.steps.find(s => s.who === who && actionable(o, s));
export const nextAny = (o: Order) => o.steps.find(s => s.who !== 'seller' && actionable(o, s));
export const finished = (o: Order) => o.steps.every(s => s.done);
export function customerStatus(o: Order) {
  if (finished(o)) return o.kind === 'service' ? 'Erledigt' : 'Zugestellt';
  const done = o.steps.filter(s => s.done).sort((a, b) => (a.done! - b.done!));
  return done.length ? done[done.length - 1].past : 'Bestellt – wartet auf Bestätigung';
}
/** Verdienst eines Beteiligten an einer Bestellung (Beispielrechnung: 10 % Vermittlungsprovision) */
export function earningFor(o: Order, who: Who) {
  const lines = o.offer.lines.filter(l => l.label !== 'Servicepauschale' && !l.label.startsWith('Käuferschutz'));
  const transport = lines.filter(l => /^(Lieferung|Fahrt|Transport)/.test(l.label));
  const sum = (ls: typeof lines) => ls.reduce((n, l) => n + l.amount, 0);
  const gross = who === 'driver' ? sum(transport) : who === 'shop' ? (lines[0]?.amount ?? 0) : sum(lines.filter(l => !transport.includes(l) && !l.label.startsWith('Transporter')));
  return Math.round(gross * 0.9 * 100) / 100;
}

/* ---------- Kontext ---------- */
type Ctx = State & {
  provider: Provider; providers: Provider[];
  setProvider: (id: string) => void;
  updateProfile: (id: string, patch: ProfileOverride) => void;
  placeOrder: (o: Offer, info: { intentId?: string; slots?: Slots; address?: string; slot?: string; card?: string; recipient?: string; details?: string[] }) => Order;
  advance: (orderId: string, key: string) => void;
  /** führt den nächsten offenen Schritt aus (egal welche Rolle) – für „Nächsten Schritt simulieren“ */
  simulateNext: (orderId: string) => void;
  postRequest: (r: Omit<OpenRequest, 'id' | 'createdMinAgo' | 'own'>) => OpenRequest;
  sendOffer: (requestId: string, providerId: string, price: number, note: string) => void;
  acceptProviderOffer: (offerId: string) => Order | null;
  dismiss: (requestId: string) => void;
  addListing: (l: Listing) => void;
  reset: () => void;
};
const ProtoCtx = createContext<Ctx>(null as any);
export const useProto = () => useContext(ProtoCtx);

let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;

export function PrototypeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load);
  useEffect(() => { if (Platform.OS === 'web') try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* voll */ } }, [state]);

  const providers = useMemo(() => PROVIDERS.map(p => ({ ...p, ...state.profiles[p.id] })), [state.profiles]);
  const provider = providers.find(p => p.id === state.providerId) ?? providers[0];

  const setProvider = useCallback((id: string) => setState(s => ({ ...s, providerId: id })), []);
  const updateProfile = useCallback((id: string, patch: ProfileOverride) => setState(s => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], ...patch } } })), []);

  const placeOrder = useCallback<Ctx['placeOrder']>((offer, info) => {
    const now = Date.now();
    const flowers = info.intentId === 'flowers' || /rosen|strau/i.test(offer.title);
    const prod = productById(offer.productId);
    const order: Order = {
      id: newId('o'), kind: offer.kind, title: offer.title, icon: prod?.icon ?? (offer.kind === 'service' ? 'wrench' : offer.kind === 'market' ? 'tag' : 'box'),
      createdAt: now, intentId: info.intentId, offer, address: info.address ?? info.slots?.address ?? 'Musterweg 12, 64283 Darmstadt',
      slot: info.slot ?? info.slots?.slot ?? offer.slot ?? 'So schnell wie möglich', card: info.card ?? (info.slots?.card && info.slots.card !== 'Ohne Grußkarte' ? info.slots.card : undefined),
      recipient: info.recipient ?? info.slots?.recipient, details: info.details ?? [], steps: stepsFor(offer, flowers, now),
    };
    setState(s => ({ ...s, orders: [order, ...s.orders] }));
    return order;
  }, []);

  const advance = useCallback((orderId: string, key: string) => setState(s => ({
    ...s, orders: s.orders.map(o => o.id !== orderId ? o : { ...o, steps: o.steps.map(st => st.key === key && actionable(o, st) ? { ...st, done: Date.now() } : st) }),
  })), []);
  const simulateNext = useCallback((orderId: string) => setState(s => ({
    ...s, orders: s.orders.map(o => { if (o.id !== orderId) return o; const n = nextAny(o); return n ? { ...o, steps: o.steps.map(st => st === n ? { ...st, done: Date.now() } : st) } : o; }),
  })), []);

  const postRequest = useCallback<Ctx['postRequest']>((r) => {
    const req: OpenRequest = { ...r, id: newId('r'), createdMinAgo: 0, own: true };
    setState(s => ({ ...s, requests: [req, ...s.requests] }));
    return req;
  }, []);
  const sendOffer = useCallback((requestId: string, providerId: string, price: number, note: string) => setState(s => ({
    ...s, offers: [...s.offers.filter(o => !(o.requestId === requestId && o.providerId === providerId)), { id: newId('po'), requestId, providerId, price, note, at: Date.now(), status: 'sent' }],
  })), []);
  const acceptProviderOffer = useCallback((offerId: string) => {
    const po = state.offers.find(o => o.id === offerId); const req = po && state.requests.find(r => r.id === po.requestId);
    const p = po && providerById(po.providerId);
    if (!po || !req || !p) return null;
    const isDriver = p.kind === 'driver';
    const offer: Offer = {
      id: `po-${po.id}`, kind: isDriver ? 'delivery' : 'service', title: req.title, subtitle: `${p.name} · ${p.title}`,
      lines: [{ label: isDriver ? 'Fahrt (Angebot des Fahrers)' : 'Angebot des Anbieters', amount: po.price }, { label: 'Servicepauschale', amount: 2 }],
      total: po.price + 2, etaMin: 0, rating: p.rating, badges: [], providerId: isDriver ? undefined : p.id, driverId: isDriver ? p.id : undefined, slot: req.slot,
    };
    const now = Date.now();
    const order: Order = { id: newId('o'), kind: offer.kind, title: req.title, icon: req.icon, createdAt: now, offer, address: 'Musterweg 12, 64283 Darmstadt', slot: req.slot, details: [req.text], steps: stepsFor(offer, false, now) };
    setState(s => ({ ...s, orders: [order, ...s.orders], requests: s.requests.filter(r => r.id !== req.id), offers: s.offers.map(o => o.id === po.id ? { ...o, status: 'accepted' } : o) }));
    return order;
  }, [state.offers, state.requests]);
  const dismiss = useCallback((requestId: string) => setState(s => ({ ...s, dismissed: [...s.dismissed, `${s.providerId}:${requestId}`] })), []);
  const addListing = useCallback((l: Listing) => setState(s => ({ ...s, listings: [l, ...s.listings] })), []);
  const reset = useCallback(() => setState(initial()), []);

  const value: Ctx = { ...state, provider, providers, setProvider, updateProfile, placeOrder, advance, simulateNext, postRequest, sendOffer, acceptProviderOffer, dismiss, addListing, reset };
  return <ProtoCtx.Provider value={value}>{children}</ProtoCtx.Provider>;
}

/** Bestellungen, an denen ein Anbieter beteiligt ist */
export const ordersOf = (orders: Order[], providerId: string) => orders.filter(o => roleIn(o, providerId));
export const shopName = (o: Order) => shopById(o.offer.shopId)?.name;
