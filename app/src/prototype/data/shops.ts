/* Beispiel-Geschäfte und ihre Produkte (frei erfunden, nur für den Prototyp).
 * Lage als x/y in Kilometern relativ zur Beispiel-Kundin (0/0) – reicht für Entfernungen und die Anbieter-KI. */
import type { ProtoIconName } from '../components/ProtoIcon';

export type ShopType = 'florist' | 'restaurant' | 'supermarket' | 'retail';
export const SHOP_TYPE_LABEL: Record<ShopType, string> = { florist: 'Blumenladen', restaurant: 'Restaurant', supermarket: 'Supermarkt', retail: 'Lokaler Händler' };

export type Product = {
  id: string; shopId: string; title: string; text: string; price: number; icon: ProtoIconName;
  /** Merkmale, die der Assistent auswertet (z. B. Rosen, rot, Stückzahl) */
  tags: string[]; qty?: number; size?: 'XS' | 'S' | 'M' | 'L';
};
export type Shop = {
  id: string; type: ShopType; name: string; district: string; x: number; y: number; rating: number; reviews: number;
  open: string; prepMin: number; icon: ProtoIconName; color: string; text: string;
};

export const SHOPS: Shop[] = [
  { id: 'shop-blumenhaus', type: 'florist', name: 'Blumenhaus am Markt', district: 'Innenstadt', x: 0.8, y: 0.9, rating: 4.8, reviews: 212, open: 'bis 19:00 Uhr', prepMin: 30, icon: 'flower', color: '#C2410C', text: 'Sträuße, Gestecke und Pflanzen – gebunden am selben Tag.' },
  { id: 'shop-rosenwerk', type: 'florist', name: 'Rosenwerk Bessungen', district: 'Bessungen', x: -1.6, y: 2.0, rating: 4.6, reviews: 98, open: 'bis 18:30 Uhr', prepMin: 45, icon: 'flower', color: '#BE123C', text: 'Fair gehandelte Rosen und saisonale Blumen.' },
  { id: 'shop-gruenzeug', type: 'florist', name: 'Grünzeug Blumen & Pflanzen', district: 'Martinsviertel', x: 2.9, y: -2.6, rating: 4.9, reviews: 341, open: 'bis 20:00 Uhr', prepMin: 25, icon: 'sprout', color: '#15803D', text: 'Premium-Sträuße, Trockenblumen und Zimmerpflanzen.' },
  { id: 'shop-piccola', type: 'restaurant', name: 'Trattoria Piccola', district: 'Johannesviertel', x: 1.1, y: -0.7, rating: 4.7, reviews: 530, open: 'bis 22:00 Uhr', prepMin: 25, icon: 'utensils', color: '#B45309', text: 'Pizza aus dem Steinofen und frische Pasta.' },
  { id: 'shop-curry', type: 'restaurant', name: 'Curry & Co.', district: 'Innenstadt', x: 0.4, y: 0.5, rating: 4.5, reviews: 287, open: 'bis 23:00 Uhr', prepMin: 20, icon: 'utensils', color: '#A16207', text: 'Currys, Bowls und vegetarische Gerichte.' },
  { id: 'shop-frischmarkt', type: 'supermarket', name: 'Frischmarkt Nord', district: 'Nord', x: 0.2, y: -3.1, rating: 4.4, reviews: 156, open: 'bis 21:00 Uhr', prepMin: 35, icon: 'cart', color: '#1D4ED8', text: 'Supermarkt mit großer Obst- und Gemüseabteilung.' },
  { id: 'shop-kornblume', type: 'supermarket', name: 'Bio-Laden Kornblume', district: 'Bessungen', x: -1.2, y: 1.6, rating: 4.8, reviews: 74, open: 'bis 19:00 Uhr', prepMin: 30, icon: 'basket', color: '#4D7C0F', text: 'Bio-Lebensmittel aus der Region.' },
  { id: 'shop-wohnwerk', type: 'retail', name: 'Wohnwerk Möbel', district: 'Weiterstadt', x: -5.5, y: -4.0, rating: 4.3, reviews: 410, open: 'bis 20:00 Uhr', prepMin: 60, icon: 'sofa', color: '#334155', text: 'Sofas, Betten und Wohnaccessoires – Lieferung mit Aufbau.' },
  { id: 'shop-weber', type: 'retail', name: 'Werkzeug Weber', district: 'Arheilgen', x: 1.8, y: -5.2, rating: 4.6, reviews: 63, open: 'bis 18:00 Uhr', prepMin: 20, icon: 'wrench', color: '#9A3412', text: 'Werkzeug, Schrauben, Gartenbedarf.' },
  { id: 'shop-seitenweise', type: 'retail', name: 'Buchhandlung Seitenweise', district: 'Innenstadt', x: 0.6, y: 0.2, rating: 4.9, reviews: 120, open: 'bis 19:00 Uhr', prepMin: 15, icon: 'book', color: '#6D28D9', text: 'Bücher, Karten und kleine Geschenke.' },
];

