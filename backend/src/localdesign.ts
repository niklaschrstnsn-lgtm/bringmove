/* BringMove Local: Vorlagen und Gestaltung des Webseiten-Baukastens (local.ts, localpage.ts).
 * Neue Branche = ein Eintrag in BRANCHES, neues Thema für Übersichtsseiten = ein Eintrag in TOPICS. Schlüssel nie umbenennen, sie stehen in gespeicherten Seiten. */

/** Farbwelten: main hat auf Weiß und auf soft mindestens 4,5:1, weiße Schrift auf main ebenso (WCAG AA, Test local.test.ts) */
export const PALETTES = {
  blau: { name: 'Blau', main: '#1B3FA0', soft: '#E9EDF7' },
  wald: { name: 'Grün', main: '#234A36', soft: '#ECEFE4' },
  rose: { name: 'Rosé', main: '#A83258', soft: '#F8EAEC' },
  ziegel: { name: 'Ziegel', main: '#963A1B', soft: '#F6EBE2' },
  petrol: { name: 'Petrol', main: '#0E5160', soft: '#E4EDEC' },
  pflaume: { name: 'Pflaume', main: '#56295F', soft: '#F1EAF0' },
  honig: { name: 'Honig', main: '#7A5600', soft: '#F8F0D8' },
  schiefer: { name: 'Schiefer', main: '#2A2E33', soft: '#EEEEEC' },
} as const;
export type Palette = keyof typeof PALETTES;

export const FONTS = { klar: 'Klar', klassisch: 'Klassisch', kraeftig: 'Kräftig' } as const;
export type FontId = keyof typeof FONTS;
export const LAYOUTS = { bild: 'Großes Titelbild', geteilt: 'Bild neben Text', ruhig: 'Schlicht, ohne Bild' } as const;
export type LayoutId = keyof typeof LAYOUTS;

export const SECTIONS = {
  about: { name: 'Über uns', title: 'Über uns' },
  hours: { name: 'Öffnungszeiten', title: 'Öffnungszeiten' },
  contact: { name: 'Adresse und Kontakt', title: 'So findest du uns' },
  services: { name: 'Leistungen', title: 'Unsere Leistungen' },
  highlights: { name: 'Produkt-Highlights', title: 'Unsere Highlights' },
  offers: { name: 'Angebote und Neuigkeiten', title: 'Aktuelles' },
  gallery: { name: 'Bildergalerie', title: 'Einblicke' },
  social: { name: 'Social Media', title: 'Folge uns' },
} as const;
export type SectionId = keyof typeof SECTIONS;
/** So viel zeigt die kostenlose Seite. Die Tarife der Läden in der App (shopplans.ts) sind davon unabhängig */
export const LIMITS = { services: 12, highlights: 8, offers: 3, gallery: 12 } as const;

