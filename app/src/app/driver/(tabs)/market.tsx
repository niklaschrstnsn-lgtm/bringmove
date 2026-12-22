/* Marktplatz als Tab (vorerst aus: nur „Bald verfügbar“, siehe marketLive in lib/market.ts) */
import Market from '@/screens/Market';
import { MarketSoon } from '@/components/MarketSoon';
import { marketLive } from '@/lib/market';

export default function MarketTab() { return marketLive() ? <Market tab /> : <MarketSoon tab />; }
