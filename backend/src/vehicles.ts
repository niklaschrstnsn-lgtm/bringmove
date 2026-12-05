/* Fahrzeugkatalog: gängige Fahrzeuge für Kleintransporte in Deutschland.
 *
 * Fahrer wählen Marke und Modell; Fahrzeugklasse und ungefähre Ladefläche ergeben sich daraus.
 * Ladeflächen: Länge × Breite × Höhe in cm, bei Pkw mit umgeklappter Rückbank. Gerundete Richtwerte
 * nach Herstellerangaben – die Website/App zeigt sie immer mit „ca.“ an.
 * Nicht im Katalog: „Anderes Fahrzeug“ mit freiem Namen und Fahrzeugklasse.
 *
 * `type` bleibt eine der bisherigen Klassen (drivers.vehicle_type), damit bestehende Anzeigen funktionieren.
 */
import { fail, str } from './domain.ts';

export const VEHICLE_TYPES = ['Kleinwagen', 'Kombi', 'Van', 'Transporter'] as const;
export type VehicleType = typeof VEHICLE_TYPES[number];
type V = { id: string; brand: string; model: string; type: VehicleType; cargo: [number, number, number] };

/** Typische Ladeflächen je Bauart (L × B × H in cm; Pkw mit umgeklappter Rückbank) */
const P = {
  mini: [115, 90, 60], klein: [140, 100, 70], kompakt: [155, 100, 75],
  kombiKlein: [165, 100, 75], kombi: [185, 100, 80], kombiGross: [195, 105, 80],
  suvKlein: [150, 100, 75], suv: [170, 105, 85], suvGross: [190, 110, 95],
  vanKlein: [180, 110, 90], van: [200, 115, 100],
  hochdachKlein: [155, 120, 115], hochdach: [180, 125, 125], hochdachLang: [225, 125, 125],
  pickup: [155, 150, 50], bus: [230, 150, 125],
  transporterKlein: [255, 160, 135], transporterMittel: [290, 170, 140], transporterGross: [325, 175, 185], transporterSehrGross: [400, 180, 190],
} satisfies Record<string, [number, number, number]>;

