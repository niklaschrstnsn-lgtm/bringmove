/* Marktplatz: gemeinsame Abfragen */
import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { get, isDemo, storage, type MarketMeta } from '@/lib/api';

/** Marktplatz sichtbar? Live entscheidet der Schalter in der Konsole (meta.market, backend/src/switches.ts). Solange er aus ist, zeigen
 *  Links von außen nur „Bald verfügbar“, und der Server sperrt den Bereich ebenfalls.
 *  Demo und Entwicklung: nur mit Gerätespeicher bringmove.preview.market = 1 (Klicktests). */
export function useMarketLive(): boolean {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ market?: boolean }>('/meta'), staleTime: 3600_000 });
  if (!isDemo() && !__DEV__) return meta.data?.market === true;
  try { return (globalThis as any).localStorage?.getItem('bringmove.preview.market') === '1'; } catch { return false; }
}

export const useMarketMeta = () => useQuery({ queryKey: ['market-meta'], queryFn: () => get<MarketMeta>('/market/meta'), staleTime: 3600_000 });

/* Standort & Umkreis für den Marktplatz: gemeinsam für die Marktplatz-Seite und die Seite „Standort & Umkreis“,
 * auf dem Gerät gespeichert (bringmove.market.place), damit der Ort beim nächsten Öffnen bleibt. */
export type MarketPlace = { zip: string; radius: string };
const PLACE_KEY = 'bringmove.market.place';
let place: MarketPlace = { zip: '', radius: '' };
const listeners = new Set<() => void>();
let loaded = false;
function loadPlace() {
  if (loaded) return;
  loaded = true;
  void storage.get(PLACE_KEY).then(v => {
    try { const p = v ? JSON.parse(v) as MarketPlace : null; if (p && typeof p.zip === 'string' && !place.zip) { place = { zip: p.zip, radius: String(p.radius ?? '') }; listeners.forEach(l => l()); } } catch { /* kaputt → leer */ }
  });
}
export function setMarketPlace(p: Partial<MarketPlace>) {
  place = { ...place, ...p };
  if (!place.zip) place.radius = '';
  void storage.set(PLACE_KEY, JSON.stringify(place));
  listeners.forEach(l => l());
}
export function useMarketPlace(): MarketPlace {
  loadPlace();
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => place, () => place);
}
