/* Marktplatz: Suchen und Stöbern (auch ohne Anmeldung) */
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Info, Loading, Screen, Segmented, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ItemGrid } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { get, type MarketCard } from '@/lib/api';
import { useMarketMeta } from '@/lib/market';

type Sort = 'new' | 'price_asc' | 'price_desc';

function CatChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff' }}>
    <T w="semibold" size={14} color={on ? '#fff' : C.navy}>{label}</T></Pressable>;
}

export default function Market() {
  const { token } = useSession();
  const meta = useMarketMeta();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [delivery, setDelivery] = useState(false);
  const [free, setFree] = useState(false);
  const [sellerType, setSellerType] = useState<'' | 'private' | 'business'>('');
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { cat } : {}), sort, ...(delivery ? { bringmove: '1' } : {}), ...(free ? { free: '1' } : {}), ...(sellerType ? { sellerType } : {}), limit: '60' }).toString();
  const list = useQuery({ queryKey: ['market', params], queryFn: () => get<{ total: number; items: MarketCard[] }>(`/market/items?${params}`) });
  const sell = () => router.push(token ? '/market/sell' : '/login');
  return (
    <Screen header={<HeaderSub title="Marktplatz" right={token ? <Pressable onPress={() => router.push('/market/mine')} accessibilityRole="button" accessibilityLabel="Mein Marktplatz" hitSlop={8}><Icon name="user" size={24} /></Pressable> : undefined} />}
      onRefresh={() => list.refetch()} refreshing={list.isRefetching}
      footer={<Button label="Artikel verkaufen" onPress={sell} />}>
      <View style={{ gap: 4 }}><T w="extrabold" size={28} color={C.navy}>Kaufen & verkaufen in Darmstadt</T><T size={15.5}>Gebrauchtes aus deiner Nachbarschaft – auf Wunsch liefert ein geprüfter BringMove-Fahrer.</T></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: C.field, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Icon name="search" size={22} color={C.muted} />
        <TextInput value={text} onChangeText={setText} onSubmitEditing={() => setQ(text.trim())} returnKeyType="search" placeholder="Wonach suchst du?" placeholderTextColor="#9AA3BA" accessibilityLabel="Marktplatz durchsuchen"
          style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 2 }} />
        {!!text && <Pressable onPress={() => { setText(''); setQ(''); }} accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={8}><Icon name="x" size={20} color={C.muted} /></Pressable>}
        <Pressable onPress={() => setQ(text.trim())} accessibilityRole="button" accessibilityLabel="Suchen" hitSlop={8}><T w="semibold" color={C.blue}>Suchen</T></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        <CatChip label="Alle" on={!cat} onPress={() => setCat('')} />
        {meta.data?.categories.map(c => <CatChip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(cat === c.id ? '' : c.id)} />)}
        <View style={{ width: 12 }} />
      </ScrollView>
      <Segmented options={[{ value: 'new' as const, label: 'Neueste' }, { value: 'price_asc' as const, label: 'Preis ↑' }, { value: 'price_desc' as const, label: 'Preis ↓' }]} value={sort} onChange={setSort} />
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Toggle value={delivery} onChange={setDelivery} label="Lieferung möglich" /><T size={14.5}>Lieferung möglich</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Toggle value={free} onChange={setFree} label="Zu verschenken" /><T size={14.5}>Zu verschenken</T></View>
      </View>
      <Segmented options={[{ value: '' as const, label: 'Alle Anbieter' }, { value: 'private' as const, label: 'Privat' }, { value: 'business' as const, label: 'Händler' }]} value={sellerType} onChange={setSellerType} />
      {!list.data ? <Loading /> : list.data.items.length === 0
        ? <Empty icon="search" title={q || cat || delivery || free || sellerType ? 'Nichts gefunden' : 'Noch keine Inserate'} text={q || cat || delivery || free || sellerType ? 'Versuch es mit anderen Suchbegriffen oder weniger Filtern.' : 'Sei die oder der Erste: Stell deinen ersten Artikel ein – kostenlos.'} />
        : <><T size={13.5} color={C.muted}>{list.data.total} {list.data.total === 1 ? 'Inserat' : 'Inserate'}</T><ItemGrid items={list.data.items} onOpen={i => router.push(`/market/item/${i.id}`)} /></>}
      <Info tone="grey">Bezahlen kannst du privat beim Verkäufer oder über BringMove (Geld wird bis zum Erhalt zurückgehalten, aktuell im Testmodus). Auf Wunsch liefert ein BringMove-Fahrer.</Info>
    </Screen>
  );
}
