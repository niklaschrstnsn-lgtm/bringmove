/*
 * Simulierte KI – Teil 2: Lösungsvorschläge. Aus Absicht + Angaben werden passende Shops, Produkte, Fahrer und Dienstleister
 * gesucht und zu Paketen mit Gesamtpreis kombiniert. Alle Preise sind Beispielwerte.
 */
import { SERVICE_FEE } from '../config';
import { PRODUCTS, SHOPS, distKm, shopById, type Product, type Shop } from '../data/shops';
import { LISTINGS, type Listing } from '../data/listings';
import { MODES, PROVIDERS, modeFits, type Mode, type Provider, type Slot } from '../data/providers';
import type { Intent, Slots } from './intents';

export type Pt = { x: number; y: number };
/** Lieferort im Prototyp: beim Rosen-Beispiel die Adresse der Mutter, sonst die Kundin selbst */
export const destFor = (intentId: string): Pt => (intentId === 'flowers' ? { x: -0.6, y: 2.4 } : { x: 0, y: 0 });

/** open: Betrag steht noch nicht fest (z. B. Gebühr nicht beschlossen) – wird statt des Betrags angezeigt und nicht mitgezählt */
export type Line = { label: string; amount: number; note?: string; open?: string };
export type Offer = {
  id: string; kind: 'shop' | 'service' | 'delivery' | 'market';
  title: string; subtitle: string; lines: Line[]; total: number; etaMin: number; rating: number;
  badges: string[]; inBudget?: boolean; overBudget?: boolean; estimate?: boolean;
  shopId?: string; productId?: string; driverId?: string; providerId?: string; listingId?: string; helperId?: string;
  mode?: Mode; slot?: string; hours?: number;
};

const r10 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** „Morgen 14–16 Uhr“ → „14–16 Uhr“ (Verfügbarkeit gilt im Prototyp für heute und morgen gleich) */
export const cleanSlot = (s?: string) => s?.replace(/^Morgen /, '');
const firstSlot = (p: Provider, wanted?: string) => (wanted && p.slots.includes(cleanSlot(wanted) as Slot) ? wanted : p.slots[0]);

/** Fahrerpreis + Fahrzeug für eine Strecke (bestes Verkehrsmittel, das passt) */
export function driverQuote(p: Provider, from: Pt, to: Pt, size: 'XS' | 'S' | 'M' | 'L') {
  const km = distKm(from, to);
  const toPickup = distKm(p, from);
  const mode = (p.modes ?? []).find(m => modeFits(m, size, km));
  if (!mode || toPickup > p.radiusKm) return null;
  const price = r10((p.base ?? 5) + (p.perKm ?? 0.7) * (km + toPickup * 0.3) + (size === 'L' ? 15 : size === 'M' ? 3 : 0));
  const minutes = Math.round(((toPickup + km) / MODES[mode].kmh) * 60) + 6;
  return { km, mode, price, minutes };
}

export function driversFor(from: Pt, to: Pt, size: 'XS' | 'S' | 'M' | 'L', slot?: string) {
  // Reine Möbeltransporter nehmen nur Großes an (Fähigkeit „Kurierfahrten“ fehlt)
  return PROVIDERS.filter(p => p.kind === 'driver' && (p.skills.includes('courier') || size === 'L'))
    .map(p => ({ p, q: driverQuote(p, from, to, size) }))
    .filter((x): x is { p: Provider; q: NonNullable<ReturnType<typeof driverQuote>> } => !!x.q && (!slot || slot === 'So schnell wie möglich' || x.p.slots.includes(cleanSlot(slot) as Slot)))
    .sort((a, b) => a.q.price - b.q.price);
}

/* ---------- Rosen / Blumen ---------- */
export type FlowerProposal = { shops: (Shop & { km: number })[]; products: (Product & { shop: Shop })[]; drivers: ReturnType<typeof driversFor>; bundles: Offer[]; budget: number | null };

export const HANDOVER_DELIVER = 'Liefern lassen';
export const HANDOVER_SELF = 'Ich hole selbst ab';