// prettier-ignore
export const VEHICLES: V[] = [
  // Kleinwagen (Rückbank umgeklappt)
  { id: 'vw-polo', brand: 'VW', model: 'Polo', type: 'Kleinwagen', cargo: [140, 100, 70] },
  { id: 'vw-up', brand: 'VW', model: 'up!', type: 'Kleinwagen', cargo: [120, 95, 65] },
  { id: 'opel-corsa', brand: 'Opel', model: 'Corsa', type: 'Kleinwagen', cargo: [140, 100, 70] },
  { id: 'ford-fiesta', brand: 'Ford', model: 'Fiesta', type: 'Kleinwagen', cargo: [140, 100, 70] },
  { id: 'renault-clio', brand: 'Renault', model: 'Clio', type: 'Kleinwagen', cargo: [140, 100, 70] },
  { id: 'toyota-yaris', brand: 'Toyota', model: 'Yaris', type: 'Kleinwagen', cargo: [135, 100, 70] },
  { id: 'fiat-500', brand: 'Fiat', model: '500', type: 'Kleinwagen', cargo: [115, 90, 60] },
  { id: 'skoda-fabia', brand: 'Škoda', model: 'Fabia', type: 'Kleinwagen', cargo: [145, 100, 70] },
  { id: 'dacia-sandero', brand: 'Dacia', model: 'Sandero', type: 'Kleinwagen', cargo: [145, 100, 70] },
  { id: 'vw-golf', brand: 'VW', model: 'Golf', type: 'Kleinwagen', cargo: [155, 100, 75] },
  // Kombis und SUV (Rückbank umgeklappt)
  { id: 'vw-golf-variant', brand: 'VW', model: 'Golf Variant', type: 'Kombi', cargo: [185, 100, 80] },
  { id: 'vw-passat-variant', brand: 'VW', model: 'Passat Variant', type: 'Kombi', cargo: [200, 100, 80] },
  { id: 'vw-tiguan', brand: 'VW', model: 'Tiguan', type: 'Kombi', cargo: [175, 100, 85] },
  { id: 'skoda-octavia-combi', brand: 'Škoda', model: 'Octavia Combi', type: 'Kombi', cargo: [190, 100, 80] },
  { id: 'skoda-superb-combi', brand: 'Škoda', model: 'Superb Combi', type: 'Kombi', cargo: [200, 105, 80] },
  { id: 'skoda-kodiaq', brand: 'Škoda', model: 'Kodiaq', type: 'Kombi', cargo: [190, 105, 90] },
  { id: 'opel-astra-st', brand: 'Opel', model: 'Astra Sports Tourer', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'ford-focus-turnier', brand: 'Ford', model: 'Focus Turnier', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'mercedes-c-t', brand: 'Mercedes-Benz', model: 'C-Klasse T-Modell', type: 'Kombi', cargo: [185, 100, 75] },
  { id: 'mercedes-e-t', brand: 'Mercedes-Benz', model: 'E-Klasse T-Modell', type: 'Kombi', cargo: [195, 105, 80] },
  { id: 'bmw-3-touring', brand: 'BMW', model: '3er Touring', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'bmw-5-touring', brand: 'BMW', model: '5er Touring', type: 'Kombi', cargo: [195, 105, 80] },
  { id: 'audi-a4-avant', brand: 'Audi', model: 'A4 Avant', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'audi-a6-avant', brand: 'Audi', model: 'A6 Avant', type: 'Kombi', cargo: [195, 105, 75] },
  { id: 'toyota-corolla-ts', brand: 'Toyota', model: 'Corolla Touring Sports', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'seat-leon-st', brand: 'Seat/Cupra', model: 'Leon Sportstourer', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'kia-ceed-sw', brand: 'Kia', model: 'Ceed Sportswagon', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'hyundai-i30-kombi', brand: 'Hyundai', model: 'i30 Kombi', type: 'Kombi', cargo: [180, 100, 75] },
  { id: 'dacia-jogger', brand: 'Dacia', model: 'Jogger', type: 'Kombi', cargo: [185, 105, 85] },
  { id: 'dacia-duster', brand: 'Dacia', model: 'Duster', type: 'Kombi', cargo: [165, 100, 80] },
  // Vans und Hochdachkombis
  { id: 'vw-touran', brand: 'VW', model: 'Touran', type: 'Van', cargo: [190, 110, 95] },
  { id: 'vw-sharan', brand: 'VW', model: 'Sharan', type: 'Van', cargo: [200, 115, 100] },
  { id: 'vw-caddy', brand: 'VW', model: 'Caddy', type: 'Van', cargo: [180, 125, 125] },
  { id: 'vw-caddy-maxi', brand: 'VW', model: 'Caddy Maxi', type: 'Van', cargo: [225, 125, 125] },
  { id: 'mercedes-citan', brand: 'Mercedes-Benz', model: 'Citan', type: 'Van', cargo: [180, 125, 125] },
  { id: 'mercedes-t-klasse', brand: 'Mercedes-Benz', model: 'T-Klasse', type: 'Van', cargo: [180, 125, 125] },
  { id: 'renault-kangoo', brand: 'Renault', model: 'Kangoo', type: 'Van', cargo: [180, 125, 125] },
  { id: 'ford-transit-connect', brand: 'Ford', model: 'Transit Connect', type: 'Van', cargo: [175, 125, 125] },
  { id: 'ford-tourneo-connect', brand: 'Ford', model: 'Tourneo Connect', type: 'Van', cargo: [180, 120, 120] },
  { id: 'citroen-berlingo', brand: 'Citroën', model: 'Berlingo', type: 'Van', cargo: [180, 125, 125] },
  { id: 'peugeot-partner', brand: 'Peugeot', model: 'Partner / Rifter', type: 'Van', cargo: [180, 125, 125] },
  { id: 'opel-combo', brand: 'Opel', model: 'Combo', type: 'Van', cargo: [180, 125, 125] },
  { id: 'toyota-proace-city', brand: 'Toyota', model: 'Proace City', type: 'Van', cargo: [180, 125, 125] },
  { id: 'fiat-doblo', brand: 'Fiat', model: 'Doblò', type: 'Van', cargo: [180, 125, 125] },
  { id: 'dacia-dokker', brand: 'Dacia', model: 'Dokker', type: 'Van', cargo: [175, 120, 120] },
  // Transporter
  { id: 'vw-transporter', brand: 'VW', model: 'Transporter / Multivan', type: 'Transporter', cargo: [255, 170, 140] },
  { id: 'vw-transporter-lang', brand: 'VW', model: 'Transporter (langer Radstand)', type: 'Transporter', cargo: [295, 170, 140] },
  { id: 'vw-crafter', brand: 'VW', model: 'Crafter', type: 'Transporter', cargo: [330, 180, 185] },
  { id: 'mercedes-vito', brand: 'Mercedes-Benz', model: 'Vito', type: 'Transporter', cargo: [280, 165, 135] },
  { id: 'mercedes-sprinter', brand: 'Mercedes-Benz', model: 'Sprinter (mittel)', type: 'Transporter', cargo: [325, 175, 185] },
  { id: 'mercedes-sprinter-lang', brand: 'Mercedes-Benz', model: 'Sprinter (lang)', type: 'Transporter', cargo: [430, 175, 185] },
  { id: 'ford-transit-custom', brand: 'Ford', model: 'Transit Custom', type: 'Transporter', cargo: [255, 175, 140] },
  { id: 'ford-transit', brand: 'Ford', model: 'Transit', type: 'Transporter', cargo: [305, 175, 185] },
  { id: 'renault-trafic', brand: 'Renault', model: 'Trafic', type: 'Transporter', cargo: [255, 165, 135] },
  { id: 'renault-master', brand: 'Renault', model: 'Master', type: 'Transporter', cargo: [310, 175, 185] },
  { id: 'opel-vivaro', brand: 'Opel', model: 'Vivaro', type: 'Transporter', cargo: [255, 160, 135] },
  { id: 'opel-movano', brand: 'Opel', model: 'Movano', type: 'Transporter', cargo: [310, 185, 185] },
  { id: 'citroen-jumpy', brand: 'Citroën', model: 'Jumpy', type: 'Transporter', cargo: [255, 160, 135] },
  { id: 'citroen-jumper', brand: 'Citroën', model: 'Jumper', type: 'Transporter', cargo: [310, 185, 185] },
  { id: 'peugeot-expert', brand: 'Peugeot', model: 'Expert', type: 'Transporter', cargo: [255, 160, 135] },
  { id: 'peugeot-boxer', brand: 'Peugeot', model: 'Boxer', type: 'Transporter', cargo: [310, 185, 185] },
  { id: 'fiat-ducato', brand: 'Fiat', model: 'Ducato', type: 'Transporter', cargo: [310, 185, 185] },
  { id: 'toyota-proace', brand: 'Toyota', model: 'Proace', type: 'Transporter', cargo: [255, 160, 135] },
  { id: 'iveco-daily', brand: 'Iveco', model: 'Daily', type: 'Transporter', cargo: [320, 175, 180] },
  { id: 'man-tge', brand: 'MAN', model: 'TGE', type: 'Transporter', cargo: [330, 180, 185] },
  // Weitere Modelle mit typischen Ladeflächen je Bauart (Richtwerte, siehe P unten)
  ...([
    // Kleinst- und Kleinwagen
    ['vw-id3', 'VW', 'ID.3', 'Kleinwagen', 'kompakt'], ['vw-taigo', 'VW', 'Taigo', 'Kleinwagen', 'kompakt'],
    ['audi-a1', 'Audi', 'A1', 'Kleinwagen', 'klein'], ['audi-a3', 'Audi', 'A3 Sportback', 'Kleinwagen', 'kompakt'],
    ['bmw-1er', 'BMW', '1er', 'Kleinwagen', 'kompakt'], ['mercedes-a', 'Mercedes-Benz', 'A-Klasse', 'Kleinwagen', 'kompakt'],
    ['opel-astra', 'Opel', 'Astra', 'Kleinwagen', 'kompakt'], ['ford-focus', 'Ford', 'Focus', 'Kleinwagen', 'kompakt'],
    ['ford-ka', 'Ford', 'Ka', 'Kleinwagen', 'mini'], ['fiat-panda', 'Fiat', 'Panda', 'Kleinwagen', 'mini'],
    ['hyundai-i10', 'Hyundai', 'i10', 'Kleinwagen', 'mini'], ['hyundai-i20', 'Hyundai', 'i20', 'Kleinwagen', 'klein'], ['hyundai-i30', 'Hyundai', 'i30', 'Kleinwagen', 'kompakt'],
    ['kia-picanto', 'Kia', 'Picanto', 'Kleinwagen', 'mini'], ['kia-rio', 'Kia', 'Rio', 'Kleinwagen', 'klein'], ['kia-ceed', 'Kia', 'Ceed', 'Kleinwagen', 'kompakt'],
    ['peugeot-208', 'Peugeot', '208', 'Kleinwagen', 'klein'], ['peugeot-308', 'Peugeot', '308', 'Kleinwagen', 'kompakt'],
    ['citroen-c3', 'Citroën', 'C3', 'Kleinwagen', 'klein'], ['citroen-c4', 'Citroën', 'C4', 'Kleinwagen', 'kompakt'],
    ['renault-twingo', 'Renault', 'Twingo', 'Kleinwagen', 'mini'], ['renault-zoe', 'Renault', 'Zoe', 'Kleinwagen', 'klein'], ['renault-megane', 'Renault', 'Mégane', 'Kleinwagen', 'kompakt'],
    ['seat-ibiza', 'Seat/Cupra', 'Ibiza', 'Kleinwagen', 'klein'], ['seat-leon', 'Seat/Cupra', 'Leon', 'Kleinwagen', 'kompakt'], ['cupra-born', 'Seat/Cupra', 'Born', 'Kleinwagen', 'kompakt'],
    ['skoda-scala', 'Škoda', 'Scala', 'Kleinwagen', 'kompakt'], ['skoda-citigo', 'Škoda', 'Citigo', 'Kleinwagen', 'mini'],
    ['toyota-aygo', 'Toyota', 'Aygo X', 'Kleinwagen', 'mini'], ['toyota-corolla', 'Toyota', 'Corolla', 'Kleinwagen', 'kompakt'],
    ['mazda-2', 'Mazda', '2', 'Kleinwagen', 'klein'], ['mazda-3', 'Mazda', '3', 'Kleinwagen', 'kompakt'],
    ['nissan-micra', 'Nissan', 'Micra', 'Kleinwagen', 'klein'], ['nissan-leaf', 'Nissan', 'Leaf', 'Kleinwagen', 'kompakt'],
    ['honda-jazz', 'Honda', 'Jazz', 'Kleinwagen', 'klein'], ['honda-civic', 'Honda', 'Civic', 'Kleinwagen', 'kompakt'],
    ['suzuki-swift', 'Suzuki', 'Swift', 'Kleinwagen', 'klein'], ['suzuki-ignis', 'Suzuki', 'Ignis', 'Kleinwagen', 'mini'],
    ['mini-cooper', 'Mini', 'Cooper', 'Kleinwagen', 'mini'], ['mini-clubman', 'Mini', 'Clubman', 'Kleinwagen', 'kompakt'],
    ['smart-fortwo', 'Smart', 'fortwo', 'Kleinwagen', 'mini'], ['mitsubishi-space-star', 'Mitsubishi', 'Space Star', 'Kleinwagen', 'mini'],
    ['mg-mg4', 'MG', 'MG4', 'Kleinwagen', 'kompakt'], ['tesla-model-3', 'Tesla', 'Model 3', 'Kleinwagen', 'kompakt'],
    ['dacia-spring', 'Dacia', 'Spring', 'Kleinwagen', 'mini'], ['fiat-tipo', 'Fiat', 'Tipo', 'Kleinwagen', 'kompakt'],
    // Kombis
    ['vw-arteon-sb', 'VW', 'Arteon Shooting Brake', 'Kombi', 'kombi'], ['audi-a3-sportback', 'Audi', 'A3 Limousine', 'Kleinwagen', 'kompakt'],
    ['mercedes-cla-sb', 'Mercedes-Benz', 'CLA Shooting Brake', 'Kombi', 'kombi'], ['opel-insignia-st', 'Opel', 'Insignia Sports Tourer', 'Kombi', 'kombiGross'],
    ['ford-mondeo-turnier', 'Ford', 'Mondeo Turnier', 'Kombi', 'kombiGross'], ['peugeot-308-sw', 'Peugeot', '308 SW', 'Kombi', 'kombi'], ['peugeot-508-sw', 'Peugeot', '508 SW', 'Kombi', 'kombi'],
    ['renault-megane-grandtour', 'Renault', 'Mégane Grandtour', 'Kombi', 'kombi'], ['skoda-fabia-combi', 'Škoda', 'Fabia Combi', 'Kombi', 'kombiKlein'],
    ['toyota-yaris-cross', 'Toyota', 'Yaris Cross', 'Kombi', 'suvKlein'], ['mazda-6-kombi', 'Mazda', '6 Kombi', 'Kombi', 'kombi'],
    ['volvo-v60', 'Volvo', 'V60', 'Kombi', 'kombi'], ['volvo-v90', 'Volvo', 'V90', 'Kombi', 'kombiGross'], ['fiat-tipo-kombi', 'Fiat', 'Tipo Kombi', 'Kombi', 'kombi'],
    ['dacia-logan-mcv', 'Dacia', 'Logan MCV', 'Kombi', 'kombi'], ['mg-mg5', 'MG', 'MG5 Kombi', 'Kombi', 'kombi'], ['hyundai-i30-fastback', 'Hyundai', 'i30 Fastback', 'Kleinwagen', 'kompakt'],
    // SUV
    ['vw-t-cross', 'VW', 'T-Cross', 'Kombi', 'suvKlein'], ['vw-t-roc', 'VW', 'T-Roc', 'Kombi', 'suvKlein'], ['vw-id4', 'VW', 'ID.4', 'Kombi', 'suv'], ['vw-touareg', 'VW', 'Touareg', 'Kombi', 'suvGross'],
    ['audi-q2', 'Audi', 'Q2', 'Kombi', 'suvKlein'], ['audi-q3', 'Audi', 'Q3', 'Kombi', 'suv'], ['audi-q4', 'Audi', 'Q4 e-tron', 'Kombi', 'suv'], ['audi-q5', 'Audi', 'Q5', 'Kombi', 'suv'], ['audi-q7', 'Audi', 'Q7', 'Kombi', 'suvGross'],
    ['bmw-x1', 'BMW', 'X1', 'Kombi', 'suv'], ['bmw-x3', 'BMW', 'X3', 'Kombi', 'suv'], ['bmw-x5', 'BMW', 'X5', 'Kombi', 'suvGross'], ['bmw-ix', 'BMW', 'iX', 'Kombi', 'suvGross'],
    ['mercedes-gla', 'Mercedes-Benz', 'GLA', 'Kombi', 'suvKlein'], ['mercedes-glc', 'Mercedes-Benz', 'GLC', 'Kombi', 'suv'], ['mercedes-gle', 'Mercedes-Benz', 'GLE', 'Kombi', 'suvGross'],
    ['opel-mokka', 'Opel', 'Mokka', 'Kombi', 'suvKlein'], ['opel-crossland', 'Opel', 'Crossland', 'Kombi', 'suvKlein'], ['opel-grandland', 'Opel', 'Grandland', 'Kombi', 'suv'],
    ['ford-puma', 'Ford', 'Puma', 'Kombi', 'suvKlein'], ['ford-kuga', 'Ford', 'Kuga', 'Kombi', 'suv'], ['ford-explorer', 'Ford', 'Explorer', 'Kombi', 'suv'],
    ['skoda-kamiq', 'Škoda', 'Kamiq', 'Kombi', 'suvKlein'], ['skoda-karoq', 'Škoda', 'Karoq', 'Kombi', 'suv'], ['skoda-enyaq', 'Škoda', 'Enyaq', 'Kombi', 'suv'],
    ['seat-arona', 'Seat/Cupra', 'Arona', 'Kombi', 'suvKlein'], ['seat-ateca', 'Seat/Cupra', 'Ateca', 'Kombi', 'suv'], ['seat-tarraco', 'Seat/Cupra', 'Tarraco', 'Kombi', 'suvGross'], ['cupra-formentor', 'Seat/Cupra', 'Formentor', 'Kombi', 'suv'],
    ['renault-captur', 'Renault', 'Captur', 'Kombi', 'suvKlein'], ['renault-austral', 'Renault', 'Austral', 'Kombi', 'suv'], ['renault-arkana', 'Renault', 'Arkana', 'Kombi', 'suv'],
    ['peugeot-2008', 'Peugeot', '2008', 'Kombi', 'suvKlein'], ['peugeot-3008', 'Peugeot', '3008', 'Kombi', 'suv'], ['peugeot-5008', 'Peugeot', '5008', 'Kombi', 'suvGross'],
    ['citroen-c5-aircross', 'Citroën', 'C5 Aircross', 'Kombi', 'suv'], ['toyota-c-hr', 'Toyota', 'C-HR', 'Kombi', 'suvKlein'], ['toyota-rav4', 'Toyota', 'RAV4', 'Kombi', 'suv'],
    ['hyundai-kona', 'Hyundai', 'Kona', 'Kombi', 'suvKlein'], ['hyundai-tucson', 'Hyundai', 'Tucson', 'Kombi', 'suv'], ['hyundai-santa-fe', 'Hyundai', 'Santa Fe', 'Kombi', 'suvGross'], ['hyundai-ioniq5', 'Hyundai', 'Ioniq 5', 'Kombi', 'suv'],
    ['kia-stonic', 'Kia', 'Stonic', 'Kombi', 'suvKlein'], ['kia-niro', 'Kia', 'Niro', 'Kombi', 'suvKlein'], ['kia-sportage', 'Kia', 'Sportage', 'Kombi', 'suv'], ['kia-sorento', 'Kia', 'Sorento', 'Kombi', 'suvGross'], ['kia-ev6', 'Kia', 'EV6', 'Kombi', 'suv'],
    ['nissan-juke', 'Nissan', 'Juke', 'Kombi', 'suvKlein'], ['nissan-qashqai', 'Nissan', 'Qashqai', 'Kombi', 'suv'], ['nissan-x-trail', 'Nissan', 'X-Trail', 'Kombi', 'suvGross'],
    ['mazda-cx-30', 'Mazda', 'CX-30', 'Kombi', 'suvKlein'], ['mazda-cx-5', 'Mazda', 'CX-5', 'Kombi', 'suv'], ['mazda-cx-60', 'Mazda', 'CX-60', 'Kombi', 'suvGross'],
    ['volvo-xc40', 'Volvo', 'XC40', 'Kombi', 'suv'], ['volvo-xc60', 'Volvo', 'XC60', 'Kombi', 'suv'], ['volvo-xc90', 'Volvo', 'XC90', 'Kombi', 'suvGross'],
    ['tesla-model-y', 'Tesla', 'Model Y', 'Kombi', 'suv'], ['mg-zs', 'MG', 'ZS', 'Kombi', 'suvKlein'], ['mg-hs', 'MG', 'HS', 'Kombi', 'suv'],
    ['honda-hr-v', 'Honda', 'HR-V', 'Kombi', 'suvKlein'], ['honda-cr-v', 'Honda', 'CR-V', 'Kombi', 'suv'], ['suzuki-vitara', 'Suzuki', 'Vitara', 'Kombi', 'suvKlein'], ['suzuki-s-cross', 'Suzuki', 'S-Cross', 'Kombi', 'suvKlein'],
    ['mitsubishi-asx', 'Mitsubishi', 'ASX', 'Kombi', 'suvKlein'], ['mitsubishi-outlander', 'Mitsubishi', 'Outlander', 'Kombi', 'suvGross'], ['mini-countryman', 'Mini', 'Countryman', 'Kombi', 'suvKlein'],
    ['jeep-renegade', 'Jeep', 'Renegade', 'Kombi', 'suvKlein'], ['jeep-compass', 'Jeep', 'Compass', 'Kombi', 'suv'], ['land-rover-defender', 'Land Rover', 'Defender', 'Kombi', 'suvGross'], ['land-rover-discovery', 'Land Rover', 'Discovery', 'Kombi', 'suvGross'],
    ['dacia-bigster', 'Dacia', 'Bigster', 'Kombi', 'suv'], ['bmw-2-active-tourer', 'BMW', '2er Active Tourer', 'Kombi', 'kombi'], ['mercedes-b', 'Mercedes-Benz', 'B-Klasse', 'Kombi', 'kombi'],
    // Vans, Großraum-Vans und Hochdachkombis
    ['vw-id-buzz', 'VW', 'ID. Buzz', 'Transporter', 'bus'], ['vw-id-buzz-cargo', 'VW', 'ID. Buzz Cargo', 'Transporter', 'transporterKlein'],
    ['mercedes-v', 'Mercedes-Benz', 'V-Klasse', 'Transporter', 'bus'], ['ford-s-max', 'Ford', 'S-Max', 'Van', 'van'], ['ford-galaxy', 'Ford', 'Galaxy', 'Van', 'van'],
    ['ford-transit-courier', 'Ford', 'Transit Courier', 'Van', 'hochdachKlein'], ['ford-tourneo-custom', 'Ford', 'Tourneo Custom', 'Transporter', 'bus'],
    ['seat-alhambra', 'Seat/Cupra', 'Alhambra', 'Van', 'van'], ['opel-zafira-life', 'Opel', 'Zafira Life', 'Transporter', 'bus'],
    ['renault-scenic', 'Renault', 'Scénic', 'Van', 'vanKlein'], ['renault-espace', 'Renault', 'Espace', 'Van', 'van'], ['renault-express', 'Renault', 'Express Van', 'Van', 'hochdach'],
    ['citroen-spacetourer', 'Citroën', 'SpaceTourer', 'Transporter', 'bus'], ['peugeot-traveller', 'Peugeot', 'Traveller', 'Transporter', 'bus'], ['toyota-proace-verso', 'Toyota', 'Proace Verso', 'Transporter', 'bus'],
    ['fiat-fiorino', 'Fiat', 'Fiorino', 'Van', 'hochdachKlein'], ['nissan-townstar', 'Nissan', 'Townstar', 'Van', 'hochdach'], ['dacia-jogger-van', 'Dacia', 'Jogger (5-Sitzer)', 'Van', 'vanKlein'],
    ['hyundai-staria', 'Hyundai', 'Staria', 'Transporter', 'bus'], ['kia-carnival', 'Kia', 'Carnival', 'Van', 'van'], ['vw-multivan-t7', 'VW', 'Multivan (T7)', 'Transporter', 'bus'],
    // Transporter
    ['vw-caddy-cargo-maxi', 'VW', 'Caddy Cargo Maxi', 'Van', 'hochdachLang'], ['mercedes-sprinter-kurz', 'Mercedes-Benz', 'Sprinter (kurz)', 'Transporter', 'transporterMittel'],
    ['mercedes-esprinter', 'Mercedes-Benz', 'eSprinter', 'Transporter', 'transporterGross'], ['mercedes-evito', 'Mercedes-Benz', 'eVito', 'Transporter', 'transporterKlein'],
    ['ford-e-transit', 'Ford', 'E-Transit', 'Transporter', 'transporterGross'], ['ford-transit-custom-lang', 'Ford', 'Transit Custom (lang)', 'Transporter', 'transporterMittel'],
    ['renault-master-lang', 'Renault', 'Master (lang)', 'Transporter', 'transporterSehrGross'], ['nissan-primastar', 'Nissan', 'Primastar', 'Transporter', 'transporterKlein'], ['nissan-interstar', 'Nissan', 'Interstar', 'Transporter', 'transporterGross'],
    ['fiat-scudo', 'Fiat', 'Scudo', 'Transporter', 'transporterKlein'], ['fiat-ducato-lang', 'Fiat', 'Ducato (lang)', 'Transporter', 'transporterSehrGross'],
    ['citroen-jumper-lang', 'Citroën', 'Jumper (lang)', 'Transporter', 'transporterSehrGross'], ['peugeot-boxer-lang', 'Peugeot', 'Boxer (lang)', 'Transporter', 'transporterSehrGross'],
    ['opel-movano-lang', 'Opel', 'Movano (lang)', 'Transporter', 'transporterSehrGross'], ['toyota-proace-max', 'Toyota', 'Proace Max', 'Transporter', 'transporterGross'],
    ['iveco-daily-lang', 'Iveco', 'Daily (lang)', 'Transporter', 'transporterSehrGross'], ['maxus-edeliver3', 'Maxus', 'eDeliver 3', 'Transporter', 'transporterKlein'], ['maxus-edeliver9', 'Maxus', 'eDeliver 9', 'Transporter', 'transporterGross'],
    ['vw-crafter-lang', 'VW', 'Crafter (lang)', 'Transporter', 'transporterSehrGross'], ['man-tge-lang', 'MAN', 'TGE (lang)', 'Transporter', 'transporterSehrGross'],
    // Pick-ups (offene Ladefläche)
    ['vw-amarok', 'VW', 'Amarok', 'Van', 'pickup'], ['ford-ranger', 'Ford', 'Ranger', 'Van', 'pickup'], ['toyota-hilux', 'Toyota', 'Hilux', 'Van', 'pickup'],
    ['mitsubishi-l200', 'Mitsubishi', 'L200', 'Van', 'pickup'], ['isuzu-d-max', 'Isuzu', 'D-Max', 'Van', 'pickup'],
  ] as [string, string, string, VehicleType, keyof typeof P][]).map(([id, brand, model, type, preset]) => ({ id, brand, model, type, cargo: P[preset] })),
];

