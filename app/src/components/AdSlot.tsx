/* Anzeige eines Geschäfts. Immer mit „Anzeige“ und dem Namen gekennzeichnet; ohne laufende Anzeige bleibt der Platz leer. */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Sheet, T } from '@/components/ui';
import { Icon, IconFill } from '@/components/Icon';
import { C, R } from '@/lib/theme';
import { homeCard } from '@/components/HomeHero';
import { get, post } from '@/lib/api';
import { useAdsLive, type AdPlace, type ShownAd } from '@/lib/ads';

/** Aussehen der Anzeige in drei Größen, auch als Vorschau beim Bestellen */
export function AdCard({ ad, onPress, onWhy }: { ad: Pick<ShownAd, 'size' | 'title' | 'text' | 'image' | 'name'>; onPress?: () => void; onWhy?: () => void }) {
  const small = ad.size === 'small', large = ad.size === 'large', px = small ? 52 : 92;
  const image = large ? <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>{ad.image ? <Image source={{ uri: ad.image }} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : <Icon name="store" size={44} color={C.blue} />}</View>
    : ad.image ? <Image source={{ uri: ad.image }} resizeMode="cover" style={{ width: px, height: px, borderRadius: R.field, backgroundColor: C.soft2 }} />
    : <View style={{ width: px, height: px, borderRadius: R.field, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="store" size={small ? 24 : 34} color={C.blue} /></View>;
  return <View style={{ ...homeCard, overflow: 'hidden' }}>
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Anzeige von ${ad.name}: ${ad.title}`} style={({ pressed }) => [{ backgroundColor: pressed ? C.soft2 : C.card }, !large && { flexDirection: 'row', alignItems: 'center', gap: small ? 12 : 14, padding: small ? 12 : 14, paddingBottom: small ? 0 : 6 }]}>
      {image}
      <View style={[{ gap: 2 }, large ? { padding: 14, paddingBottom: 4 } : { flex: 1 }]}><T w="semibold" size={small ? 15.5 : large ? 18 : 16.5} color={C.navy} numberOfLines={small ? 1 : 2} raw>{ad.title}</T><T size={small ? 14 : 14.5} color={C.navySoft} numberOfLines={small ? 1 : large ? 4 : 3} raw>{ad.text}</T></View>
    </Pressable>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingLeft: 14, paddingRight: 4 }}>
      <T size={13} color={C.muted} numberOfLines={1} style={{ flex: 1 }} raw>{ad.name}</T>
      <Pressable disabled={!onWhy} onPress={onWhy} accessibilityRole="button" accessibilityLabel="Warum sehe ich diese Anzeige?" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 10 }}><T w="medium" size={13} color={C.muted}>Anzeige</T><IconFill name="info" size={15} color={C.muted} /></Pressable>
    </View>
  </View>;
}

export function AdSlot({ place }: { place: AdPlace }) {
  const live = useAdsLive(), [why, setWhy] = useState(false), q = useQuery({ queryKey: ['ad', place], queryFn: () => get<{ ad: ShownAd | null }>(`/ads/${place}`), enabled: live, staleTime: 10 * 60_000 }), ad = q.data?.ad;
  if (!live || !ad) return null;
  const open = () => { void post(`/ads/${ad.id}/tap`, {}).catch(() => undefined); router.push(`/site/${ad.slug}` as any); };
  return <>
    <AdCard ad={ad} onPress={open} onWhy={() => setWhy(true)} />
    <Sheet visible={why} onClose={() => setWhy(false)} title="Warum sehe ich das?" actions={<><Button label="Verstanden" onPress={() => setWhy(false)} /><Button label="Anzeige melden" kind="link" onPress={() => { setWhy(false); router.push('/help/kontakt' as any); }} /></>}>
      <T><T raw>{ad.name}</T> hat diesen Platz bezahlt.</T>
      <T>Alle Kunden sehen hier dieselben Anzeigen. Wir wählen sie nicht nach deinen Daten aus und sagen dem Geschäft nicht, wer sie gesehen hat.</T>
    </Sheet>
  </>;
}
