/* Beispiel-Inserate für den Marketplace (frei erfunden) und offene Anfragen anderer Beispiel-Kunden für den Anbieterbereich. */
import type { ProtoIconName } from '../components/ProtoIcon';
import type { Skill } from './categories';
import type { Slot } from './providers';

export type SellerType = 'private' | 'business' | 'local';
export const SELLER_LABEL: Record<SellerType, string> = { private: 'Privat', business: 'Gewerblich', local: 'Lokales Geschäft' };

export type Listing = {
  id: string; title: string; price: number; negotiable?: boolean; sellerType: SellerType; seller: string; district: string;
  x: number; y: number; size: 'XS' | 'S' | 'M' | 'L'; icon: ProtoIconName; color: string; condition: string; text: string; category: string;
  mine?: boolean;
};

export const LISTINGS: Listing[] = [
  { id: 'l-sofa', title: 'Ecksofa, grau, wie neu', price: 380, negotiable: true, sellerType: 'private', seller: 'Katrin (privat)', district: 'Eberstadt', x: -1.0, y: 5.2, size: 'L', icon: 'sofa', color: '#475569', condition: 'Sehr gut', text: 'Ecksofa 260 × 180 cm, Bezug abnehmbar, Nichtraucher. Muss abgeholt werden – oder BringMove liefert.', category: 'Möbel' },
  { id: 'l-sofa2', title: '3-Sitzer-Sofa „Lund“, neu', price: 649, sellerType: 'local', seller: 'Wohnwerk Möbel', district: 'Weiterstadt', x: -5.5, y: -4.0, size: 'L', icon: 'sofa', color: '#334155', condition: 'Neu', text: 'Stoff anthrazit, 214 cm. Lieferung und Aufbau über BringMove buchbar.', category: 'Möbel' },
  { id: 'l-wardrobe', title: 'Kleiderschrank, 3 Türen, weiß', price: 120, negotiable: true, sellerType: 'private', seller: 'Daniel (privat)', district: 'Arheilgen', x: 1.6, y: -4.6, size: 'L', icon: 'grid', color: '#64748B', condition: 'Gut', text: '150 × 236 cm, bereits zerlegt, Anleitung und Schrauben dabei. Abholung im 1. Stock.', category: 'Möbel' },
  { id: 'l-bike', title: 'Citybike 28 Zoll, 7 Gänge', price: 190, negotiable: true, sellerType: 'private', seller: 'Tom (privat)', district: 'Bessungen', x: -1.4, y: 1.9, size: 'M', icon: 'bike', color: '#0F766E', condition: 'Gut', text: 'Frisch gewartet, neue Bremsbeläge, mit Schloss.', category: 'Fahrrad & Sport' },
  { id: 'l-washer', title: 'Waschmaschine 7 kg, A+++', price: 220, sellerType: 'business', seller: 'Elektro-Second-Hand Müller', district: 'Griesheim', x: -6.0, y: 0.8, size: 'L', icon: 'washer', color: '#1D4ED8', condition: 'Geprüft, 6 Monate Gewährleistung', text: 'Generalüberholt, Anschluss auf Wunsch.', category: 'Elektrogeräte' },
  { id: 'l-monitor', title: '27"-Monitor 4K', price: 160, sellerType: 'private', seller: 'Jana (privat)', district: 'Innenstadt', x: 0.3, y: 0.4, size: 'S', icon: 'monitor', color: '#1E293B', condition: 'Sehr gut', text: 'Mit HDMI-Kabel und Originalkarton.', category: 'Elektronik' },
  { id: 'l-shelf', title: 'Regal Eiche massiv', price: 75, negotiable: true, sellerType: 'private', seller: 'Familie R. (privat)', district: 'Arheilgen', x: 1.8, y: -5.0, size: 'L', icon: 'grid', color: '#92400E', condition: 'Gebrauchsspuren', text: '180 × 80 cm, zerlegbar.', category: 'Möbel' },
  { id: 'l-plant', title: 'Monstera im Keramiktopf', price: 42, sellerType: 'local', seller: 'Grünzeug Blumen & Pflanzen', district: 'Martinsviertel', x: 2.9, y: -2.6, size: 'M', icon: 'sprout', color: '#15803D', condition: 'Neu', text: 'ca. 70 cm hoch, gesund und kräftig.', category: 'Pflanzen' },
  { id: 'l-drill', title: 'Akku-Bohrschrauber 18 V', price: 89, sellerType: 'local', seller: 'Werkzeug Weber', district: 'Arheilgen', x: 1.8, y: -5.2, size: 'S', icon: 'wrench', color: '#9A3412', condition: 'Neu', text: 'Mit 2 Akkus und Koffer.', category: 'Werkzeug' },
  { id: 'l-kids', title: 'Kinderwagen 2-in-1', price: 140, sellerType: 'private', seller: 'Miriam (privat)', district: 'Kranichstein', x: 3.5, y: -3.2, size: 'L', icon: 'baby', color: '#BE185D', condition: 'Gut', text: 'Wanne und Sportsitz, Regenschutz dabei.', category: 'Familie & Kind' },
  { id: 'l-books', title: 'Kiste Romane (30 Stück)', price: 0, sellerType: 'private', seller: 'Peter (privat)', district: 'Johannesviertel', x: 1.1, y: -0.6, size: 'S', icon: 'book', color: '#6D28D9', condition: 'Gebraucht', text: 'Zu verschenken – bitte zeitnah abholen.', category: 'Bücher' },
];

