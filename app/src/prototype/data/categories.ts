/*
 * Erweiterbares Kategorien-Register des Prototyps.
 * Eine neue Kategorie = ein neuer Eintrag in CATEGORIES: Sie erscheint dann automatisch im passenden Bereich,
 * in der Suche („Entdecken“) und als Einstieg in den KI-Assistenten (seed = vorbefüllte Nachricht).
 */
import type { ProtoIconName } from '../components/ProtoIcon';

export type AreaId = 'market' | 'deliveries' | 'services' | 'shops';
export type Area = { id: AreaId; label: string; short: string; text: string; icon: ProtoIconName; route: string };

export const AREAS: Area[] = [
  { id: 'market', label: 'BringMove Marketplace', short: 'Marktplatz', text: 'Kaufen und verkaufen – privat, gewerblich, lokal', icon: 'tag', route: '/market' },
  { id: 'deliveries', label: 'BringMove Lieferungen', short: 'Lieferungen', text: 'Kurier, Möbeltransport, Einkäufe, Besorgungen', icon: 'truck', route: '/deliveries' },
  { id: 'services', label: 'BringMove Dienstleistungen', short: 'Dienstleistungen', text: 'Handwerker, Reinigung, Garten, Montage, Helfer', icon: 'wrench', route: '/services' },
  { id: 'shops', label: 'BringMove Shops', short: 'Shops', text: 'Blumen, Restaurants, Supermärkte, Läden', icon: 'store', route: '/shops' },
];

/** Fähigkeiten, die Anbieter hinterlegen und die die Anbieter-KI für Vorschläge nutzt */
export type Skill =
  | 'courier' | 'furniture_transport' | 'grocery_delivery' | 'errands' | 'carry'
  | 'craft_kitchen' | 'craft_electric' | 'craft_plumbing' | 'cleaning' | 'garden' | 'assembly' | 'moving' | 'private_help'
  | 'florist' | 'restaurant' | 'grocery_store' | 'retail';

export const SKILL_LABEL: Record<Skill, string> = {
  courier: 'Kurierfahrten', furniture_transport: 'Möbeltransport', grocery_delivery: 'Einkäufe liefern', errands: 'Kleine Besorgungen', carry: 'Tragehilfe',
  craft_kitchen: 'Küchenmontage', craft_electric: 'Elektrik', craft_plumbing: 'Sanitär', cleaning: 'Reinigung', garden: 'Gartenpflege', assembly: 'Möbelmontage',
  moving: 'Umzugshilfe', private_help: 'Private Hilfe', florist: 'Blumen & Sträuße', restaurant: 'Essen', grocery_store: 'Lebensmittel', retail: 'Einzelhandel',
};

export type Category = {
  id: string; area: AreaId; label: string; text: string; icon: ProtoIconName;
  skill: Skill;
  /** Startnachricht für den Assistenten, wenn man die Kachel antippt */
  seed: string;
};

