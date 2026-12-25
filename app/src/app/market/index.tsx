/* Marktplatz als eigene Seite (Gäste, Links von außen). Angemeldete Nutzer haben ihn als Tab (customer|driver/(tabs)/market).
 * Vorerst aus: nur „Bald verfügbar“ (useMarketLive in lib/market.ts). */
import Market from '@/screens/Market';
import { useLocalSearchParams } from 'expo-router';
import { EasyMarket } from '@/components/EasyMarket';
import { easy } from '@/lib/theme';
import { MarketSoon } from '@/components/MarketSoon';
import { useMarketLive } from '@/lib/market';

export default function MarketPage() { const live = useMarketLive(), { search } = useLocalSearchParams<{ search?: string }>(); return live ? easy.on && !search ? <EasyMarket /> : <Market /> : <MarketSoon />; }
