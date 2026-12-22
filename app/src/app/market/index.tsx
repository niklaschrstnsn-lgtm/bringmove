/* Marktplatz als eigene Seite (Gäste, Links von außen). Angemeldete Nutzer haben ihn als Tab (customer|driver/(tabs)/market).
 * Vorerst aus: nur „Bald verfügbar“ (marketLive in lib/market.ts). */
import Market from '@/screens/Market';
import { MarketSoon } from '@/components/MarketSoon';
import { marketLive } from '@/lib/market';

export default function MarketPage() { return marketLive() ? <Market /> : <MarketSoon />; }
