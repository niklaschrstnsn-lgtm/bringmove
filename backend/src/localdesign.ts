/* BringMove Local: Vorlagen und Gestaltung des Webseiten-Baukastens (local.ts, localpage.ts).
 * Neue Branche = ein Eintrag in BRANCHES, neues Thema für Übersichtsseiten = ein Eintrag in TOPICS. Schlüssel nie umbenennen, sie stehen in gespeicherten Seiten. */
import type { IconId } from './localicons.ts';

/** Farbwelten nach den Vorlagen des Eigentümers (24.12.2026). main = Schrift und Symbole auf hellem Grund, soft = helle Fläche, btn/on = Knopf und Schrift darauf,
 *  deep = dunkle Fläche für Titelbild, Banner und Fuß (Schrift weiß), hero = Titelbild dunkel oder hell, band = Leiste mit den Vorteilen dunkel,
 *  top = Kopfzeile dunkel, ban/onBan = farbiges Banner und Schrift darauf (sonst deep und weiß).
 *  Alle Paare erreichen mindestens 4,5:1 (WCAG AA, Test local.test.ts) */
export type Colors = { name: string; main: string; soft: string; btn: string; on: string; deep: string; hero: 'dark' | 'light'; band?: boolean; top?: boolean; ban?: string; onBan?: string };
const W = '#FFFFFF';
export const PALETTES = {
  blau: { name: 'Blau', main: '#1B3FA0', soft: '#E9EDF7', btn: '#1B57D0', on: W, deep: '#0B1F4D', hero: 'dark' },
  himmel: { name: 'Hellblau', main: '#0B5FC4', soft: '#EAF3FE', btn: '#0F6BDC', on: W, deep: '#0B2F66', hero: 'dark', top: true, ban: '#0F4FAE' },
  nacht: { name: 'Nachtblau', main: '#1658C9', soft: '#EDF2FB', btn: '#1B66E0', on: W, deep: '#0A1226', hero: 'dark', band: true, top: true, ban: '#12389A' },
  petrol: { name: 'Petrol', main: '#0E5160', soft: '#E4EDEC', btn: '#0F6B7F', on: W, deep: '#07303A', hero: 'dark' },
  wald: { name: 'Grün', main: '#234A36', soft: '#ECEFE4', btn: '#2E6B47', on: W, deep: '#16321F', hero: 'dark' },
  wiese: { name: 'Hellgrün', main: '#2B7A1E', soft: '#EEF7E8', btn: '#2B7F1F', on: W, deep: '#1C4A14', hero: 'dark', ban: '#2B7F1F' },
  gold: { name: 'Grün und Gold', main: '#1F4A3A', soft: '#EEF2EC', btn: '#E3B15B', on: '#1B1405', deep: '#0E2A22', hero: 'dark', band: true, top: true },
  honig: { name: 'Honig', main: '#7A5600', soft: '#F8F0D8', btn: '#E9B949', on: '#2A1D00', deep: '#3A2A08', hero: 'dark' },
  brot: { name: 'Karamell', main: '#7B4A1C', soft: '#FBF3E8', btn: '#EDBE84', on: '#2B1704', deep: '#36200F', hero: 'dark', top: true, ban: '#F3D9B4', onBan: '#2B1704' },
  braun: { name: 'Braun', main: '#7A4320', soft: '#F7EFE7', btn: '#7A4320', on: W, deep: '#3B2212', hero: 'light', ban: '#EAD3B5', onBan: '#3B2212' },
  orange: { name: 'Orange', main: '#A84400', soft: '#FEF3E9', btn: '#F58220', on: '#231000', deep: '#3A1D08', hero: 'dark', ban: '#F58220', onBan: '#231000' },
  ziegel: { name: 'Ziegel', main: '#963A1B', soft: '#F6EBE2', btn: '#B5451F', on: W, deep: '#3D160A', hero: 'dark' },
  rot: { name: 'Dunkelrot', main: '#A91D1D', soft: '#FBEFEC', btn: '#C62424', on: W, deep: '#2E0F0C', hero: 'dark', top: true },
  signal: { name: 'Hellrot', main: '#C0102C', soft: '#FDF0F1', btn: '#D0122F', on: W, deep: '#5A0A17', hero: 'light', ban: '#C0102C' },
  rose: { name: 'Rosé', main: '#A83258', soft: '#F8EAEC', btn: '#B8386A', on: W, deep: '#4A1228', hero: 'light', ban: '#A83258' },
  rosa: { name: 'Rosa', main: '#B0206A', soft: '#FDF0F6', btn: '#F178B6', on: '#2B0716', deep: '#5B1038', hero: 'light', ban: '#F6C3DD', onBan: '#3D0A25' },
  pink: { name: 'Schwarz und Pink', main: '#B01E66', soft: '#FDEEF5', btn: '#F26AA8', on: '#2B0716', deep: '#1E1216', hero: 'dark', top: true, ban: '#A8447A' },
  pflaume: { name: 'Pflaume', main: '#56295F', soft: '#F1EAF0', btn: '#7A3A87', on: W, deep: '#2C1232', hero: 'dark' },
  schiefer: { name: 'Schiefer', main: '#2A2E33', soft: '#EEEEEC', btn: '#4A5F7A', on: W, deep: '#1A1D21', hero: 'dark' },
} as const satisfies Record<string, Colors>;
export type Palette = keyof typeof PALETTES;

