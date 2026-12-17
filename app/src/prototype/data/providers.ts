/* Beispiel-Anbieter (frei erfunden): Fahrer, Dienstleister, private Helfer und die Geschäfte als Anbieterkonten.
 * Diese Werte sind der Startzustand – im Anbieterbereich lassen sich Fähigkeiten, Verfügbarkeit und Kapazität ändern. */
import type { Skill } from './categories';

export type Mode = 'foot' | 'bike' | 'cargobike' | 'car' | 'van';
export const MODES: Record<Mode, { label: string; icon: 'walk' | 'bike' | 'cargobike' | 'car' | 'van'; maxSize: 'XS' | 'S' | 'M' | 'L'; kmh: number; maxKm: number }> = {
  foot: { label: 'Zu Fuß', icon: 'walk', maxSize: 'XS', kmh: 5, maxKm: 2 },
  bike: { label: 'Fahrrad', icon: 'bike', maxSize: 'S', kmh: 16, maxKm: 8 },
  cargobike: { label: 'Lastenrad', icon: 'cargobike', maxSize: 'M', kmh: 14, maxKm: 8 },
  car: { label: 'Auto', icon: 'car', maxSize: 'M', kmh: 25, maxKm: 60 },
  van: { label: 'Transporter', icon: 'van', maxSize: 'L', kmh: 22, maxKm: 100 },
};
const SIZE_RANK = { XS: 0, S: 1, M: 2, L: 3 } as const;
export const modeFits = (m: Mode, size: keyof typeof SIZE_RANK, km: number) => SIZE_RANK[MODES[m].maxSize] >= SIZE_RANK[size] && MODES[m].maxKm >= km;

/** Zeitfenster für „heute“ im Prototyp */
export const SLOTS = ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'] as const;
export type Slot = typeof SLOTS[number];

export type ProviderKind = 'driver' | 'service' | 'shop';
export type Provider = {
  id: string; kind: ProviderKind; name: string; initials: string; color: string; title: string; text: string;
  skills: Skill[]; modes?: Mode[]; shopId?: string;
  x: number; y: number; radiusKm: number; slots: Slot[]; capacity: number;
  rating: number; done: number; since: string;
  /** Preise: Fahrer = Grundpreis + €/km; Dienstleister = €/Stunde */
  base?: number; perKm?: number; hourly?: number;
  isPrivate?: boolean;
};