/** Bis zu welcher Auftragsgröße passt das Fahrzeug? (S Karton, M Stuhl/Sessel, L Waschmaschine/Sofa) */
export function fitsSize(type: VehicleType, cargo?: [number, number, number] | null): 'S' | 'M' | 'L' {
  if (type === 'Transporter') return 'L';
  if (type === 'Van') return cargo && cargo[2] < 110 ? 'M' : 'L'; // Hochdachkombis nehmen auch eine Waschmaschine
  if (type === 'Kombi') return 'M';
  return 'S';
}
const m = (cm: number) => (cm / 100).toFixed(1).replace('.', ',');
export const cargoLabel = (c: [number, number, number]) => `ca. ${m(c[0])} × ${m(c[1])} × ${m(c[2])} m`;

export const vehicleById = (vid: string | null | undefined) => (vid ? VEHICLES.find(v => v.id === vid) ?? null : null);

/** Öffentliche Fahrzeugangaben aus einer drivers-Zeile */
export function vehicleInfo(d: { vehicle_model?: string | null; vehicle_custom?: string | null; vehicle_type?: string | null; vehicle_area?: string | null; vehicle_plate?: string | null }) {
  const v = vehicleById(d.vehicle_model);
  const type = (v?.type ?? d.vehicle_type ?? null) as VehicleType | null;
  return {
    model: v?.id ?? (d.vehicle_custom ? 'other' : null),
    name: v ? `${v.brand} ${v.model}` : d.vehicle_custom || d.vehicle_type || null,
    type,
    cargo: v ? cargoLabel(v.cargo) : d.vehicle_area || null,
    fits: type ? fitsSize(type, v?.cargo) : null,
  };
}

