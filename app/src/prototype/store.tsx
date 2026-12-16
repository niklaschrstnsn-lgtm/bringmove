/*
 * Gemeinsamer Zustand des Prototyps: Bestellungen, Anfragen, Angebote der Anbieter, Anbieter-Profile.
 * Kundin, Geschäft, Fahrer und Dienstleister sehen denselben Vorgang – jede Aktion ist sofort in allen Perspektiven sichtbar.
 * Nur im Browser gespeichert (localStorage „bringmove.prototype.v1“), kein Backend, keine echten Konten oder Zahlungen.
 * Speicherregeln (persist.ts): 7 Tage nach dem Anlegen automatisch gelöscht, ohne Hausnummern und Grußkartentexte.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Offer } from './ai/proposals';
import type { Slots } from './ai/intents';
import { OPEN_REQUESTS, type Listing, type OpenRequest } from './data/listings';
import { PROVIDERS, providerById, providerForShop, type Provider } from './data/providers';
import { productById, shopById } from './data/shops';
import { SERVICE_FEE } from './config';
import type { ProtoIconName } from './components/ProtoIcon';
import type { Capability } from './data/capabilities';
import { invitationText, matchNeed } from './ai/network';
import { capWith, listingOf, needsFor, type Project, type ProjectInput } from './project';
import { LISTINGS } from './data/listings';
import { forStorage, isExpired } from './persist';
import { resetConsent } from './ai/consent';

export type Who = 'shop' | 'driver' | 'provider' | 'seller';
export type Step = { key: string; who: Who; label: string; past: string; after: string[]; done?: number };
export type ChatMsg = { who: Who; name: string; text: string; at: number };
export type Order = {
  id: string; kind: Offer['kind']; title: string; icon: ProtoIconName; createdAt: number;
  intentId?: string; offer: Offer; address: string; slot: string; card?: string; recipient?: string; details: string[];
  steps: Step[];
  /** Nachrichten der (simulierten) Beteiligten an die Kundin */
  chat?: ChatMsg[];
  /** gehört zu einem Projekt; „start“ wartet ggf. auf einen Schritt eines anderen Auftrags (Aufbau erst nach Lieferung) */
  projectId?: string; waitFor?: { orderId: string; key: string };
  /** Provision vom Anbieterpreis (Standard 10 %) */
  commission?: number;
  /** Gebühr noch nicht festgelegt (Montage) – Verdienst wird ohne Abzug gezeigt */
  feeOpen?: boolean;
};
export type ProviderOffer = { id: string; requestId: string; providerId: string; price: number; note: string; at: number; status: 'sent' | 'accepted' };
export type ProfileOverride = Partial<Pick<Provider, 'skills' | 'slots' | 'capacity' | 'radiusKm' | 'modes'>> & { online?: boolean };

type State = {
  orders: Order[]; requests: OpenRequest[]; offers: ProviderOffer[]; profiles: Record<string, ProfileOverride>;
  dismissed: string[]; listings: Listing[]; providerId: string;
  projects: Project[]; caps: Record<string, Partial<Capability>>;
  /** Beteiligte (Laden, Fahrer, Verkäufer, Monteur) handeln automatisch */
  auto: boolean;
  /** Anlage der Demo-Daten – 7 Tage danach werden sie automatisch gelöscht */
  createdAt: number;
};
const KEY = 'bringmove.prototype.v1';
const initial = (): State => ({ orders: [], requests: OPEN_REQUESTS, offers: [], profiles: {}, dismissed: [], listings: [], providerId: 'shp-blumenhaus', projects: [], caps: {}, auto: true, createdAt: Date.now() });

function load(): State {
  if (Platform.OS !== 'web') return initial();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      if (!isExpired(saved.createdAt, Date.now())) return { ...initial(), ...saved };
      localStorage.removeItem(KEY); // Frist abgelaufen (oder alte Daten ohne Datum): automatisch gelöscht
    }
  } catch { /* privat-Modus */ }
  return initial();
}