type Branch = { name: string; plural: string; slug: string; schema: string; palette: Palette; font: FontId; layout: LayoutId; highlights: string; tagline: string; ideas: string[]; order?: SectionId[] };
const SHOP: SectionId[] = ['about', 'hours', 'contact', 'social', 'highlights', 'offers', 'services', 'gallery'];
const WORK: SectionId[] = ['about', 'hours', 'contact', 'social', 'services', 'gallery', 'highlights', 'offers'];
/** ideas = Vorschläge zum Antippen im Editor. Sie stehen nie von allein auf der Seite, damit dort nichts Unwahres steht */
export const BRANCHES: Record<string, Branch> = {
  flowers: { name: 'Blumenladen', plural: 'Blumenläden', slug: 'blumenlaeden', schema: 'Florist', palette: 'rose', font: 'klassisch', layout: 'bild', highlights: 'Unsere Blumen', tagline: 'Frische Sträuße für jeden Anlass', ideas: ['Blumensträuße', 'Hochzeitsfloristik', 'Trauerfloristik', 'Topfpflanzen', 'Geschenke', 'Beratung'] },
  bakery: { name: 'Bäckerei', plural: 'Bäckereien', slug: 'baeckereien', schema: 'Bakery', palette: 'honig', font: 'klassisch', layout: 'bild', highlights: 'Aus unserer Backstube', tagline: 'Jeden Morgen frisch gebacken', ideas: ['Brot', 'Brötchen', 'Kuchen und Torten', 'Torten auf Bestellung', 'Kaffee', 'Frühstück'] },
  butcher: { name: 'Metzgerei', plural: 'Metzgereien', slug: 'metzgereien', schema: 'LocalBusiness', palette: 'ziegel', font: 'kraeftig', layout: 'bild', highlights: 'Aus unserer Theke', tagline: 'Fleisch und Wurst aus eigener Herstellung', ideas: ['Fleisch', 'Wurst', 'Mittagstisch', 'Partyservice', 'Grillfleisch'] },
  cafe: { name: 'Café', plural: 'Cafés', slug: 'cafes', schema: 'CafeOrCoffeeShop', palette: 'ziegel', font: 'klassisch', layout: 'bild', highlights: 'Das gibt es bei uns', tagline: 'Kaffee, Kuchen und Zeit füreinander', ideas: ['Frühstück', 'Kaffee', 'Kuchen', 'Mittagessen', 'Plätze draußen'] },
  restaurant: { name: 'Restaurant', plural: 'Restaurants', slug: 'restaurants', schema: 'Restaurant', palette: 'schiefer', font: 'klassisch', layout: 'bild', highlights: 'Aus unserer Küche', tagline: 'Frisch gekocht, herzlich serviert', ideas: ['Mittagstisch', 'Abendkarte', 'Zum Mitnehmen', 'Feiern und Gruppen', 'Plätze draußen'] },
  bike: { name: 'Fahrradladen', plural: 'Fahrradläden', slug: 'fahrradlaeden', schema: 'BikeStore', palette: 'petrol', font: 'kraeftig', layout: 'bild', highlights: 'Räder und Zubehör', tagline: 'Räder, Reparatur und Beratung', ideas: ['Fahrradreparatur', 'Inspektion', 'E-Bikes', 'Kinderräder', 'Gebrauchte Fahrräder', 'Zubehör'] },
  furniture: { name: 'Möbelgeschäft', plural: 'Möbelgeschäfte', slug: 'moebelgeschaefte', schema: 'FurnitureStore', palette: 'schiefer', font: 'klar', layout: 'geteilt', highlights: 'Unsere Möbel', tagline: 'Möbel, die zu dir passen', ideas: ['Sofas', 'Betten', 'Tische und Stühle', 'Gebrauchte Möbel', 'Einrichtungsberatung', 'Aufbau'] },
  electronics: { name: 'Elektronikgeschäft', plural: 'Elektronikgeschäfte', slug: 'elektronikgeschaefte', schema: 'ElectronicsStore', palette: 'blau', font: 'klar', layout: 'geteilt', highlights: 'Unsere Geräte', tagline: 'Technik mit persönlicher Beratung', ideas: ['Handyreparatur', 'Computer', 'Haushaltsgeräte', 'Einrichtung zu Hause', 'Zubehör'] },
  fashion: { name: 'Modegeschäft', plural: 'Modegeschäfte', slug: 'modegeschaefte', schema: 'ClothingStore', palette: 'pflaume', font: 'klassisch', layout: 'geteilt', highlights: 'Neu im Laden', tagline: 'Mode, die dir steht', ideas: ['Damenmode', 'Herrenmode', 'Kindermode', 'Schuhe', 'Änderungsschneiderei', 'Stilberatung'] },
  pets: { name: 'Tierbedarf', plural: 'Geschäfte für Tierbedarf', slug: 'tierbedarf', schema: 'PetStore', palette: 'wald', font: 'kraeftig', layout: 'bild', highlights: 'Für dein Tier', tagline: 'Alles für dein Tier', ideas: ['Futter', 'Zubehör', 'Futterberatung', 'Hundesalon', 'Aquaristik'] },
  books: { name: 'Buchhandlung', plural: 'Buchhandlungen', slug: 'buchhandlungen', schema: 'BookStore', palette: 'petrol', font: 'klassisch', layout: 'geteilt', highlights: 'Unsere Empfehlungen', tagline: 'Bücher, Papier und gute Gespräche', ideas: ['Romane', 'Kinderbücher', 'Bestellservice', 'Schreibwaren', 'Lesungen'] },
  craft: { name: 'Handwerksbetrieb', plural: 'Handwerksbetriebe', slug: 'handwerker', schema: 'HomeAndConstructionBusiness', palette: 'blau', font: 'kraeftig', layout: 'geteilt', highlights: 'Aus unserer Werkstatt', tagline: 'Sauber gearbeitet, pünktlich fertig', ideas: ['Beratung vor Ort', 'Reparatur', 'Renovierung', 'Maßanfertigung', 'Montage', 'Wartung'], order: WORK },
  beauty: { name: 'Friseur und Kosmetik', plural: 'Friseure und Kosmetikstudios', slug: 'friseure-und-kosmetik', schema: 'HealthAndBeautyBusiness', palette: 'pflaume', font: 'klar', layout: 'geteilt', highlights: 'Unsere Pflegeprodukte', tagline: 'Nimm dir Zeit für dich', ideas: ['Damenhaarschnitt', 'Herrenhaarschnitt', 'Farbe', 'Kosmetik', 'Maniküre'], order: WORK },
  services: { name: 'Dienstleister', plural: 'Dienstleister', slug: 'dienstleister', schema: 'ProfessionalService', palette: 'petrol', font: 'klar', layout: 'ruhig', highlights: 'Unsere Angebote', tagline: 'Persönlich und zuverlässig', ideas: ['Beratung', 'Termine nach Vereinbarung', 'Hausbesuche', 'Firmenkunden'], order: WORK },
  other: { name: 'Anderes Geschäft', plural: 'Weitere Geschäfte', slug: 'weitere-geschaefte', schema: 'LocalBusiness', palette: 'blau', font: 'klar', layout: 'bild', highlights: 'Unsere Highlights', tagline: 'Schön, dass du da bist', ideas: ['Beratung', 'Geschenke', 'Bestellservice'] },
};
export const orderOf = (branch: string): SectionId[] => BRANCHES[branch]?.order ?? SHOP;