export const CATEGORIES: Category[] = [
  // Lieferungen
  { id: 'courier', area: 'deliveries', label: 'Kurierfahrt', text: 'Pakete, Dokumente, Schlüssel – noch heute', icon: 'box', skill: 'courier', seed: 'Ich möchte heute ein kleines Paket in der Stadt zustellen lassen.' },
  { id: 'furniture', area: 'deliveries', label: 'Möbeltransport', text: 'Sofa, Schrank, Waschmaschine – mit Helfer', icon: 'sofa', skill: 'furniture_transport', seed: 'Ich brauche einen Transport für ein Sofa.' },
  { id: 'groceries_delivery', area: 'deliveries', label: 'Einkäufe liefern', text: 'Vom Supermarkt oder Wochenmarkt zu dir', icon: 'basket', skill: 'grocery_delivery', seed: 'Ich möchte Lebensmittel bestellen.' },
  { id: 'bike', area: 'deliveries', label: 'Fahrradlieferung', text: 'Schnell und leise – bis ca. 15 kg', icon: 'bike', skill: 'courier', seed: 'Ich möchte etwas Kleines per Fahrrad liefern lassen.' },
  { id: 'car', area: 'deliveries', label: 'Autolieferung', text: 'Für Größeres und weitere Strecken', icon: 'car', skill: 'courier', seed: 'Ich brauche eine Lieferung mit dem Auto.' },
  { id: 'errands', area: 'deliveries', label: 'Kleine Besorgungen', text: 'Apotheke, Post, Reinigung abholen', icon: 'bag', skill: 'errands', seed: 'Kann jemand für mich etwas aus der Apotheke abholen?' },
  // Dienstleistungen
  { id: 'craftsman', area: 'services', label: 'Handwerker', text: 'Küche, Elektrik, Sanitär, Reparaturen', icon: 'hammer', skill: 'craft_kitchen', seed: 'Ich brauche einen Handwerker für meine Küche.' },
  { id: 'cleaning', area: 'services', label: 'Reinigung', text: 'Wohnung, Fenster, Endreinigung', icon: 'sparkles', skill: 'cleaning', seed: 'Ich brauche eine Reinigung für meine Wohnung.' },
  { id: 'garden', area: 'services', label: 'Gartenpflege', text: 'Rasen, Hecke, Laub – einmalig oder regelmäßig', icon: 'sprout', skill: 'garden', seed: 'Ich brauche jemanden, der meinen Garten pflegt.' },
  { id: 'assembly', area: 'services', label: 'Möbelmontage', text: 'Aufbauen, abbauen, an die Wand bringen', icon: 'wrench', skill: 'assembly', seed: 'Ich brauche Hilfe beim Tragen und Aufbauen von Möbeln.' },
  { id: 'moving', area: 'services', label: 'Umzugshilfe', text: 'Tragen, Packen, Transporter mit Fahrer', icon: 'users', skill: 'moving', seed: 'Ich brauche Umzugshelfer für eine kleine Wohnung.' },
  { id: 'helpers', area: 'services', label: 'Private Helfer', text: 'Nachbarschaftshilfe, Einkaufen, Begleitung', icon: 'heart', skill: 'private_help', seed: 'Ich suche einen privaten Helfer, der mir beim Einkaufen hilft.' },
  { id: 'electric', area: 'services', label: 'Elektriker', text: 'Lampen, Steckdosen, Herd anschließen', icon: 'zap', skill: 'craft_electric', seed: 'Ich brauche einen Elektriker, der meinen Herd anschließt.' },
  // Shops
  { id: 'florist', area: 'shops', label: 'Blumenläden', text: 'Sträuße und Pflanzen – heute geliefert', icon: 'flower', skill: 'florist', seed: 'Ich möchte meiner Mutter heute 20 rote Rosen schicken. Mein Budget beträgt 40 Euro.' },
  { id: 'restaurant', area: 'shops', label: 'Restaurants', text: 'Essen aus deiner Nachbarschaft', icon: 'utensils', skill: 'restaurant', seed: 'Ich möchte heute Abend Essen bestellen.' },
  { id: 'supermarket', area: 'shops', label: 'Supermärkte', text: 'Wocheneinkauf, Getränke, Bio', icon: 'cart', skill: 'grocery_store', seed: 'Ich möchte Lebensmittel bestellen.' },
  { id: 'retail', area: 'shops', label: 'Lokale Händler', text: 'Möbel, Bücher, Werkzeug, Geschenke', icon: 'store', skill: 'retail', seed: 'Ich möchte ein Sofa kaufen und nach Hause liefern lassen.' },
];

export const categoriesOf = (area: AreaId) => CATEGORIES.filter(c => c.area === area);
export const areaOf = (id: AreaId) => AREAS.find(a => a.id === id)!;

/* ---------- Ausbaustufe (Plan v3): was zum Marktstart Darmstadt gehört, was später kommt, was Zielbild ist ---------- */
export type Stage = 'start' | 'later' | 'vision';
export const STAGE_LABEL: Record<Stage, string> = { start: 'Marktstart Darmstadt', later: 'später', vision: 'Zielbild' };
const CAT_STAGE: Record<string, Stage> = { furniture: 'start', assembly: 'start', helpers: 'vision', restaurant: 'vision', supermarket: 'vision', groceries_delivery: 'vision' };
export const stageOfCategory = (id: string): Stage => CAT_STAGE[id] ?? 'later';
const AREA_STAGE: Record<AreaId, Stage> = { market: 'start', deliveries: 'start', services: 'start', shops: 'later' };
export const stageOfArea = (id: AreaId): Stage => AREA_STAGE[id];
/** Kurztext für Bereiche, die nur teilweise zum Start gehören */
export const AREA_STAGE_NOTE: Partial<Record<AreaId, string>> = { deliveries: 'zum Start nur Möbel & Großes', services: 'zum Start nur Möbelmontage' };
export const stageOfSkill = (s: Skill): Stage => (s === 'furniture_transport' || s === 'assembly' ? 'start' : s === 'restaurant' || s === 'grocery_store' || s === 'private_help' || s === 'grocery_delivery' ? 'vision' : 'later');