/* ---------- Ablauf je Bestellart ---------- */
function stepsFor(o: Offer, flowers: boolean, now: number, confirmed = false): Step[] {
  if (o.kind === 'shop' && !o.driverId) return [
    { key: 'shop_accept', who: 'shop', label: 'Auftrag annehmen', past: 'Geschäft hat bestätigt', after: [] },
    { key: 'ready', who: 'shop', label: flowers ? 'Strauß ist fertig' : 'Bestellung ist fertig', past: 'Liegt zur Abholung bereit', after: ['shop_accept'] },
    { key: 'handover', who: 'shop', label: 'An Kundin übergeben', past: 'Abgeholt', after: ['ready'] },
  ];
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
    { key: 'driver_accept', who: 'driver', label: 'Auftrag annehmen', past: 'Fahrer hat bestätigt', after: [], done: confirmed ? now : undefined },
    { key: 'pickup', who: 'driver', label: 'Abgeholt', past: 'Unterwegs', after: ['driver_accept'] },
    { key: 'deliver', who: 'driver', label: 'Zugestellt', past: 'Zugestellt', after: ['pickup'] },
  ];
  const s: Step[] = [{ key: 'provider_accept', who: 'provider', label: 'Termin bestätigen', past: 'Termin bestätigt', after: [], done: confirmed ? now : undefined }];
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
/** Wartet der Schritt noch auf einen anderen Auftrag (z. B. Aufbau erst nach der Lieferung)? */
export const waitsForOther = (o: Order, s: Step, orders?: Order[]) => {
  if (!o.waitFor || s.key !== 'start' || !orders) return false;
  const other = orders.find(x => x.id === o.waitFor!.orderId);
  return !!other && !isDone(other, o.waitFor.key);
};
export function actionable(o: Order, s: Step, orders?: Order[]) {
  if (s.done || !s.after.every(k => isDone(o, k)) || waitsForOther(o, s, orders)) return false;
  const mine = o.steps.filter(x => x.who === s.who);
  return mine.slice(0, mine.indexOf(s)).every(x => x.done);
}
export const nextFor = (o: Order, who: Who, orders?: Order[]) => o.steps.find(s => s.who === who && actionable(o, s, orders));
export const nextAny = (o: Order, orders?: Order[]) => o.steps.find(s => s.who !== 'seller' && actionable(o, s, orders));
export const finished = (o: Order) => o.steps.every(s => s.done);
export function customerStatus(o: Order) {
  if (finished(o)) return o.kind === 'service' ? 'Erledigt' : o.kind === 'shop' && !o.offer.driverId ? 'Abgeholt' : 'Zugestellt';
  const done = o.steps.filter(s => s.done).sort((a, b) => (a.done! - b.done!));
  return done.length ? done[done.length - 1].past : 'Bestellt – wartet auf Bestätigung';
}
/** Verdienst eines Beteiligten an einer Bestellung (Beispielrechnung: 10 % Vermittlungsprovision) */
export function earningFor(o: Order, who: Who) {
  const lines = o.offer.lines.filter(l => l.label !== 'Servicepauschale' && !l.label.startsWith('Käuferschutz'));
  const transport = lines.filter(l => /^(Lieferung|Fahrt|Transport)/.test(l.label));
  const sum = (ls: typeof lines) => ls.reduce((n, l) => n + l.amount, 0);
  const gross = who === 'driver' ? sum(transport) : who === 'shop' ? (lines[0]?.amount ?? 0) : sum(lines.filter(l => !transport.includes(l) && !l.label.startsWith('Transporter')));
  return Math.round(gross * (o.feeOpen ? 1 : 1 - (o.commission ?? 0.1)) * 100) / 100;
}

