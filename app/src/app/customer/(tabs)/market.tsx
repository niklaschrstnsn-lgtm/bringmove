/* Marktplatz als Tab (vorerst aus: nur „Bald verfügbar“, siehe useMarketLive in lib/market.ts) */
import Market from '@/screens/Market';
import { useLocalSearchParams } from 'expo-router';
import { EasyMarket } from '@/components/EasyMarket';
import { easy } from '@/lib/theme';
import { MarketSoon } from '@/components/MarketSoon';
import { useMarketLive } from '@/lib/market';

/** „Einfach & groß“ hat eine eigene Seite; gespeicherte Suchen (?search=) zeigt weiter die normale */
export default function MarketTab() { const live = useMarketLive(), { search } = useLocalSearchParams<{ search?: string }>(); return live ? easy.on && !search ? <EasyMarket /> : <Market tab /> : <MarketSoon tab />; }