export const PROVIDERS: Provider[] = [
  // Fahrer
  { id: 'drv-lena', kind: 'driver', name: 'Lena K.', initials: 'LK', color: '#1B3C96', title: 'Fahrerin · Fahrrad & Lastenrad', text: 'Studentin, liefert in der Innenstadt am liebsten mit dem Lastenrad.', skills: ['courier', 'grocery_delivery', 'errands'], modes: ['bike', 'cargobike'], x: 0.5, y: 0.6, radiusKm: 6, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr'], capacity: 3, rating: 4.9, done: 128, since: '2026', base: 4.5, perKm: 0.6 },
  { id: 'drv-murat', kind: 'driver', name: 'Murat Y.', initials: 'MY', color: '#0F766E', title: 'Fahrer · Auto', text: 'Schnell in der ganzen Stadt, auch abends.', skills: ['courier', 'grocery_delivery', 'errands'], modes: ['car'], x: -0.9, y: 1.4, radiusKm: 15, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 4, rating: 4.8, done: 342, since: '2025', base: 5.5, perKm: 0.8 },
  { id: 'drv-jonas', kind: 'driver', name: 'Jonas B.', initials: 'JB', color: '#7C3AED', title: 'Fahrer · zu Fuß & Fahrrad', text: 'Liefert Kleines im Viertel – ohne Auto.', skills: ['courier', 'errands'], modes: ['foot', 'bike'], x: 1.2, y: 0.1, radiusKm: 4, slots: ['12–14 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.7, done: 61, since: '2026', base: 3.9, perKm: 0.5 },
  { id: 'drv-sven', kind: 'driver', name: 'Sven T.', initials: 'ST', color: '#B45309', title: 'Transportunternehmen · Transporter', text: 'Möbel und Großes, auf Wunsch mit zweitem Helfer.', skills: ['courier', 'furniture_transport', 'carry', 'moving'], modes: ['van'], x: -3.0, y: -2.2, radiusKm: 30, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.8, done: 510, since: '2025', base: 29, perKm: 1.2 },
  { id: 'drv-nadine', kind: 'driver', name: 'Nadine F.', initials: 'NF', color: '#0E7490', title: 'Fahrerin · Transporter', text: 'Fährt werktags ohnehin von Arheilgen in die Innenstadt – nimmt Möbel auf dem Weg mit.', skills: ['furniture_transport', 'carry'], modes: ['van'], x: 2.0, y: -5.0, radiusKm: 12, slots: ['16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.9, done: 74, since: '2026', base: 19, perKm: 0.9 },
  { id: 'drv-kemal', kind: 'driver', name: 'Kemal A.', initials: 'KA', color: '#4338CA', title: 'Fahrer · Transporter', text: 'Möbel und Elektrogeräte, Kranichstein und Umgebung.', skills: ['furniture_transport', 'carry'], modes: ['van'], x: 3.3, y: -2.9, radiusKm: 15, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 3, rating: 4.7, done: 156, since: '2025', base: 24, perKm: 1.0 },
  { id: 'drv-weber', kind: 'driver', name: 'Weber Transporte', initials: 'WT', color: '#57534E', title: 'Transportunternehmen · Transporter', text: 'Kleine Umzüge und Möbel im ganzen Landkreis.', skills: ['furniture_transport', 'moving', 'carry'], modes: ['van'], x: -6.0, y: 0.8, radiusKm: 40, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr'], capacity: 3, rating: 4.5, done: 820, since: '2025', base: 35, perKm: 1.3 },
  { id: 'drv-roth', kind: 'driver', name: 'Roth Möbeltaxi', initials: 'RM', color: '#7C2D12', title: 'Fahrer · Transporter', text: 'Möbeltaxi für Bessungen und die Innenstadt.', skills: ['furniture_transport', 'carry'], modes: ['van'], x: -0.6, y: 2.4, radiusKm: 15, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr'], capacity: 2, rating: 4.6, done: 140, since: '2026', base: 27, perKm: 1.1 },
  // Dienstleister & Helfer
  { id: 'svc-becker', kind: 'service', name: 'Montage Becker', initials: 'MB', color: '#9A3412', title: 'Montagebetrieb · Möbel & Küchen', text: 'Schränke, Betten, Regale – mit Gewerbe und Betriebshaftpflicht.', skills: ['assembly'], x: 0.7, y: 1.2, radiusKm: 15, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.8, done: 212, since: '2025', hourly: 42 },
  { id: 'svc-kraus', kind: 'service', name: 'Kraus Küchenmontage', initials: 'KK', color: '#334155', title: 'Tischlermeister · Küchen', text: 'Aufbau, Anpassung und Anschluss von Küchen.', skills: ['craft_kitchen', 'assembly'], x: 2.0, y: 1.5, radiusKm: 25, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 1, rating: 4.9, done: 87, since: '2025', hourly: 58 },
  { id: 'svc-brandt', kind: 'service', name: 'Elektro Brandt', initials: 'EB', color: '#CA8A04', title: 'Elektromeister', text: 'Herd- und Lampenanschluss, Steckdosen, Fehlersuche.', skills: ['craft_electric', 'craft_kitchen'], x: -2.4, y: -0.8, radiusKm: 20, slots: ['12–14 Uhr', '16–18 Uhr'], capacity: 2, rating: 4.7, done: 143, since: '2025', hourly: 62 },
  { id: 'svc-yilmaz', kind: 'service', name: 'Yılmaz Montageservice', initials: 'YM', color: '#0F766E', title: 'Montagebetrieb · Möbel', text: 'Möbelaufbau und Wandmontage, mit Gewerbe und Betriebshaftpflicht.', skills: ['assembly'], x: -1.2, y: 0.6, radiusKm: 15, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.7, done: 96, since: '2025', hourly: 39 },
  { id: 'svc-hoffmann', kind: 'service', name: 'Hoffmann Montage & Service', initials: 'HM', color: '#4D7C0F', title: 'Montagebetrieb · Möbel & Hausservice', text: 'Aufbau, Abbau und kleine Reparaturen im Landkreis.', skills: ['assembly'], x: 5.5, y: 3.5, radiusKm: 25, slots: ['16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.4, done: 61, since: '2026', hourly: 45 },
  { id: 'svc-gruenhand', kind: 'service', name: 'Gartenpflege Grünhand', initials: 'GG', color: '#15803D', title: 'Gartenbetrieb', text: 'Rasen, Hecke, Beete – einmalig oder im Abo.', skills: ['garden'], x: 3.4, y: 2.8, radiusKm: 20, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr'], capacity: 3, rating: 4.8, done: 220, since: '2025', hourly: 39 },
  { id: 'svc-glanz', kind: 'service', name: 'Glanzwerk Reinigung', initials: 'GR', color: '#0369A1', title: 'Reinigungsfirma', text: 'Wohnungen, Fenster, Endreinigung mit Abnahmegarantie.', skills: ['cleaning'], x: 0.9, y: -1.8, radiusKm: 18, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 4, rating: 4.6, done: 390, since: '2025', hourly: 34 },
  { id: 'svc-ali', kind: 'service', name: 'Ali S.', initials: 'AS', color: '#9D174D', title: 'Privater Helfer · Montage & Tragen', text: 'Baut Möbel auf und packt mit an – Werkzeug habe ich dabei.', skills: ['assembly', 'carry', 'moving', 'private_help'], x: -0.6, y: -0.4, radiusKm: 10, slots: ['14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 2, rating: 4.9, done: 54, since: '2026', hourly: 24, isPrivate: true },
  { id: 'svc-erika', kind: 'service', name: 'Erika M.', initials: 'EM', color: '#7E22CE', title: 'Private Helferin · Nachbarschaft', text: 'Einkaufen, Begleitung, kleine Hilfen im Alltag.', skills: ['private_help', 'errands', 'garden'], x: 0.3, y: 1.1, radiusKm: 3, slots: ['12–14 Uhr', '14–16 Uhr'], capacity: 2, rating: 5, done: 31, since: '2026', hourly: 16, isPrivate: true },
  // Geschäfte als Anbieterkonten
  { id: 'shp-blumenhaus', kind: 'shop', shopId: 'shop-blumenhaus', name: 'Blumenhaus am Markt', initials: 'BM', color: '#C2410C', title: 'Blumenladen', text: 'Sträuße, Gestecke und Pflanzen – gebunden am selben Tag.', skills: ['florist'], x: 0.8, y: 0.9, radiusKm: 8, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 6, rating: 4.8, done: 1240, since: '2026' },
  { id: 'shp-rosenwerk', kind: 'shop', shopId: 'shop-rosenwerk', name: 'Rosenwerk Bessungen', initials: 'RB', color: '#BE123C', title: 'Blumenladen', text: 'Fair gehandelte Rosen und saisonale Blumen.', skills: ['florist'], x: -1.6, y: 2.0, radiusKm: 8, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr'], capacity: 4, rating: 4.6, done: 480, since: '2026' },
  { id: 'shp-gruenzeug', kind: 'shop', shopId: 'shop-gruenzeug', name: 'Grünzeug Blumen & Pflanzen', initials: 'GZ', color: '#15803D', title: 'Blumenladen', text: 'Premium-Sträuße, Trockenblumen und Zimmerpflanzen.', skills: ['florist'], x: 2.9, y: -2.6, radiusKm: 10, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 5, rating: 4.9, done: 2100, since: '2026' },
  { id: 'shp-wohnwerk', kind: 'shop', shopId: 'shop-wohnwerk', name: 'Wohnwerk Möbel', initials: 'WW', color: '#334155', title: 'Möbelhaus', text: 'Sofas, Betten und Wohnaccessoires.', skills: ['retail'], x: -5.5, y: -4.0, radiusKm: 40, slots: ['12–14 Uhr', '14–16 Uhr', '16–18 Uhr', '18–20 Uhr'], capacity: 8, rating: 4.3, done: 3200, since: '2026' },
];

export const providerById = (id?: string | null) => PROVIDERS.find(x => x.id === id);
export const providerForShop = (shopId?: string | null) => PROVIDERS.find(x => x.kind === 'shop' && x.shopId === shopId);
export const KIND_LABEL: Record<ProviderKind, string> = { driver: 'Fahrer', service: 'Dienstleister', shop: 'Geschäft' };
