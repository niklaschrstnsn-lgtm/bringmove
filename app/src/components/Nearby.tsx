/* „In deiner Nähe“: Zeile eines Eintrags und der Abschnitt auf der Startseite. Bei jedem Eintrag steht, warum man ihn sieht. */
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { T, Photo } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { homeCard } from '@/components/HomeHero';
import { C, R } from '@/lib/theme';
import { useNearbyLive, useNearbyTop, type NearbyItem } from '@/lib/nearby';

const ICON = { item: 'tag', post: 'team', shop: 'store' } as const;

export function NearbyRow({ e, first, onMore }: { e: NearbyItem; first?: boolean; onMore?: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
    <Pressable onPress={() => router.push(e.link as any)} accessibilityRole="button" accessibilityLabel={`${e.label}: ${e.title}. ${e.reason}`} style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, paddingRight: onMore ? 4 : 14, backgroundColor: pressed ? C.soft2 : 'transparent' })}>
      {e.image ? <Photo source={{ uri: e.image }} resizeMode="cover" style={{ width: 72, height: 72, borderRadius: R.field, backgroundColor: C.soft2 }} />
        : <View style={{ width: 72, height: 72, borderRadius: R.field, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={ICON[e.kind]} size={28} color={C.blue} /></View>}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T w="medium" size={13.5} color={C.blue} numberOfLines={1}>{e.label}</T>
        <T w="semibold" size={16} color={C.navy} numberOfLines={e.text ? 1 : 2} raw>{e.title}</T>
        {!!e.text && <T size={14} color={C.navySoft} numberOfLines={1} raw>{e.text}</T>}
        <T size={13} color={C.muted} numberOfLines={1} raw>{e.reason}</T>
      </View>
    </Pressable>
    {onMore && <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={`Mehr zu ${e.title}`} style={{ width: 44, height: 56, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" size={20} color={C.muted} /></Pressable>}
  </View>;
}

/** Karte mit Bild: nur, wenn drei nebeneinander passen */
function NearbyCard({ e }: { e: NearbyItem }) {
  return <Pressable onPress={() => router.push(e.link as any)} accessibilityRole="button" accessibilityLabel={`${e.label}: ${e.title}. ${e.reason}`} style={({ pressed }) => ({ ...homeCard, flex: 1, minWidth: 0, overflow: 'hidden', opacity: pressed ? 0.75 : 1 })}>
    {e.image ? <Photo source={{ uri: e.image }} style={{ width: '100%', height: 82, backgroundColor: C.soft2 }} /> : <View style={{ height: 82, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={ICON[e.kind]} size={28} color={C.blue} /></View>}
    <View style={{ padding: 9, gap: 1 }}><T w="semibold" size={14.5} color={C.navy} numberOfLines={1} raw>{e.title}</T>{!!e.text && <T size={13} color={C.navySoft} numberOfLines={1} raw>{e.text}</T>}<T size={12.5} color={C.muted} numberOfLines={2} raw style={{ lineHeight: 15.5 }}>{e.reason}</T></View>
  </Pressable>;
}
/** Startseite: die ersten drei. Ist noch nichts eingestellt, bleibt der Abschnitt weg, statt leer zu wirken */
export function NearbySection() {
  const on = useNearbyLive(), q = useNearbyTop(3), list = q.data?.items ?? [], slim = useWindowDimensions().width < 350;
  if (!on || !list.length) return null;
  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T w="semibold" size={20} color={C.navy} accessibilityRole="header">Neu in deiner Nähe</T>
      <Pressable onPress={() => router.push('/nearby' as any)} accessibilityRole="button" accessibilityLabel="Alles in deiner Nähe ansehen" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T w="medium" size={15} color={C.blue}>Alle ansehen</T><Icon name="right" size={19} color={C.blue} /></Pressable></View>
    {list.length === 3 && !slim ? <View style={{ flexDirection: 'row', gap: 9 }}>{list.map(e => <NearbyCard key={e.key} e={e} />)}</View> : <View style={{ ...homeCard, overflow: 'hidden' }}>{list.map((e, i) => <NearbyRow key={e.key} e={e} first={!i} />)}</View>}
  </View>;
}