/* ---------- Was die simulierten Beteiligten schreiben ---------- */
export function nameOf(o: Order, who: Who) {
  if (who === 'shop') return shopById(o.offer.shopId)?.name ?? 'Geschäft';
  if (who === 'seller') return LISTINGS.find(l => l.id === o.offer.listingId)?.seller ?? 'Verkäufer';
  return providerById(participantId(o, who))?.name ?? 'Anbieter';
}
function sayFor(o: Order, s: Step): string {
  const flowers = /rosen|strau|blume/i.test(o.title);
  const from = shopById(o.offer.shopId)?.name ?? (o.offer.listingId ? 'beim Verkäufer' : 'an der Abholadresse');
  switch (s.key) {
    case 'shop_accept': return o.offer.driverId ? `Danke für deine Bestellung! Wir legen sofort los${o.card ? ' und schreiben die Karte' : ''}.` : 'Danke! Wir legen deine Bestellung zurück und melden uns, sobald sie bereitliegt.';
    case 'driver_accept': return `Hallo, ich bin ${nameOf(o, 'driver')} und übernehme die Lieferung (${o.slot}). Ich melde mich, sobald ich ${o.offer.shopId ? `bei ${from}` : 'unterwegs'} bin.`;
    case 'ready': return o.offer.driverId ? (flowers ? 'Der Strauß ist gebunden und die Karte liegt bei. Wartet auf die Abholung.' : 'Fertig – wartet auf den Fahrer.') : `Liegt bereit! Du kannst bis ${shopById(o.offer.shopId)?.open ?? 'Ladenschluss'} vorbeikommen.`;
    case 'handover': return 'Danke fürs Abholen – viel Freude damit!';
    case 'pickup': return o.offer.shopId ? `Ich habe alles bei ${from} abgeholt und bin unterwegs.` : 'Abgeholt – ich bin auf dem Weg zu dir.';
    case 'deliver': return o.recipient ? 'Zugestellt! Die Empfängerin hat sich sehr gefreut.' : 'Zugestellt. Danke und einen schönen Tag!';
    case 'seller_ok': return 'Der Artikel ist für dich reserviert.';
    case 'provider_accept': return `Termin ${o.slot} passt, ich komme.`;
    case 'start': return 'Ich bin da und fange jetzt an.';
    case 'finish': return 'Fertig! Schau gern alles in Ruhe an.';
    default: return s.past;
  }
}
const doStep = (o: Order, st: Step): Order => ({ ...o, steps: o.steps.map(x => x === st ? { ...x, done: Date.now() } : x), chat: [...(o.chat ?? []), { who: st.who, name: nameOf(o, st.who), text: sayFor(o, st), at: Date.now() }] });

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
  setAuto: (v: boolean) => void;
  capFor: (id: string) => Capability | undefined;
  updateCap: (id: string, patch: Partial<Capability>) => void;
  createProject: (input: ProjectInput) => Project;
  answerInvite: (projectId: string, partId: string, providerId: string, offer: { price: number; note: string } | { decline: string }, simulated?: boolean) => void;
  chooseOffer: (projectId: string, partId: string, offerId: string) => void;
  bookProject: (projectId: string) => void;
};
const ProtoCtx = createContext<Ctx>(null as any);
export const useProto = () => useContext(ProtoCtx);

let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;

