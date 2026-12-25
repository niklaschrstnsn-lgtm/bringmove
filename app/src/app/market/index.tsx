/* Marktplatz als eigene Seite (Gäste, Links von außen). Angemeldete Nutzer haben ihn als Tab (customer|driver/(tabs)/market).
 * Vorerst aus: nur „Bald verfügbar“ (useMarketLive in lib/market.ts). */
import Market from '@/screens/Market';
import { MarketSoon } from '@/components/MarketSoon';
import { useMarketLive } from '@/lib/market';

export default function MarketPage() { return useMarketLive() ? <Market /> : <MarketSoon />; }
