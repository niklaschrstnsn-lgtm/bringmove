/* Galerie ganz oben im Marktplatz: gebuchte Inserate mit großem Bild zum Wischen (Backend: market.ts, Paket „gallery“). Bewegt sich nie von selbst. */
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { T, Photo } from '@/components/ui';
import { Fade } from '@/components/Fade';
import { priceLabel } from '@/components/ItemCard';
import { C, R } from '@/lib/theme';
import { get, type MarketCard } from '@/lib/api';
import { useMarketPlace } from '@/lib/market';
import { short } from '@/lib/format';

export function Gallery() {
  const { zip } = useMarketPlace(), { width } = useWindowDimensions(), q = useQuery({ queryKey: ['market-gallery', zip], queryFn: () => get<{ items: MarketCard[] }>(`/market/gallery${zip ? `?zip=${zip}` : ''}`), staleTime: 5 * 60_000 }), items = q.data?.items ?? [];
  if (!items.length) return null;
  const w = Math.min(330, Math.round(width * (items.length > 1 ? 0.78 : 0.9)) - (items.length > 1 ? 0 : 4)), gap = 12; // der nächste schaut heraus, so sieht man, dass man wischen kann
  return <View style={{ gap: 6 }}>
    <T size={13} color={C.muted}>Anzeigen</T>
    <ScrollView horizontal accessibilityLabel="Galerie" showsHorizontalScrollIndicator={false} snapToInterval={w + gap} decelerationRate="fast" contentContainerStyle={{ gap, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
      {items.map(i => <Pressable key={i.id} onPress={() => router.push(`/market/item/${i.id}`)} accessibilityRole="button" accessibilityLabel={`Anzeige: ${i.title}, ${priceLabel(i)}`} style={({ pressed }) => ({ width: w, height: Math.round(w * 0.62), borderRadius: R.card, overflow: 'hidden', backgroundColor: C.soft2, justifyContent: 'flex-end', opacity: pressed ? 0.9 : 1 })}>
        <Photo source={{ uri: i.image! }} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
        <Fade to="bottom" stops={[[0, '8,16,38', 0], [0.45, '8,16,38', 0.1], [1, '8,16,38', 0.82]]} />
        <View style={{ padding: 14 }}><T w="bold" size={19} color="#fff">{priceLabel(i)}</T><T w="medium" size={15} color="#fff" numberOfLines={1} raw>{i.title}</T><T size={13} color="#fff" numberOfLines={1}>{`${short(i.district)}${i.km != null ? ` · ${String(i.km).replace('.', ',')} km` : ''}`}</T></View>
      </Pressable>)}
    </ScrollView>
  </View>;
}