export function PrototypeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load);
  useEffect(() => { if (Platform.OS === 'web') try { localStorage.setItem(KEY, JSON.stringify(forStorage(state))); } catch { /* voll */ } }, [state]);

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
    ...s, orders: s.orders.map(o => { if (o.id !== orderId) return o; const st = o.steps.find(x => x.key === key); return st && actionable(o, st, s.orders) ? doStep(o, st) : o; }),
  })), []);
  const simulateNext = useCallback((orderId: string) => setState(s => ({
    ...s, orders: s.orders.map(o => { if (o.id !== orderId) return o; const n = nextAny(o, s.orders); return n ? doStep(o, n) : o; }),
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
  const reset = useCallback(() => { resetConsent(); setState(s => ({ ...initial(), auto: s.auto })); }, []);
  const setAuto = useCallback((v: boolean) => setState(s => ({ ...s, auto: v })), []);

  /* ---------- Projekte & gegenseitiges Matching ---------- */
  const capFor = useMemo(() => capWith(state.caps), [state.caps]);
  const updateCap = useCallback((id: string, patch: Partial<Capability>) => setState(s => ({ ...s, caps: { ...s.caps, [id]: { ...s.caps[id], ...patch, prefs: { ...(s.caps[id]?.prefs ?? {}), ...(patch.prefs ?? {}) } as Capability['prefs'] } } })), []);

  const createProject = useCallback((input: ProjectInput) => {
    const l = LISTINGS.find(x => x.id === input.listingId)!;
    const now = Date.now();
    const toDistrict = 'Innenstadt';
    const caps = capWith(state.caps);
    const load = (id: string) => state.orders.filter(o => !finished(o) && roleIn(o, id)).length;
    const bumped: Record<string, number> = {};
    const parts = needsFor(input, l, toDistrict).map((need, i) => {
      const run = matchNeed(need, providers, caps, load);
      const invites = run.invited.map(c => { bumped[c.providerId] = (bumped[c.providerId] ?? 0) + 1; return { providerId: c.providerId, wave: 1, at: now, status: 'invited' as const, text: invitationText(providerById(c.providerId)!, need, c) }; });
      return { id: `pt-${i + 1}`, kind: need.kind, title: need.kind === 'transport' ? 'Transport' : 'Aufbau', need, run, invites, offers: [] };
    });
    const pr: Project = {
      id: newId('pj'), title: `${l.title}: kaufen, ${input.selfPickup ? 'selbst abholen' : 'liefern'}${input.withAssembly ? ', aufbauen' : ''}`, createdAt: now, listingId: l.id,
      address: input.address, toDistrict, floor: input.floor, lift: input.lift, day: input.day, selfPickup: input.selfPickup, withAssembly: input.withAssembly,
      parts: [{ id: 'pt-0', kind: 'purchase', title: 'Kauf', invites: [], offers: [] }, ...parts],
    };
    setState(s => {
      const caps2 = { ...s.caps };
      for (const [id, n] of Object.entries(bumped)) { const c = capWith(s.caps)(id); if (c) caps2[id] = { ...s.caps[id], sentToday: c.sentToday + n }; }
      return { ...s, projects: [pr, ...s.projects], caps: caps2 };
    });
    return pr;
  }, [state.caps, state.orders, providers]);

  const answerInvite = useCallback<Ctx['answerInvite']>((projectId, partId, providerId, ans, simulated = false) => setState(s => ({
    ...s, projects: s.projects.map(pr => pr.id !== projectId ? pr : {
      ...pr, parts: pr.parts.map(pt => {
        if (pt.id !== partId) return pt;
        const invites = pt.invites.map(iv => iv.providerId !== providerId ? iv : { ...iv, status: 'decline' in ans ? 'declined' as const : 'offered' as const, reason: 'decline' in ans ? ans.decline : undefined });
        const offers = 'decline' in ans ? pt.offers : [...pt.offers.filter(o => o.providerId !== providerId), { id: newId('pof'), providerId, price: ans.price, note: ans.note, at: Date.now(), simulated }];
        // Zweite Welle: alle haben geantwortet, aber weniger als 2 Angebote → nächste passende Anbieter einladen
        let next = invites;
        if (invites.every(iv => iv.status !== 'invited') && offers.length < 2 && pt.run && pt.need) {
          const waiting = pt.run.waiting.filter(c => !invites.some(iv => iv.providerId === c.providerId));
          const wave = Math.max(...invites.map(iv => iv.wave)) + 1;
          next = [...invites, ...waiting.slice(0, 2).map(c => ({ providerId: c.providerId, wave, at: Date.now(), status: 'invited' as const, text: invitationText(providerById(c.providerId)!, pt.need!, c) }))];
        }
        return { ...pt, invites: next, offers };
      }),
    }),
  })), []);

  const chooseOffer = useCallback((projectId: string, partId: string, offerId: string) => setState(s => ({
    ...s, projects: s.projects.map(pr => pr.id !== projectId ? pr : { ...pr, parts: pr.parts.map(pt => pt.id !== partId ? pt : { ...pt, chosen: offerId }) }),
  })), []);

  const bookProject = useCallback((projectId: string) => setState(s => {
    const pr = s.projects.find(x => x.id === projectId);
    if (!pr || pr.bookedAt) return s;
    const now = Date.now();
    const l = listingOf(pr);
    const made: Order[] = [];
    const parts = pr.parts.map(pt => {
      if (pt.kind === 'purchase') return pt;
      const off = pt.offers.find(o => o.id === pt.chosen); if (!off) return pt;
      const p = providerById(off.providerId)!;
      const isT = pt.kind === 'transport';
      const offer: Offer = {
        id: `pj-${pt.id}-${off.id}`, kind: isT ? 'delivery' : 'service', title: isT ? `Transport: ${l.title}` : `Aufbau: ${l.title}`, subtitle: `${p.name} · ${p.title}`,
        lines: isT ? [{ label: 'Transport (Fahrerpreis)', amount: off.price }, { label: 'Servicepauschale', amount: SERVICE_FEE }] : [{ label: 'Aufbau (Monteurpreis)', amount: off.price }],
        total: isT ? off.price + SERVICE_FEE : off.price, etaMin: 0, rating: p.rating, badges: [],
        driverId: isT ? p.id : undefined, providerId: isT ? undefined : p.id, listingId: l.id, slot: `${pr.day} ${pt.need?.slot ?? ''}`.trim(), mode: isT ? 'van' : undefined,
      };
      const id = newId('o');
      const transportOrder = made.find(o => o.kind === 'delivery');
      const order: Order = {
        id, kind: offer.kind, title: offer.title, icon: isT ? 'truck' : 'wrench', createdAt: now, offer, address: pr.address, slot: offer.slot!, details: [`Projekt: ${pr.title}`, ...(isT ? [`Abholung: ${l.seller}, ${l.district}`] : ['Anleitung und Schrauben liegen bei'])],
        steps: stepsFor(offer, false, now, true), projectId: pr.id, ...(isT ? { commission: 0.1 } : { feeOpen: true }),
        waitFor: !isT && transportOrder ? { orderId: transportOrder.id, key: 'deliver' } : undefined,
        chat: [{ who: isT ? 'driver' : 'provider', name: p.name, text: off.note, at: now }],
      };
      made.push(order);
      return { ...pt, orderId: id };
    });
    return { ...s, orders: [...made.reverse(), ...s.orders], projects: s.projects.map(x => x.id !== projectId ? x : { ...x, parts, bookedAt: now }) };
  }), []);

  /* ---------- Simulation aller Beteiligten (abschaltbar) ---------- */
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const t = timers.current;
    if (!state.auto) { t.forEach(clearTimeout); t.clear(); return; }
    // nächste Schritte in laufenden Aufträgen
    for (const o of state.orders) {
      const n = finished(o) ? undefined : nextAny(o, state.orders);
      const key = n ? `${o.id}:${n.key}` : '';
      if (n && !t.has(key)) t.set(key, setTimeout(() => advance(o.id, n.key), n.key.endsWith('accept') ? 2500 : 4000));
    }
    // eingeladene Anbieter antworten (außer dem Konto, das du gerade im Anbieterbereich selbst nutzt)
    state.projects.forEach(pr => pr.parts.forEach(pt => pt.invites.forEach((iv, i) => {
      if (iv.status !== 'invited' || iv.providerId === state.providerId || pr.bookedAt) return;
      const key = `${pr.id}:${pt.id}:${iv.providerId}`;
      if (t.has(key)) return;
      const c = pt.run?.invited.concat(pt.run.waiting).find(x => x.providerId === iv.providerId);
      t.set(key, setTimeout(() => answerInvite(pr.id, pt.id, iv.providerId, { price: c?.price ?? 0, note: inviteNote(pt.kind, iv.providerId) }, true), 2200 + i * 1600));
    })));
  }, [state.auto, state.orders, state.projects, state.providerId, advance, answerInvite]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const value: Ctx = { ...state, provider, providers, setProvider, updateProfile, placeOrder, advance, simulateNext, postRequest, sendOffer, acceptProviderOffer, dismiss, addListing, reset, setAuto, capFor, updateCap, createProject, answerInvite, chooseOffer, bookProject };
  return <ProtoCtx.Provider value={value}>{children}</ProtoCtx.Provider>;
}

function inviteNote(kind: string, providerId: string) {
  const p = providerById(providerId);
  if (kind === 'transport') return p?.id === 'drv-nadine' ? 'Ich fahre ohnehin diese Strecke – passt gut. Zu zweit tragen wir den Schrank hoch.' : 'Mache ich gern, Decken und Gurte habe ich dabei.';
  return 'Ich baue den Schrank auf und richte ihn aus. Werkzeug bringe ich mit.';
}

/** Bestellungen, an denen ein Anbieter beteiligt ist */
export const ordersOf = (orders: Order[], providerId: string) => orders.filter(o => roleIn(o, providerId));
export const shopName = (o: Order) => shopById(o.offer.shopId)?.name;
