/* Startseite der Community (Vorlage des Eigentümers, Bild 1): Foto, Ort, vier Kacheln, beliebte Gruppen */
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Loading, Screen, T } from '@/components/ui';
import { MeButton } from '@/components/MeButton';
import { Glyph, Icon, type ArtName } from '@/components/Icon';
import { Logo } from '@/components/Start';
import { Fade } from '@/components/Fade';
import { CO, PlacePicker, card } from '@/components/Community';
import { AdSlot } from '@/components/AdSlot';
import { GroupGate } from '@/components/GroupParts';
import { GroupCard } from '@/components/GroupRow';
import { C, paint } from '@/lib/theme';
import { get } from '@/lib/api';
import { popular, usePlace, type Group } from '@/lib/groups';

const PHOTO = require('@/assets/images/brand/welcome-darmstadt.jpg');
const TILES: { icon: ArtName; label: string; to: string }[] = [
  { icon: 'teamFill', label: 'Meine\nGruppen', to: '/customer/gruppen?zeig=meine' }, { icon: 'giftFill', label: 'Verschenken', to: '/groups/feed/gift' },
  { icon: 'bagFill', label: 'Kaufen &\nVerkaufen', to: '/groups/feed/trade' }, { icon: 'handsFill', label: 'Hilfe &\nUnterstützung', to: '/groups/feed/help' },
];
function Community() {
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions(), place = usePlace(), list = useQuery({ queryKey: ['groups'], queryFn: () => get<{ groups: Group[] }>('/groups') });
  return <Screen bleed padded={false} gap={0} onRefresh={() => list.refetch()} refreshing={list.isRefetching}>
    <View style={{ paddingTop: insets.top + 8, paddingBottom: 8, paddingLeft: 20, paddingRight: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: paint('#F5F7FD') }}><Logo height={34} /><View style={{ flexDirection: 'row', alignItems: 'center' }}><Bell /><MeButton /></View></View>
    <View style={{ height: Math.min(252, Math.max(216, width * 0.55)), justifyContent: 'flex-end', overflow: 'hidden' }}>
      <Image source={PHOTO} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Stadt mit Turm und Park" />
      <Fade to="right" stops={[[0, '8,16,38', 0.62], [0.5, '8,16,38', 0.28], [1, '8,16,38', 0]]} /><Fade to="bottom" stops={[[0, '8,16,38', 0], [0.4, '8,16,38', 0.12], [1, '8,16,38', 0.72]]} />
      <View style={{ paddingHorizontal: 24, paddingBottom: 44 }}><T accessibilityRole="header" w="bold" size={34} color="#fff" style={{ lineHeight: 40, letterSpacing: -0.6 }}>Community</T><T w="semibold" size={18.5} color="#fff" style={{ lineHeight: 24 }}>Menschen verbinden.{'\n'}Dinge bewegen.</T></View>
    </View>
    <PlacePicker style={{ marginTop: -28, marginHorizontal: 22 }} />
    <View style={{ paddingHorizontal: 18, paddingTop: 18, gap: 12 }}>
      {[TILES.slice(0, 2), TILES.slice(2)].map((row, i) => <View key={i} style={{ flexDirection: 'row', gap: 12 }}>{row.map(t => <Pressable key={t.to} onPress={() => router.navigate(t.to as any)} accessibilityRole="button" accessibilityLabel={t.label.replace('\n', ' ')}
        style={({ pressed }) => [card, { flex: 1, minHeight: 112, alignItems: 'center', justifyContent: 'center', gap: 9, paddingVertical: 12, paddingHorizontal: 6, backgroundColor: pressed ? C.soft2 : C.card }]}>
        <Glyph name={t.icon} size={34} color={CO.blue} /><T w="medium" size={15.5} color={C.navy} center style={{ lineHeight: 19 }}>{t.label}</T></Pressable>)}</View>)}
      <AdSlot place="community" />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}><T accessibilityRole="header" w="semibold" size={20} color={C.navy}>Beliebte Gruppen</T>
        <Pressable onPress={() => router.navigate('/customer/gruppen?zeig=alle' as any)} accessibilityRole="button" accessibilityLabel="Alle Gruppen ansehen" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T w="medium" size={15} color={CO.blue}>Alle ansehen</T><Icon name="right" size={19} color={CO.blue} /></Pressable></View>
      {!list.data ? <Loading /> : <View style={{ gap: 10 }}>{popular(list.data.groups, place).slice(0, 4).map(g => <GroupCard key={g.id} g={g} />)}</View>}
    </View>
  </Screen>;
}
export default function CommunityTab() { return <GroupGate><Community /></GroupGate>; }