export const PRODUCTS: Product[] = [
  // Blumen (Rosen-Ablauf)
  { id: 'p-bh-20rot', shopId: 'shop-blumenhaus', title: '20 rote Rosen, klassisch gebunden', text: 'Langstielig, mit Grün und Geschenkpapier', price: 29.9, icon: 'flower', tags: ['rosen', 'rot'], qty: 20, size: 'S' },
  { id: 'p-bh-20rot-sk', shopId: 'shop-blumenhaus', title: '20 rote Rosen mit Schleierkraut', text: 'Locker gebunden, mit Satinband', price: 34, icon: 'flower', tags: ['rosen', 'rot'], qty: 20, size: 'S' },
  { id: 'p-bh-bunt', shopId: 'shop-blumenhaus', title: 'Bunter Frühlingsstrauß', text: 'Tulpen, Ranunkeln, Eukalyptus', price: 24.5, icon: 'flower', tags: ['strauss', 'bunt', 'tulpen'], size: 'S' },
  { id: 'p-rw-20rot', shopId: 'shop-rosenwerk', title: '20 rote Rosen (Fairtrade)', text: 'Mittellang, lose gebunden', price: 26, icon: 'flower', tags: ['rosen', 'rot'], qty: 20, size: 'S' },
  { id: 'p-rw-20weiss', shopId: 'shop-rosenwerk', title: '20 weiße Rosen (Fairtrade)', text: 'Mittellang, lose gebunden', price: 26, icon: 'flower', tags: ['rosen', 'weiss'], qty: 20, size: 'S' },
  { id: 'p-gz-20rot', shopId: 'shop-gruenzeug', title: '20 rote Premium-Rosen, 60 cm', text: 'Extra große Blüten, edel verpackt', price: 38.5, icon: 'flower', tags: ['rosen', 'rot', 'premium'], qty: 20, size: 'S' },
  { id: 'p-gz-monstera', shopId: 'shop-gruenzeug', title: 'Monstera im Keramiktopf', text: 'ca. 70 cm hoch', price: 42, icon: 'sprout', tags: ['pflanze'], size: 'M' },
  // Restaurants
  { id: 'p-pi-margherita', shopId: 'shop-piccola', title: 'Pizza Margherita', text: 'Tomate, Fior di Latte, Basilikum', price: 9.5, icon: 'utensils', tags: ['pizza', 'essen'], size: 'XS' },
  { id: 'p-pi-pasta', shopId: 'shop-piccola', title: 'Tagliatelle al Ragù', text: 'Hausgemacht, 6 Stunden geschmort', price: 13.9, icon: 'utensils', tags: ['pasta', 'essen'], size: 'XS' },
  { id: 'p-cu-bowl', shopId: 'shop-curry', title: 'Grünes Thai-Curry', text: 'Mit Jasminreis, vegan möglich', price: 12.5, icon: 'utensils', tags: ['curry', 'essen'], size: 'XS' },
  // Supermärkte
  { id: 'p-fm-woche', shopId: 'shop-frischmarkt', title: 'Wocheneinkauf nach Liste', text: 'Wir kaufen deine Liste ein – Preis nach Kassenbon', price: 0, icon: 'cart', tags: ['lebensmittel', 'einkauf'], size: 'M' },
  { id: 'p-fm-obst', shopId: 'shop-frischmarkt', title: 'Obst- und Gemüsekiste', text: 'Saisonal, ca. 6 kg', price: 19.9, icon: 'basket', tags: ['lebensmittel', 'obst'], size: 'M' },
  { id: 'p-kb-fruehstueck', shopId: 'shop-kornblume', title: 'Bio-Frühstückskorb', text: 'Brot, Butter, Käse, Marmelade, Obst', price: 27.5, icon: 'basket', tags: ['lebensmittel', 'bio'], size: 'S' },
  // Händler
  { id: 'p-ww-sofa', shopId: 'shop-wohnwerk', title: '3-Sitzer-Sofa „Lund“', text: 'Stoff anthrazit, 214 cm, Lieferung mit Aufbau möglich', price: 649, icon: 'sofa', tags: ['sofa', 'moebel'], size: 'L' },
  { id: 'p-ww-sessel', shopId: 'shop-wohnwerk', title: 'Ohrensessel „Hygge“', text: 'Cord, sandfarben', price: 289, icon: 'sofa', tags: ['sessel', 'moebel'], size: 'M' },
  { id: 'p-we-akku', shopId: 'shop-weber', title: 'Akku-Bohrschrauber 18 V', text: 'Mit 2 Akkus und Koffer', price: 89, icon: 'wrench', tags: ['werkzeug'], size: 'S' },
  { id: 'p-sw-buch', shopId: 'shop-seitenweise', title: 'Geschenkbuch + Karte', text: 'Wir beraten und packen ein', price: 18, icon: 'book', tags: ['geschenk', 'buch'], size: 'XS' },
];

export const shopById = (id?: string | null) => SHOPS.find(s => s.id === id);
export const productById = (id?: string | null) => PRODUCTS.find(x => x.id === id);
export const productsOf = (shopId: string) => PRODUCTS.filter(x => x.shopId === shopId);
export const distKm = (a: { x: number; y: number }, b: { x: number; y: number } = { x: 0, y: 0 }) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 1.25 * 10) / 10; // Luftlinie × 1,25 ≈ Strecke
