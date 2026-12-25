/* Läden vor Ort: suchen, nach Kategorie und Nähe, gefolgte Läden (vorerst aus: shopsLive in lib/shops.ts) */
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChoiceChips, Empty, Field, HeaderSub, LinkBtn, Loading, Screen, Segmented, T, Thumb } from '@/components/ui';
import { ShopRow, ShopsSoon } from '@/components/ShopParts';
import { SiteList, useSites } from '@/components/SiteList';
import { ZipField } from '@/components/ZipField';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { useSession } from '@/lib/session';
import { money } from '@/lib/format';
import { shopsLive, type ShopList } from '@/lib/shops';
import { useSitesLive } from '@/lib/local';

function Shops() {
  const { token, me } = useSession();
  const [term, setTerm] = useState(''), [cat, setCat] = useState(''), [tab, setTab] = useState<'all' | 'mine'>('all'), [zip, setZip] = useState(me?.homeAddress?.zip ?? '');
  const near = /^\d{5}$/.test(zip) ? zip : '';
  const params = new URLSearchParams({ ...(term.trim() ? { q: term.trim() } : {}), ...(cat ? { cat } : {}), ...(near ? { zip: near } : {}), ...(tab === 'mine' ? { following: '1' } : {}) }).toString();
  const q = useQuery({ queryKey: ['shops', params], queryFn: () => get<ShopList>(`/shops?${params}`), placeholderData: p => p });
  const list = q.data?.shops ?? [], w = useSites(term.trim() ? { q: term.trim() } : {}), sites = cat ? [] : (w.data ?? []).filter(x => tab === 'all' || x.following);
  return (
    <Screen header={<HeaderSub title="Läden" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {token && !me?.shopAccount && <Segmented options={[{ value: 'all', label: 'Alle Läden' }, { value: 'mine', label: 'Ich folge' }]} value={tab} onChange={setTab} />}
      <Field icon="search" value={term} onChangeText={setTerm} placeholder="Laden oder Artikel suchen" />
      <ZipField label="In der Nähe von (PLZ)" icon="pin" value={zip} onChange={setZip} mode="any" />
      {q.data && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
        <ChoiceChips options={[{ value: '', label: 'Alle' }, ...Object.entries(q.data.categories).map(([value, label]) => ({ value, label }))]} value={cat} onChange={setCat} /></ScrollView>}
      {!!q.data?.ads.length && <View><T size={13} color={C.muted}>Anzeige</T>
        {q.data.ads.map((a, i) => <View key={a.id}><ShopRow s={a.shop} first={!i} />{a.article && <Pressable onPress={() => router.push(`/shops/${a.shop.id}` as any)} accessibilityRole="button" accessibilityLabel={`Beworbener Artikel ${a.article.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 70, paddingBottom: 14 }}>
          {a.article.image && <Thumb uri={a.article.image} size={44} />}<T size={14.5} style={{ flex: 1 }}>{a.article.name}</T>{a.article.price != null && <T w="bold" size={14.5} color={C.navy}>{money(a.article.price)}</T>}</Pressable>}</View>)}
        <View style={{ height: 1, backgroundColor: C.lineStrong }} /></View>}
      {!q.data ? (q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />) : list.length ? <View>
        <T size={13} color={C.muted}>{near ? 'Die nächsten Läden zuerst' : 'Neue Läden zuerst'}</T>
        {list.map((s, i) => <ShopRow key={s.id} s={s} first={!i} />)}
      </View> : sites.length ? null : tab === 'mine' ? <Empty icon="heart" title="Du folgst noch keinem Laden" text="Tippe in einem Laden auf „Folgen“, dann bekommst du seine Neuigkeiten." />
        : <Empty icon="store" title="Keinen Laden gefunden" text="Versuche einen anderen Begriff oder eine andere Kategorie." />}
      {sites.length > 0 && <View style={{ gap: 2, marginTop: 6 }}><T w="bold" size={17} color={C.navy}>Geschäfte stellen sich vor</T><SiteList sites={sites} /></View>}
      {token && !me?.shopAccount && <LinkBtn label="Meine Reservierungen" icon="inbox" size={14.5} onPress={() => router.push('/shops/reservations' as any)} />}
      {me?.hasShop ? <LinkBtn label="Zu „Mein Laden“" icon="store" size={14.5} onPress={() => router.push('/shops/mine' as any)} />
        : !me?.shopAccount && <LinkBtn label="Du hast ein Geschäft? So kommst du dazu" icon="store" size={14.5} onPress={() => token ? router.push('/shops/mine' as any) : router.push({ pathname: '/register', params: { role: 'shop' } })} />}
    </Screen>
  );
}
/** Nur die Webseiten der Geschäfte, solange die Läden mit Artikeln noch aus sind */
function Sites() {
  const { token, me } = useSession(), [term, setTerm] = useState(''), [tab, setTab] = useState<'all' | 'mine'>('all'), q = useSites({ ...(term.trim() ? { q: term.trim() } : {}), ...(tab === 'mine' ? { following: '1' } : {}) });
  return <Screen header={<HeaderSub title="Geschäfte" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
    {token && !me?.shopAccount && <Segmented options={[{ value: 'all', label: 'Alle Geschäfte' }, { value: 'mine', label: 'Ich folge' }]} value={tab} onChange={setTab} />}
    <Field icon="search" value={term} onChangeText={setTerm} placeholder="Name, Branche oder Ort" />
    {!q.data ? (q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />) : q.data.length ? <SiteList sites={q.data} /> : tab === 'mine' ? <Empty icon="heart" title="Du folgst noch keinem Geschäft" text="Tippe bei einem Geschäft auf „Folgen“, dann bekommst du seine Neuigkeiten." /> : <Empty icon="store" title="Noch kein Geschäft gefunden" text="Versuche einen anderen Begriff." />}</Screen>;
}
export default function ShopsGate() { const sites = useSitesLive(); return shopsLive() ? <Shops /> : sites ? <Sites /> : <ShopsSoon />; }