/** Themen für Übersichten wie /themen/blumenstrauss/darmstadt. Ein Geschäft steht nur dabei, wenn es das Thema selbst unter Leistungen oder Highlights nennt */
export const TOPICS: { slug: string; name: string; match: RegExp }[] = [
  { slug: 'blumenstrauss', name: 'Blumensträuße', match: /strauß|sträuße|strauss/i },
  { slug: 'hochzeitsfloristik', name: 'Hochzeitsfloristik', match: /hochzeit|brautstr/i },
  { slug: 'trauerfloristik', name: 'Trauerfloristik', match: /trauer(floristik|kranz|gesteck)/i },
  { slug: 'brot', name: 'Brot und Brötchen', match: /brot|brötchen/i },
  { slug: 'torten', name: 'Kuchen und Torten', match: /torte|kuchen/i },
  { slug: 'fruehstueck', name: 'Frühstück', match: /frühstück/i },
  { slug: 'mittagstisch', name: 'Mittagstisch', match: /mittag/i },
  { slug: 'partyservice', name: 'Partyservice', match: /partyservice|catering/i },
  { slug: 'fahrradreparatur', name: 'Fahrradreparatur', match: /(fahrrad|rad|bike).{0,12}(reparatur|inspektion|werkstatt)/i },
  { slug: 'e-bikes', name: 'E-Bikes', match: /e-?bike|pedelec/i },
  { slug: 'moebel', name: 'Möbel', match: /möbel|sofa|bett(en)?\b|schrank|tische/i },
  { slug: 'handyreparatur', name: 'Handyreparatur', match: /(handy|smartphone).{0,10}reparatur/i },
  { slug: 'aenderungsschneiderei', name: 'Änderungsschneiderei', match: /änderungsschneider/i },
  { slug: 'renovierung', name: 'Renovierung', match: /renovier|malerarbeit/i },
  { slug: 'geschenke', name: 'Geschenke', match: /geschenk/i },
];
/** Übersichten unter dieser Zahl bleiben erreichbar, stehen aber nicht im Google-Index (keine inhaltsarmen Seiten) */
export const MIN_INDEX = 3;