/** Selbstabholung: nur der Strauß, kein Fahrer, keine Liefer- oder Servicepauschale (Gebühr für den Laden wäre eine Annahme) */
function pickupBundles(products: (Product & { shop: Shop })[], budget: number | null, slot?: string): Offer[] {
  const home = { x: 0, y: 0 };
  return products.filter(x => distKm(x.shop, home) <= 4).map(prod => ({
    id: `pu-${prod.id}`, kind: 'shop' as const, title: prod.title, subtitle: `Abholung bei ${prod.shop.name} · ${distKm(prod.shop, home).toLocaleString('de-DE')} km von dir`,
    lines: [{ label: prod.title, amount: prod.price }, { label: 'Abholung im Laden', amount: 0, note: 'keine Liefergebühr' }],
    total: prod.price, etaMin: prod.shop.prepMin, rating: prod.shop.rating, badges: [],
    inBudget: budget != null ? prod.price <= budget : undefined, overBudget: budget != null ? prod.price > budget : undefined,
    shopId: prod.shop.id, productId: prod.id, slot: slot ? `Abholung ${slot}` : `Abholung ab ${prod.shop.prepMin} Min.`,
  })).sort((a, b) => Number(!!a.overBudget) - Number(!!b.overBudget) || a.total - b.total);
}

export function flowerProposal(s: Slots): FlowerProposal {
  const dest = destFor('flowers');
  const budget = s.budget ? Number(s.budget) : null;
  const shops = SHOPS.filter(x => x.type === 'florist').map(x => ({ ...x, km: distKm(x, dest) })).sort((a, b) => a.km - b.km);
  const flower = s.flower ?? 'rosen', color = s.color, qty = s.qty ? Number(s.qty) : null;
  const products = PRODUCTS.filter(x => shops.some(sh => sh.id === x.shopId) && x.tags.includes(flower === 'rosen' ? 'rosen' : flower) && (!color || x.tags.includes(color)) && (!qty || x.qty === qty))
    .map(x => ({ ...x, shop: shopById(x.shopId)! })).sort((a, b) => a.price - b.price);
  if (s.handover === HANDOVER_SELF) {
    const bundles = pickupBundles(products, budget, s.slot);
    tagBundles(bundles);
    return { shops, products, drivers: [], bundles, budget };
  }
  const allDrivers = new Map<string, ReturnType<typeof driversFor>[number]>();
  const bundles: Offer[] = [];
  for (const prod of products) {
    const ds = driversFor(prod.shop, dest, prod.size ?? 'S', s.slot);
    ds.forEach(d => { if (!allDrivers.has(d.p.id) || allDrivers.get(d.p.id)!.q.price > d.q.price) allDrivers.set(d.p.id, d); });
    const d = ds[0];
    if (!d) continue;
    const total = r2(prod.price + d.q.price + SERVICE_FEE);
    bundles.push({
      id: `b-${prod.id}-${d.p.id}`, kind: 'shop', title: prod.title, subtitle: `${prod.shop.name} · ${MODES[d.q.mode].label}: ${d.p.name}`,
      lines: [{ label: prod.title, amount: prod.price }, { label: `Lieferung (${MODES[d.q.mode].label}, ${d.q.km.toLocaleString('de-DE')} km)`, amount: d.q.price }, { label: 'Servicepauschale', amount: SERVICE_FEE }],
      total, etaMin: prod.shop.prepMin + d.q.minutes, rating: r10((prod.shop.rating + d.p.rating) / 2), badges: [],
      inBudget: budget != null ? total <= budget : undefined, overBudget: budget != null ? total > budget : undefined,
      shopId: prod.shop.id, productId: prod.id, driverId: d.p.id, mode: d.q.mode, slot: s.slot ?? firstSlot(d.p),
    });
  }
  bundles.sort((a, b) => Number(!!a.overBudget) - Number(!!b.overBudget) || a.total - b.total);
  tagBundles(bundles);
  return { shops, products, drivers: [...allDrivers.values()].sort((a, b) => a.q.price - b.q.price), bundles, budget };
}

