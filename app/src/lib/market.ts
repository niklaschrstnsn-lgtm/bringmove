/* Marktplatz: gemeinsame Abfragen */
import { useQuery } from '@tanstack/react-query';
import { get, type MarketMeta } from '@/lib/api';

export const useMarketMeta = () => useQuery({ queryKey: ['market-meta'], queryFn: () => get<MarketMeta>('/market/meta'), staleTime: 3600_000 });
