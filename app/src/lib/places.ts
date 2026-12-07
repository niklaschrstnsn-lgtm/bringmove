/* PLZ in ganz Deutschland nachschlagen (Server: serviceareas.ts / plz.ts).
 * serviced = BringMove ist dort aktiv (Aufträge und Inserate möglich). */
import { useQuery } from '@tanstack/react-query';
import { get } from './api';

export type Place = { zip: string; known: boolean; name: string | null; town: string | null; state: string | null; lat: number | null; lng: number | null; serviced: boolean; paused: boolean };
export type MapPlace = { name: string; lat: number; lng: number; size: number; km: number };
export type PlaceMap = { center: { zip: string; name: string; lat: number; lng: number }; km: number; zipsInside: number; places: MapPlace[]; dots: [number, number][] };

export const zipOk = (zip: string) => /^\d{5}$/.test(zip);

/** Ort zu einer PLZ (erst ab 5 Ziffern). source sagt dem Team, wo die Nachfrage herkommt. */
export function usePlace(zip: string, source = 'app') {
  return useQuery({ queryKey: ['place', zip], queryFn: () => get<Place>(`/places/${zip}?source=${source}`), enabled: zipOk(zip), staleTime: 5 * 60_000 });
}

/** Orte im Umkreis für die Karte */
export function usePlaceMap(zip: string, km: number) {
  return useQuery({ queryKey: ['placeMap', zip, km], queryFn: () => get<PlaceMap>(`/places/${zip}/map?km=${km}`), enabled: zipOk(zip) && km > 0, staleTime: 30 * 60_000 });
}

/** Fehlertext für eine PLZ, die bedient werden muss (Auftrag, Inserat, Adresse) – null = in Ordnung oder noch unvollständig */
export function zipProblem(zip: string, p: Place | undefined): string | null {
  if (!zip) return null;
  if (!zipOk(zip)) return zip.length >= 5 ? 'Bitte gültige PLZ angeben.' : null;
  if (!p) return null;
  if (!p.known) return 'Diese PLZ gibt es nicht.';
  if (p.paused) return `In ${p.name} nehmen wir gerade keine neuen Aufträge an.`;
  if (!p.serviced) return `In ${p.name} ist BringMove noch nicht gestartet.`;
  return null;
}