/** Kennzeichnet Empfehlung, günstigstes und schnellstes Paket */
function tagBundles(list: Offer[]) {
  const ok = list.filter(b => !b.overBudget);
  const pool = ok.length ? ok : list;
  // Vergleichs-Etiketten nur, wenn es wirklich mindestens zwei echte Optionen gibt
  if (pool.length < 2) return;
  const best = [...pool].sort((a, b) => b.rating - a.rating || a.total - b.total)[0];
  const cheap = [...pool].sort((a, b) => a.total - b.total)[0];
  const fast = [...pool].sort((a, b) => a.etaMin - b.etaMin)[0];
  best.badges.push('Empfehlung');
  if (cheap !== best) cheap.badges.push('Günstigste');
  if (!fast.slot && fast !== best && fast !== cheap) fast.badges.push('Am schnellsten');
  // Empfehlung nach oben
  list.splice(list.indexOf(best), 1); list.unshift(best);
}

/* ---------- Shop-Bestellungen (Lebensmittel, Essen, Shop-Seite) ---------- */
export function shopOffer(prod: Product, slot?: string, dest: Pt = { x: 0, y: 0 }, priceOverride?: number): Offer | null {
  const shop = shopById(prod.shopId)!;
  const d = driversFor(shop, dest, prod.size ?? 'S', slot)[0];
  if (!d) return null;
  const price = priceOverride ?? prod.price;
  return {
    id: `s-${prod.id}-${d.p.id}`, kind: 'shop', title: prod.title, subtitle: `${shop.name} · ${MODES[d.q.mode].label}: ${d.p.name}`,
    lines: [{ label: prod.title, amount: price, note: priceOverride != null ? 'geschätzt, Abrechnung nach Kassenbon' : undefined }, { label: `Lieferung (${MODES[d.q.mode].label})`, amount: d.q.price }, { label: 'Servicepauschale', amount: SERVICE_FEE }],
    total: r2(price + d.q.price + SERVICE_FEE), etaMin: shop.prepMin + d.q.minutes, rating: r10((shop.rating + d.p.rating) / 2), badges: [], estimate: priceOverride != null,
    shopId: shop.id, productId: prod.id, driverId: d.p.id, mode: d.q.mode, slot: slot ?? firstSlot(d.p),
  };
}

function shopIntentOffers(intent: Intent, s: Slots): Offer[] {
  if (intent.id === 'groceries') {
    const want = s.shop === 'Bio-Laden Kornblume' ? ['shop-kornblume'] : s.shop === 'Frischmarkt Nord' ? ['shop-frischmarkt'] : ['shop-frischmarkt', 'shop-kornblume'];
    const items = (s.list ?? '').split(/[,;\n]| und /).map(x => x.trim()).filter(Boolean).length || 5;
    const est = r2(items * 3.4 + 6);
    return want.map(id => shopOffer({ id: `p-list-${id}`, shopId: id, title: `Einkauf nach Liste (${items} Artikel)`, text: s.list ?? '', price: est, icon: 'cart', tags: [], size: 'M' }, s.slot, undefined, est))
      .filter((x): x is Offer => !!x).map((o, i, all) => ({ ...o, badges: i === 0 && all.length > 1 ? ['Empfehlung'] : [] }));
  }
  const wantShops = s.cuisine === 'Italienisch' ? ['shop-piccola'] : s.cuisine === 'Curry & Bowls' ? ['shop-curry'] : ['shop-piccola', 'shop-curry'];
  return PRODUCTS.filter(x => wantShops.includes(x.shopId)).map(x => shopOffer(x, s.slot)).filter((x): x is Offer => !!x)
    .sort((a, b) => a.total - b.total).map((o, i, all) => ({ ...o, badges: i === 0 && all.length > 1 ? ['Empfehlung'] : [] }));
}