export const FONTS = { klar: 'Klar', klassisch: 'Klassisch', kraeftig: 'Kräftig' } as const;
export type FontId = keyof typeof FONTS;
export const LAYOUTS = { bild: 'Großes Titelbild', geteilt: 'Bild neben Text', ruhig: 'Schlicht, ohne Bild' } as const;
export type LayoutId = keyof typeof LAYOUTS;
/** Der farbige Knopf im Kopf, im Titelbild und in den Bannern. Nur, was heute wirklich geht */
export const ACTIONS = { call: 'Anrufen', whatsapp: 'WhatsApp', mail: 'E-Mail schreiben', route: 'Route planen' } as const;
export type ActionId = keyof typeof ACTIONS;
export const ACTION_LABEL: Record<ActionId, string> = { call: 'Jetzt anrufen', whatsapp: 'Per WhatsApp schreiben', mail: 'Nachricht schreiben', route: 'Route planen' };

export const SECTIONS = {
  about: { name: 'Über uns', title: 'Über uns' },
  services: { name: 'Leistungen', title: 'Unsere Leistungen' },
  highlights: { name: 'Produkte', title: 'Unsere Produkte' },
  offers: { name: 'Angebote und Neuigkeiten', title: 'Aktuelles' },
  gallery: { name: 'Bildergalerie', title: 'Einblicke' },
  hours: { name: 'Öffnungszeiten', title: 'Öffnungszeiten' },
  contact: { name: 'Adresse und Kontakt', title: 'So findest du uns' },
  social: { name: 'Social Media', title: 'Folge uns' },
} as const;
export type SectionId = keyof typeof SECTIONS;
/** So viel zeigt die kostenlose Seite. Die Tarife der Läden in der App (shopplans.ts) sind davon unabhängig */
export const LIMITS = { services: 12, highlights: 8, offers: 3, gallery: 12, perks: 4 } as const;

type Idea = [name: string, icon: IconId];
type Branch = { name: string; plural: string; slug: string; schema: string; palette: Palette; font: FontId; layout: LayoutId; icon: IconId; headline: string; tagline: string; services: string; highlights: string; closing: string; ideas: Idea[]; perks: Idea[]; order?: SectionId[] };
const SHOP: SectionId[] = ['about', 'services', 'highlights', 'offers', 'gallery', 'hours', 'contact', 'social'];
/** ideas (Leistungen) und perks (Vorteile) = Vorschläge zum Antippen im Editor. Sie stehen nie von allein auf der Seite, damit dort nichts Unwahres steht.
 *  headline = Werbespruch ohne Tatsachenbehauptung, beim Anlegen vorausgefüllt; closing = Banner am Ende, wenn das Geschäft nichts Eigenes schreibt */
