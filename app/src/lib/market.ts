/* Marktplatz: gemeinsame Abfragen */
import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { get, isDemo, storage, type MarketMeta } from '@/lib/api';

/** Marktplatz vorerst aus (Wunsch Eigentümer 21.12.2026): In der App erscheint er nur als „Bald verfügbar“.
 *  Code, Seiten und Backend bleiben vollständig erhalten und kommen später zurück.
 *  Nur in der Browser-Demo bzw. Entwicklung lässt er sich für die Klicktests einschalten
 *  (Gerätespeicher bringmove.preview.market = 1) – im Live-Betrieb nie. */
export function marketLive(): boolean {
  if (!isDemo() && !__DEV__) return false;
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