/** Fahrzeug aus einer Anfrage lesen: Katalogmodell (`vehicleModel`) oder „Anderes Fahrzeug“ / alte Felder */
export function vehicleFromBody(b: Record<string, any>, keys = { model: 'vehicleModel', custom: 'vehicleCustom', type: 'vehicleType', area: 'vehicleArea' }) {
  const modelId = str(b, keys.model, { optional: true, max: 40 });
  if (modelId && modelId !== 'other') {
    const v = vehicleById(modelId) ?? fail(400, 'validation', 'Unbekanntes Fahrzeugmodell.');
    return { model: v!.id, custom: null, type: v!.type, area: cargoLabel(v!.cargo) };
  }
  const type = str(b, keys.type, { max: 40 });
  if (!(VEHICLE_TYPES as readonly string[]).includes(type)) fail(400, 'validation', 'Bitte wähle die Fahrzeugklasse.');
  const custom = str(b, keys.custom, { optional: true, max: 60 }) || null;
  if (modelId === 'other' && (!custom || custom.length < 2)) fail(400, 'validation', 'Bitte gib Marke und Modell deines Fahrzeugs an.');
  return { model: null, custom, type, area: str(b, keys.area, { optional: true, max: 40 }) || null };
}

/** Passt ein Auftrag dieser Größe in das Fahrzeug des Fahrers? (ohne Fahrzeugangabe: ja) */
const RANK: Record<string, number> = { S: 1, M: 2, L: 3 };
export function orderFitsVehicle(d: Parameters<typeof vehicleInfo>[0], size: string) {
  const fits = vehicleInfo(d).fits;
  return !fits || (RANK[size] ?? 1) <= RANK[fits];
}

/** Katalog für die App: nach Marke gruppiert */
export function catalog() {
  const brands = [...new Set(VEHICLES.map(v => v.brand))].sort((a, b) => a.localeCompare(b, 'de'));
  return {
    types: VEHICLE_TYPES,
    brands: brands.map(brand => ({
      brand,
      models: VEHICLES.filter(v => v.brand === brand).sort((a, b) => a.model.localeCompare(b.model, 'de'))
        .map(v => ({ id: v.id, model: v.model, type: v.type, cargo: cargoLabel(v.cargo), fits: fitsSize(v.type, v.cargo) })),
    })),
  };
}
