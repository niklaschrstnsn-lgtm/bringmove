/* Marktplatz als Tab (vorerst aus: nur „Bald verfügbar“, siehe useMarketLive in lib/market.ts) */
import Market from '@/screens/Market';
import { MarketSoon } from '@/components/MarketSoon';
import { useMarketLive } from '@/lib/market';

export default function MarketTab() { return useMarketLive() ? <Market tab /> : <MarketSoon tab />; }
