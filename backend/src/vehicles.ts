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