/* ---------- Dienstleistungen ---------- */
const HOURS: Record<string, number> = {
  'Neue Küche aufbauen': 7, 'Küche reparieren oder anpassen': 2.5, 'Geräte anschließen': 2, 'Herd anschließen': 1.5, 'Lampen montieren': 2, 'Steckdose / Fehlersuche': 1.5,
  'Rasen mähen': 1.5, 'Hecke schneiden': 3, 'Komplette Pflege': 4, Wohnung: 3, Fenster: 2.5, 'Endreinigung beim Auszug': 5,
};
const SIZE_FACTOR: Record<string, number> = { 'Klein (bis 100 m²)': 0.7, 'Mittel (100–300 m²)': 1, 'Groß (über 300 m²)': 1.6, '1–2 Zimmer': 1, '3–4 Zimmer': 1.6, '5+ Zimmer': 2.3 };

export function serviceOffers(intent: Intent, s: Slots): Offer[] {
  const dest = { x: 0, y: 0 };
  let hours = HOURS[s.job ?? ''] ?? (intent.id === 'moving' ? 5 : intent.id === 'helper' ? 2 : 2.5);
  hours = Math.round(hours * (SIZE_FACTOR[s.gsize ?? s.rooms ?? ''] ?? 1) * (s.floor === '3. Stock ohne Aufzug' ? 1.3 : 1) * 2) / 2;
  const skills = intent.id === 'carry' ? ['assembly', 'carry'] : intent.id === 'moving' ? ['moving'] : [intent.skill];
  const list = PROVIDERS.filter(p => p.kind === 'service' && p.skills.some(k => skills.includes(k)) && distKm(p, dest) <= p.radiusKm);
  const offers: Offer[] = list.map((p): Offer => {
    const work = r2((p.hourly ?? 30) * hours);
    const travel = r2(Math.max(0, distKm(p, dest) - 3) * 1.2);
    const lines: Line[] = [{ label: `Arbeitszeit ca. ${hours.toLocaleString('de-DE')} Std. × ${p.hourly} €`, amount: work }];
    if (travel > 0) lines.push({ label: 'Anfahrt', amount: travel });
    lines.push({ label: 'Servicepauschale', amount: SERVICE_FEE });
    const when = s.when === 'Nächste Woche' ? 'Nächste Woche' : s.when === 'Diese Woche' ? 'Do, 14–16 Uhr' : `Heute, ${p.slots[0]}`;
    return {
      id: `v-${intent.id}-${p.id}`, kind: 'service' as const, title: p.name, subtitle: `${p.title} · ${distKm(p, dest).toLocaleString('de-DE')} km entfernt`,
      lines, total: r2(work + travel + SERVICE_FEE), etaMin: 0, rating: p.rating, badges: p.isPrivate ? ['Privater Helfer'] : ['Geprüfter Betrieb'], estimate: true,
      providerId: p.id, slot: when, hours,
    };
  });
  // Umzug: Transporter dazu
  if (intent.id === 'moving') {
    const van = PROVIDERS.find(p => p.id === 'drv-sven')!;
    offers.forEach(o => { o.lines.splice(1, 0, { label: `Transporter mit Fahrer (${van.name})`, amount: 89 }); o.total = r2(o.total + 89); o.driverId = van.id; });
  }
  offers.sort((a, b) => b.rating - a.rating || a.total - b.total);
  if (offers.length > 1) offers[0].badges.unshift('Empfehlung');
  return offers;
}

