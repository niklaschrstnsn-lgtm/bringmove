/* Läden aus der Region: suchen, nach Kategorie filtern, gefolgte Läden (shops.ts) */
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card, Empty, Field, HeaderSub, Loading, Screen, Segmented, Stars, T } from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { get } from '@/lib/api';
import { useMe } from '@/lib/session';
import { rating } from '@/lib/format';
import { C } from '@/lib/theme';
import { useShopsMeta, type ShopCard } from '@/lib/shops';

export default function Shops() {
  const me = useMe();
  const meta = useShopsMeta();
  const [tab, setTab] = useState<'all' | 'follow'>('all');
  const [q, setQ] = useState(''), [cat, setCat] = useState('');
  const zip = me?.homeAddress?.zip ?? '';
  const list = useQuery({
    queryKey: ['shops', tab, q, cat, zip],
    queryFn: () => tab === 'follow' ? get<{ shops: ShopCard[] }>('/me/follows') : get<{ shops: ShopCard[] }>(`/shops?q=${encodeURIComponent(q.trim())}&category=${cat}&zip=${zip}`),
  });
  const cats = [{ value: '', label: 'Alle' }, ...Object.entries(meta.data?.categories ?? {}).map(([value, label]) => ({ value, label }))];
  return (
    <Screen header={<HeaderSub title="Läden aus der Region" />} onRefresh={() => list.refetch()} refreshing={list.isRefetching}>
      <T color={C.muted}>Geschäfte und Firmen in deiner Nähe: folgen, Sortiment ansehen, bewerten – und liefern lassen.</T>
      {me && <Segmented value={tab} onChange={setTab} options={[{ value: 'all', label: 'Entdecken' }, { value: 'follow', label: 'Gefolgt' }]} />}
      {tab === 'all' && <>
        <Field icon="search" label="Laden, Ort oder Stichwort" value={q} onChangeText={setQ} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
          {cats.map(c => { const on = c.value === cat; return (
            <Pressable key={c.value} onPress={() => setCat(c.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.label}
              style={{ paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: 'center', borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, backgroundColor: on ? C.soft : '#fff' }}>
              <T size={14} w={on ? 'semibold' : 'medium'} color={on ? C.blue : C.navy}>{c.label}</T>
            </Pressable>); })}
        </ScrollView>
      </>}
      {list.isLoading ? <Loading /> : !list.data?.shops.length
        ? <Empty icon="store" title={tab === 'follow' ? 'Du folgst noch keinem Laden' : 'Noch keine Läden'} text={tab === 'follow' ? 'Folge Läden, um Neuigkeiten aus ihrem Sortiment zu sehen.' : q || cat ? 'Nichts gefunden. Versuche einen anderen Begriff.' : 'Sobald Geschäfte aus deiner Region mitmachen, findest du sie hier.'} />
        : list.data.shops.map(s => <ShopRow key={s.id} s={s} />)}
      {me && <Card padded onPress={() => router.push('/shop')} accessibilityLabel="Du hast ein Geschäft?" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Glyph name="store" size={30} />
        <View style={{ flex: 1 }}><T w="bold" color={C.navy}>Du hast ein Geschäft?</T><T size={14} color={C.muted}>Lege kostenlos dein Ladenprofil mit Sortiment an.</T></View>
      </Card>}
    </Screen>
  );
}

export function ShopRow({ s }: { s: ShopCard }) {
  return (
    <Pressable onPress={() => router.push(`/shops/${s.id}`)} accessibilityRole="button" accessibilityLabel={s.name}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, opacity: pressed ? 0.7 : 1 })}>
      {s.logoUrl ? <Image source={{ uri: s.logoUrl }} style={{ width: 60, height: 60, borderRadius: 8, backgroundColor: C.soft }} />
        : <View style={{ width: 60, height: 60, borderRadius: 8, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={22} color={C.blue}>{s.name.slice(0, 1).toUpperCase()}</T></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={16} color={C.navy} numberOfLines={1}>{s.name}</T>
        <T size={13.5} color={C.muted} numberOfLines={1}>{s.categoryLabel} · {s.city}{s.km != null && s.km < 9000 ? ` · ${String(s.km).replace('.', ',')} km` : ''}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {s.rating.avg != null ? <><Stars value={s.rating.avg} size={13} /><T size={13} color={C.muted}>{rating(s.rating.avg)} ({s.rating.count})</T></> : <T size={13} color={C.muted}>Noch keine Bewertungen</T>}
          <T size={13} w="semibold" color={s.openNow ? C.green : C.muted}>{s.openNow ? 'Geöffnet' : 'Geschlossen'}</T>
        </View>
      </View>
    </Pressable>
  );
}