export const BRANCHES: Record<string, Branch> = {
  beauty: { name: 'Friseur und Kosmetik', plural: 'Friseure und Kosmetikstudios', slug: 'friseure-und-kosmetik', schema: 'HealthAndBeautyBusiness', palette: 'pink', font: 'klar', layout: 'bild', icon: 'scissors', headline: 'Perfekte Frisur. Stil, der begeistert.', tagline: 'Moderne Schnitte, persönliche Beratung und individuelle Looks', services: 'Unsere Leistungen', highlights: 'Unsere Pflegeprodukte', closing: 'Zeit für eine neue Frisur?',
    ideas: [['Haarschnitt', 'scissors'], ['Coloration', 'palette'], ['Styling', 'sparkles'], ['Bartpflege', 'scissors'], ['Kosmetik', 'gem'], ['Hochzeitsfrisuren', 'heart']], perks: [['Moderne Schnitte', 'scissors'], ['Persönliche Beratung', 'star'], ['Hochwertige Pflege', 'heart'], ['Termine auch kurzfristig', 'calendar-check'], ['Ohne Termin', 'clock']] },
  butcher: { name: 'Metzgerei', plural: 'Metzgereien', slug: 'metzgereien', schema: 'LocalBusiness', palette: 'rot', font: 'klar', layout: 'bild', icon: 'beef', headline: 'Frisch. Herzhaft. Lecker.', tagline: 'Fleisch- und Wurstspezialitäten mit Liebe zum Handwerk', services: 'Unser Sortiment', highlights: 'Aus unserer Theke', closing: 'Frisch aus der Theke',
    ideas: [['Fleisch', 'beef'], ['Wurstwaren', 'ham'], ['Schinken', 'ham'], ['Grillspezialitäten', 'utensils'], ['Mittagstisch', 'soup'], ['Partyservice', 'concierge-bell']], perks: [['Regionale Ware', 'map-pin'], ['Täglich frisch', 'leaf'], ['Eigene Herstellung', 'award'], ['Metzger mit Herz', 'heart'], ['Vorbestellung möglich', 'phone']] },
  bike: { name: 'Fahrradladen', plural: 'Fahrradläden', slug: 'fahrradlaeden', schema: 'BikeStore', palette: 'himmel', font: 'klar', layout: 'bild', icon: 'bike', headline: 'Fahrräder. Service. Leidenschaft.', tagline: 'Für Alltag, Sport und Abenteuer', services: 'Service und Leistungen', highlights: 'Unsere Räder', closing: 'Fit für die nächste Tour?',
    ideas: [['Fahrradreparatur', 'wrench'], ['Inspektion', 'shield-check'], ['E-Bikes', 'bike'], ['Kinderräder', 'bike'], ['Gebrauchte Fahrräder', 'recycle'], ['Zubehör', 'hard-hat']], perks: [['Große Auswahl', 'bike'], ['Eigene Werkstatt', 'wrench'], ['Zubehör', 'hard-hat'], ['Persönliche Beratung', 'thumbs-up'], ['Probefahrt möglich', 'star']] },
  furniture: { name: 'Möbelgeschäft', plural: 'Möbelgeschäfte', slug: 'moebelgeschaefte', schema: 'FurnitureStore', palette: 'braun', font: 'klar', layout: 'bild', icon: 'sofa', headline: 'Wohnen. Leben. Wohlfühlen.', tagline: 'Möbel und Wohnideen für dein Zuhause', services: 'Unsere Kategorien', highlights: 'Unsere Möbel', closing: 'Wohnträume beginnen hier',
    ideas: [['Wohnzimmer', 'sofa'], ['Schlafzimmer', 'bed'], ['Esszimmer', 'utensils'], ['Büro', 'briefcase-business'], ['Lampen', 'lamp'], ['Gebrauchte Möbel', 'recycle']], perks: [['Ausstellung vor Ort', 'house'], ['Gute Verarbeitung', 'gem'], ['Lieferung möglich', 'truck'], ['Persönliche Beratung', 'heart'], ['Aufbau möglich', 'wrench']] },
  restaurant: { name: 'Restaurant', plural: 'Restaurants', slug: 'restaurants', schema: 'Restaurant', palette: 'gold', font: 'klar', layout: 'bild', icon: 'utensils', headline: 'Genuss erleben.', tagline: 'Frisch gekocht und mit Liebe serviert', services: 'Unsere Speisekarte', highlights: 'Aus unserer Küche', closing: 'Herzlich willkommen',
    ideas: [['Vorspeisen', 'soup'], ['Hauptgerichte', 'utensils'], ['Desserts', 'cake'], ['Getränke', 'coffee'], ['Mittagstisch', 'clock'], ['Feiern und Gruppen', 'users']], perks: [['Regionale Küche', 'utensils'], ['Frische Zutaten', 'concierge-bell'], ['Plätze draußen', 'leaf'], ['Auch zum Mitnehmen', 'package'], ['Vegetarische Gerichte', 'leaf']] },
  pets: { name: 'Tierbedarf', plural: 'Geschäfte für Tierbedarf', slug: 'tierbedarf', schema: 'PetStore', palette: 'wiese', font: 'klar', layout: 'bild', icon: 'paw-print', headline: 'Alles für dein Haustier.', tagline: 'Futter, Zubehör und mehr für ein glückliches Tierleben', services: 'Unser Sortiment', highlights: 'Unsere Produkte', closing: 'Glückliche Tiere. Zufriedene Besitzer.',
    ideas: [['Hundefutter', 'bone'], ['Katzenfutter', 'fish'], ['Zubehör', 'tag'], ['Spielzeug', 'star'], ['Futterberatung', 'heart'], ['Hundesalon', 'scissors']], perks: [['Große Auswahl', 'paw-print'], ['Tiergerecht', 'heart'], ['Lieferung möglich', 'truck'], ['Persönliche Beratung', 'star'], ['Hunde willkommen', 'bone']] },
  pharmacy: { name: 'Apotheke', plural: 'Apotheken', slug: 'apotheken', schema: 'Pharmacy', palette: 'signal', font: 'klar', layout: 'bild', icon: 'pill', headline: 'Gesundheit. Unser Service.', tagline: 'Persönlich. Kompetent. Nah.', services: 'Unsere Leistungen', highlights: 'Aus unserem Sortiment', closing: 'Fragen zur Gesundheit?',
    ideas: [['Medikamente', 'pill'], ['Kosmetik', 'sparkles'], ['Naturheilkunde', 'leaf'], ['Gesundheitsberatung', 'stethoscope'], ['Botendienst', 'truck'], ['Impfungen', 'syringe']], perks: [['Persönliche Beratung', 'users'], ['Vorbestellen möglich', 'phone'], ['Botendienst', 'truck'], ['Barrierefreier Zugang', 'accessibility'], ['E-Rezept', 'smartphone']] },
  electronics: { name: 'Elektronikgeschäft', plural: 'Elektronikgeschäfte', slug: 'elektronikgeschaefte', schema: 'ElectronicsStore', palette: 'nacht', font: 'klar', layout: 'bild', icon: 'monitor', headline: 'Technik, die begeistert.', tagline: 'Geräte, Zubehör und persönliche Beratung', services: 'Unsere Leistungen', highlights: 'Unsere Highlights', closing: 'Fragen zur Technik?',
    ideas: [['Handyreparatur', 'smartphone'], ['Computer', 'monitor'], ['Kopfhörer und Audio', 'headphones'], ['Haushaltsgeräte', 'package'], ['Einrichtung zu Hause', 'house'], ['Zubehör', 'tag']], perks: [['Bekannte Marken', 'star'], ['Fachberatung', 'shield-check'], ['Lieferung möglich', 'truck'], ['Reparatur-Service', 'wrench'], ['Gebrauchte Geräte', 'recycle']] },
  fashion: { name: 'Modegeschäft', plural: 'Modegeschäfte', slug: 'modegeschaefte', schema: 'ClothingStore', palette: 'rosa', font: 'klar', layout: 'bild', icon: 'shirt', headline: 'Mode, die zu dir passt.', tagline: 'Trendig. Stilvoll. Zeitlos.', services: 'Unsere Mode', highlights: 'Neu im Laden', closing: 'Stil beginnt mit einer Idee.',
    ideas: [['Damenmode', 'shirt'], ['Herrenmode', 'shirt'], ['Kindermode', 'shirt'], ['Schuhe', 'tag'], ['Änderungsschneiderei', 'scissors'], ['Stilberatung', 'sparkles']], perks: [['Modetrends', 'shirt'], ['Gute Qualität', 'gem'], ['Persönliche Beratung', 'heart'], ['Geschenkideen', 'gift'], ['Änderungen vor Ort', 'scissors']] },
  diy: { name: 'Baumarkt', plural: 'Baumärkte', slug: 'baumaerkte', schema: 'HardwareStore', palette: 'orange', font: 'klar', layout: 'bild', icon: 'hammer', headline: 'Bauen. Renovieren. Gestalten.', tagline: 'Alles für dein Zuhause und dein nächstes Projekt', services: 'Unser Sortiment', highlights: 'Unsere Produkte', closing: 'Das nächste Projekt wartet',
    ideas: [['Werkzeug', 'drill'], ['Farben', 'paint-roller'], ['Holz und Baustoffe', 'package'], ['Garten', 'leaf'], ['Elektro und Licht', 'lightbulb'], ['Zuschnitt', 'hammer']], perks: [['Große Auswahl', 'house'], ['Faire Preise', 'tag'], ['Lieferung möglich', 'truck'], ['Fachberatung', 'wrench'], ['Parkplätze', 'car']] },
  bakery: { name: 'Bäckerei', plural: 'Bäckereien', slug: 'baeckereien', schema: 'Bakery', palette: 'brot', font: 'klar', layout: 'bild', icon: 'croissant', headline: 'Handwerk. Duft. Genuss.', tagline: 'Backwaren, mit Liebe gebacken', services: 'Unser Sortiment', highlights: 'Aus unserer Backstube', closing: 'Frisch aus der Backstube',
    ideas: [['Brot', 'wheat'], ['Brötchen', 'croissant'], ['Kuchen', 'cake'], ['Torten auf Bestellung', 'cake'], ['Kaffee', 'coffee'], ['Frühstück', 'coffee']], perks: [['Täglich frisch', 'wheat'], ['Regionale Zutaten', 'heart'], ['Eigene Backstube', 'star'], ['Mit Café', 'coffee'], ['Vorbestellung möglich', 'phone']] },
  vet: { name: 'Tierarztpraxis', plural: 'Tierarztpraxen', slug: 'tieraerzte', schema: 'VeterinaryCare', palette: 'wiese', font: 'klar', layout: 'bild', icon: 'stethoscope', headline: 'Gesundheit für dein Tier.', tagline: 'Kompetent. Freundlich. Nah.', services: 'Unsere Leistungen', highlights: 'Aus unserer Praxis', closing: 'Mit Herz für Tiere',
    ideas: [['Allgemeine Untersuchung', 'stethoscope'], ['Behandlung', 'hand-heart'], ['Operationen', 'shield-check'], ['Impfungen', 'syringe'], ['Beratung', 'paw-print'], ['Hausbesuche', 'house']], perks: [['Allgemeine Medizin', 'paw-print'], ['Impfungen', 'syringe'], ['Diagnostik', 'stethoscope'], ['Tierwohl', 'heart'], ['Termine nach Absprache', 'calendar-check']] },
  flowers: { name: 'Blumenladen', plural: 'Blumenläden', slug: 'blumenlaeden', schema: 'Florist', palette: 'rose', font: 'klassisch', layout: 'bild', icon: 'flower-2', headline: 'Blumen, die Freude machen.', tagline: 'Sträuße und Pflanzen für jeden Anlass', services: 'Unsere Leistungen', highlights: 'Unsere Blumen', closing: 'Ein Strauß sagt mehr als Worte',
    ideas: [['Blumensträuße', 'flower-2'], ['Hochzeitsfloristik', 'heart'], ['Trauerfloristik', 'flower-2'], ['Topfpflanzen', 'leaf'], ['Geschenke', 'gift'], ['Beratung', 'users']], perks: [['Täglich frisch', 'leaf'], ['Von Hand gebunden', 'flower-2'], ['Lieferung möglich', 'truck'], ['Persönliche Beratung', 'heart'], ['Vorbestellung möglich', 'phone']] },
  cafe: { name: 'Café', plural: 'Cafés', slug: 'cafes', schema: 'CafeOrCoffeeShop', palette: 'brot', font: 'klassisch', layout: 'bild', icon: 'coffee', headline: 'Kaffee, Kuchen und Zeit.', tagline: 'Schön, dass du da bist', services: 'Das gibt es bei uns', highlights: 'Aus unserer Vitrine', closing: 'Zeit für eine Pause?',
    ideas: [['Frühstück', 'croissant'], ['Kaffee', 'coffee'], ['Kuchen', 'cake'], ['Mittagessen', 'soup'], ['Plätze draußen', 'leaf']], perks: [['Hausgemachte Kuchen', 'cake'], ['Frisch gerösteter Kaffee', 'coffee'], ['Plätze draußen', 'leaf'], ['Auch zum Mitnehmen', 'package'], ['Hunde willkommen', 'paw-print']] },
  books: { name: 'Buchhandlung', plural: 'Buchhandlungen', slug: 'buchhandlungen', schema: 'BookStore', palette: 'petrol', font: 'klassisch', layout: 'bild', icon: 'book-open', headline: 'Geschichten, die bleiben.', tagline: 'Bücher, Papier und gute Gespräche', services: 'Unser Sortiment', highlights: 'Unsere Empfehlungen', closing: 'Welches Buch darf es sein?',
    ideas: [['Romane', 'book-open'], ['Kinderbücher', 'star'], ['Bestellservice', 'package'], ['Schreibwaren', 'tag'], ['Lesungen', 'users']], perks: [['Persönliche Empfehlungen', 'heart'], ['Bestellung zum nächsten Tag', 'package'], ['Leseecke', 'sofa'], ['Geschenkideen', 'gift']] },
  craft: { name: 'Handwerksbetrieb', plural: 'Handwerksbetriebe', slug: 'handwerker', schema: 'HomeAndConstructionBusiness', palette: 'blau', font: 'klar', layout: 'bild', icon: 'hammer', headline: 'Handwerk, auf das Verlass ist.', tagline: 'Von der Beratung bis zum fertigen Ergebnis', services: 'Unsere Leistungen', highlights: 'Aus unserer Werkstatt', closing: 'Ein Projekt geplant?',
    ideas: [['Beratung vor Ort', 'house'], ['Reparatur', 'wrench'], ['Renovierung', 'paint-roller'], ['Maßanfertigung', 'hammer'], ['Montage', 'drill']], perks: [['Meisterbetrieb', 'award'], ['Beratung vor Ort', 'house'], ['Kostenloser Kostenvoranschlag', 'euro'], ['Saubere Arbeit', 'sparkles'], ['Notdienst', 'phone']] },
  services: { name: 'Dienstleister', plural: 'Dienstleister', slug: 'dienstleister', schema: 'ProfessionalService', palette: 'petrol', font: 'klar', layout: 'bild', icon: 'briefcase-business', headline: 'Persönlich. Klar. Zuverlässig.', tagline: 'Wir nehmen uns Zeit für dein Anliegen', services: 'Unsere Leistungen', highlights: 'Unsere Angebote', closing: 'Lass uns sprechen',
    ideas: [['Beratung', 'users'], ['Termine nach Vereinbarung', 'calendar-check'], ['Hausbesuche', 'house'], ['Firmenkunden', 'briefcase-business'], ['Kurse', 'graduation-cap']], perks: [['Persönlicher Ansprechpartner', 'users'], ['Termine nach Absprache', 'calendar-check'], ['Hausbesuche', 'house'], ['Erstes Gespräch kostenlos', 'heart']] },
  other: { name: 'Anderes Geschäft', plural: 'Weitere Geschäfte', slug: 'weitere-geschaefte', schema: 'LocalBusiness', palette: 'blau', font: 'klar', layout: 'bild', icon: 'store', headline: 'Herzlich willkommen.', tagline: 'Schön, dass du da bist', services: 'Unsere Leistungen', highlights: 'Unsere Produkte', closing: 'Wir freuen uns auf deinen Besuch',
    ideas: [['Beratung', 'users'], ['Geschenke', 'gift'], ['Bestellservice', 'package']], perks: [['Persönliche Beratung', 'heart'], ['Lieferung möglich', 'truck'], ['Kartenzahlung', 'credit-card'], ['Parkplätze', 'car'], ['Barrierefreier Zugang', 'accessibility']] },
};
export const orderOf = (branch: string): SectionId[] => BRANCHES[branch]?.order ?? SHOP;
/** Symbol einer Leistung ohne eigenes Bild: aus den Vorschlägen aller Branchen, sonst das der Branche */
const KNOWN = new Map(Object.values(BRANCHES).flatMap(b => b.ideas).map(([n, i]) => [n.toLowerCase(), i]));
const GUESS: [RegExp, IconId][] = [[/schnitt|bart|frisur|schneider/i, 'scissors'], [/farbe|color|färb/i, 'palette'], [/repar|werkstatt|service/i, 'wrench'], [/liefer|boten|transport/i, 'truck'], [/torte|kuchen/i, 'cake'], [/brot|mehl/i, 'wheat'], [/kaffee|café/i, 'coffee'], [/blume|strauß|sträuße/i, 'flower-2'], [/berat|kurs/i, 'users'], [/geschenk|gutschein/i, 'gift'], [/termin/i, 'calendar-check'], [/hund|katze|tier/i, 'paw-print'], [/hochzeit/i, 'heart'], [/garten|pflanze|vegan|vegetar/i, 'leaf'], [/handy|smartphone/i, 'smartphone'], [/computer|laptop|\bpc\b/i, 'monitor'], [/fahrrad|\brad\b|bike/i, 'bike']];
export const iconFor = (name: string, branch: string): IconId => { const own = BRANCHES[branch].ideas.find(([n]) => n.toLowerCase() === name.toLowerCase())?.[1]; return own ?? KNOWN.get(name.toLowerCase()) ?? GUESS.find(([r]) => r.test(name))?.[1] ?? BRANCHES[branch].icon; };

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
  { slug: 'tierfutter', name: 'Tierfutter', match: /(hunde|katzen|tier)futter/i },
  { slug: 'geschenke', name: 'Geschenke', match: /geschenk/i },
];
/** Übersichten unter dieser Zahl bleiben erreichbar, stehen aber nicht im Google-Index (keine inhaltsarmen Seiten) */
export const MIN_INDEX = 3;