/* ---------- Kurier & Möbeltransport ---------- */
export function deliveryOffers(intent: Intent, s: Slots): Offer[] {
  const size = intent.id === 'furniture' ? 'L' : s.size === 'Passt in eine Tasche' ? 'XS' : s.size === 'Karton bis 15 kg' ? 'S' : 'L';
  const from = { x: 1.2, y: -1.4 }, to = { x: 0, y: 0 };
  const heavy = intent.id === 'furniture' && s.floor === '3. Stock ohne Aufzug';
  const found = driversFor(from, to, size, s.slot).slice(0, 3); const n = found.length;
  return found.map(({ p, q }, i) => {
    const lines: Line[] = [{ label: `Fahrt (${MODES[q.mode].label}, ${q.km.toLocaleString('de-DE')} km)`, amount: q.price }];
    if (heavy) lines.push({ label: 'Zweiter Helfer zum Tragen', amount: 25 });
    lines.push({ label: 'Servicepauschale', amount: SERVICE_FEE });
    return {
      id: `d-${intent.id}-${p.id}`, kind: 'delivery' as const, title: p.name, subtitle: `${MODES[q.mode].label} · ${p.title.split(' · ')[0]}`,
      lines, total: r2(lines.reduce((n, l) => n + l.amount, 0)), etaMin: q.minutes, rating: p.rating, badges: i === 0 && n > 1 ? ['Empfehlung'] : [],
      driverId: p.id, mode: q.mode, slot: s.slot ?? firstSlot(p),
    };
  });
}

/* ---------- Kaufen + liefern (Marktplatz + Händler) ---------- */
export function marketOffers(s: Slots): Offer[] {
  const max = s.budget && /\d/.test(s.budget) ? Number(/\d+/.exec(s.budget)![0]) : Infinity;
  const thing = !s.thing || s.thing === 'couch' ? 'sofa' : s.thing;
  const items = LISTINGS.filter(l => l.title.toLowerCase().includes(thing) && (s.condition !== 'Neu' || l.condition === 'Neu'));
  const pool = items.length ? items : LISTINGS.filter(l => l.size === 'L' && l.category === 'Möbel');
  const heavy = s.floor === '3. Stock ohne Aufzug';
  return pool.map(l => listingOffer(l, heavy, max)).filter((x): x is Offer => !!x)
    .sort((a, b) => Number(!!a.overBudget) - Number(!!b.overBudget) || a.total - b.total).map((o, i, all) => ({ ...o, badges: i === 0 && all.length > 1 ? ['Empfehlung', ...o.badges] : o.badges }));
}

export function listingOffer(l: Listing, heavy = false, max = Infinity): Offer | null {
  const d = driversFor(l, { x: 0, y: 0 }, l.size)[0];
  if (!d) return null;
  const fee = l.price > 0 ? Math.max(0.5, Math.round(l.price * 5) / 100) : 0; // Käufer-Servicegebühr 5 %, mind. 0,50 € (wie lib/format.ts → marketFee)
  const lines: Line[] = [{ label: l.title, amount: l.price }, { label: `Transport (${MODES[d.q.mode].label}, ${d.p.name})`, amount: d.q.price }];
  if (heavy) lines.push({ label: 'Tragehilfe (Ali S., privater Helfer)', amount: 25 });
  if (fee) lines.push({ label: 'Käuferschutz & Service (5 %)', amount: fee });
  const total = r2(lines.reduce((n, x) => n + x.amount, 0));
  return {
    id: `m-${l.id}-${d.p.id}`, kind: 'market', title: l.title, subtitle: `${l.seller} · ${l.district}`, lines, total, etaMin: d.q.minutes + 30, rating: d.p.rating,
    badges: [l.sellerType === 'private' ? 'Privat' : l.sellerType === 'business' ? 'Gewerblich' : 'Lokales Geschäft', l.condition],
    overBudget: total > max, inBudget: max !== Infinity ? total <= max : undefined, listingId: l.id, driverId: d.p.id, mode: d.q.mode, helperId: heavy ? 'svc-ali' : undefined, slot: d.p.slots[0],
  };
}

/** Ein gemeinsamer Einstieg für den Assistenten */
export function offersFor(intent: Intent, s: Slots): Offer[] {
  switch (intent.proposal) {
    case 'flowers': return flowerProposal(s).bundles;
    case 'shop': return shopIntentOffers(intent, s);
    case 'service': return serviceOffers(intent, s);
    case 'delivery': return deliveryOffers(intent, s);
    case 'market': return marketOffers(s);
  }
}