/** Offene Anfragen anderer (erfundener) Kunden – Futter für „Für dich vorgeschlagen“ im Anbieterbereich */
export type OpenRequest = {
  id: string; title: string; text: string; skill: Skill; customer: string; district: string; x: number; y: number;
  slot: Slot; size?: 'XS' | 'S' | 'M' | 'L'; hours?: number; budget?: number; createdMinAgo: number; icon: ProtoIconName;
  /** von der Kundin im Prototyp selbst gestellt */
  own?: boolean;
};

export const OPEN_REQUESTS: OpenRequest[] = [
  { id: 'r-post', title: 'Paket zur Packstation bringen', text: 'Kleines Paket (2 kg), heute Nachmittag.', skill: 'courier', customer: 'Herr D.', district: 'Innenstadt', x: 0.6, y: 0.3, slot: '14–16 Uhr', size: 'S', budget: 8, createdMinAgo: 6, icon: 'box' },
  { id: 'r-market', title: 'Einkauf vom Wochenmarkt', text: 'Obst, Gemüse, Brot – Liste liegt bei.', skill: 'grocery_delivery', customer: 'Frau P.', district: 'Martinsviertel', x: 2.4, y: -1.9, slot: '12–14 Uhr', size: 'M', budget: 12, createdMinAgo: 14, icon: 'basket' },
  { id: 'r-pharmacy', title: 'Rezept in der Apotheke abholen', text: 'Rezept wird beim Abholen übergeben.', skill: 'errands', customer: 'Frau S.', district: 'Bessungen', x: -1.3, y: 1.7, slot: '16–18 Uhr', size: 'XS', budget: 7, createdMinAgo: 3, icon: 'bag' },
  { id: 'r-fridge', title: 'Kühlschrank in den 3. Stock tragen', text: 'Kein Aufzug, 2 Personen nötig.', skill: 'carry', customer: 'Familie K.', district: 'Bessungen', x: -1.8, y: 2.4, slot: '18–20 Uhr', size: 'L', hours: 1, budget: 60, createdMinAgo: 25, icon: 'users' },
  { id: 'r-hedge', title: 'Hecke schneiden (ca. 15 m)', text: 'Reihenhausgarten, Grünschnitt bitte mitnehmen.', skill: 'garden', customer: 'Herr L.', district: 'Eberstadt', x: -0.8, y: 4.9, slot: '14–16 Uhr', hours: 3, budget: 130, createdMinAgo: 40, icon: 'sprout' },
  { id: 'r-wardrobe', title: 'Kleiderschrank aufbauen', text: 'Schrank mit 3 Türen, Anleitung vorhanden.', skill: 'assembly', customer: 'Frau T.', district: 'Johannesviertel', x: 1.0, y: -0.8, slot: '16–18 Uhr', hours: 2, budget: 70, createdMinAgo: 9, icon: 'wrench' },
  { id: 'r-kitchen', title: 'Küchenzeile anschließen und ausrichten', text: 'Neue Küche, 2,80 m, Spüle und Herd anschließen.', skill: 'craft_kitchen', customer: 'Herr A.', district: 'Nord', x: 0.4, y: -3.0, slot: '14–16 Uhr', hours: 4, budget: 260, createdMinAgo: 55, icon: 'hammer' },
  { id: 'r-bouquet', title: 'Geburtstagsstrauß, bunt, ca. 35 €', text: 'Lieferung morgen Mittag, mit Karte.', skill: 'florist', customer: 'Frau N.', district: 'Innenstadt', x: 0.5, y: 0.7, slot: '12–14 Uhr', size: 'S', budget: 35, createdMinAgo: 12, icon: 'flower' },
  { id: 'r-clean', title: 'Endreinigung 2-Zimmer-Wohnung', text: '55 m², Übergabe am Freitag.', skill: 'cleaning', customer: 'Frau H.', district: 'Kranichstein', x: 3.3, y: -3.0, slot: '12–14 Uhr', hours: 5, budget: 190, createdMinAgo: 70, icon: 'sparkles' },
];
