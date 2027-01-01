/* Marktplatz in der Ansicht „Einfach & groß“ (Wunsch Eigentümer 25.12.2026): suchen, Bereich und Ort wählen, große Artikel untereinander.
 * Gleiche Inserate und Endpunkte wie screens/Market.tsx, aber ohne Filter, Galerie und Gesuche. Kaufen, Schreiben und Verkaufen laufen über die normalen Seiten. */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { EasyHead, BigPick, MintNote } from './Easy';
import { Badge, priceLabel } from './ItemCard';
import { LoadState } from './LoadState';
import { Button, Empty, Field, Icon, Loading, Screen, T, Photo } from './ui';
import { get, type MarketCard } from '@/lib/api';
import { short, listedOn } from '@/lib/format';
import { useMarketMeta, useMarketPlace } from '@/lib/market';
import { zipOk } from '@/lib/places';
import { useSession } from '@/lib/session';
import { C, R } from '@/lib/theme';

const STEP = 10;
export function EasyMarket() {
  const { token } = useSession(), meta = useMarketMeta(), { zip, radius } = useMarketPlace();
  const [text, setText] = useState(''), [q, setQ] = useState(''), [cat, setCat] = useState(''), [count, setCount] = useState(STEP);
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setCount(STEP); }, 350); return () => clearTimeout(t); }, [text]);
  const place = zipOk(zip), params = new URLSearchParams({ kind: 'offer', sort: place ? 'near' : 'new', limit: '60', ...(q ? { q } : {}), ...(cat ? { cat } : {}), ...(place ? { zip, ...(radius ? { radius } : {}) } : {}) }).toString();
  const list = useQuery({ queryKey: ['market', params], queryFn: () => get<{ total: number; items: MarketCard[] }>(`/market/items?${params}`) });
  const items = list.data?.items ?? [], narrow = !!(q || cat || place), where = place ? `${zip}${radius ? `, ${radius} km Umkreis` : ''}` : 'Überall', go = (to: string) => router.push((token ? to : '/login') as any);
  return <Screen gap={16} header={<EasyHead title="Marktplatz" onBack={() => router.canGoBack() ? router.back() : router.navigate(token ? '/customer' : '/')} />} onRefresh={() => list.refetch()} refreshing={list.isRefetching}>
    <T size={17} color={C.navy}>Gebrauchtes und Neues von Menschen aus Ihrer Nähe.</T>
    <Field icon="search" value={text} onChangeText={setText} placeholder="Was suchen Sie?" />
    <BigPick icon="grid" label="Bereich" value={cat} onChange={v => { setCat(v); setCount(STEP); }} options={[{ value: '', label: 'Alles' }, ...(meta.data?.categories ?? []).map(c => ({ value: c.id as string, label: c.name }))]} />
    <Pressable onPress={() => router.push('/market/location')} accessibilityRole="button" accessibilityLabel={`Ort und Umkreis: ${where}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 48, alignItems: 'center' }}><Icon name="pin" size={44} color={C.green} /></View>
      <View style={{ flex: 1, gap: 6 }}><T w="bold" size={17} color={C.navy}>Ort</T><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 16, borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: '#fff' }}><T w="medium" size={16.5} color={C.navy} style={{ flex: 1 }}>{where}</T><Icon name="right" size={24} color={C.navy} /></View></View>
    </Pressable>
    {list.isError && !list.data ? <LoadState q={list} what="Die Artikel" /> : !list.data ? <Loading />
      : !items.length ? <Empty icon="search" title={narrow ? 'Nichts gefunden' : 'Noch keine Artikel'} text={narrow ? 'Bitte versuchen Sie ein anderes Wort oder wählen Sie einen größeren Umkreis.' : 'Schauen Sie bald wieder vorbei.'} />
      : <><T accessibilityRole="header" w="bold" size={19} color={C.navy}>{list.data.total === 1 ? '1 Artikel' : `${list.data.total} Artikel`}</T>
        {items.slice(0, count).map(i => <EasyItem key={i.id} i={i} />)}
        {count < items.length && <Button label="Mehr Artikel zeigen" kind="outline" onPress={() => setCount(count + STEP)} />}</>}
    <View style={{ gap: 10, marginTop: 6 }}><T accessibilityRole="header" w="bold" size={19} color={C.navy}>Möchten Sie selbst etwas verkaufen?</T>
      <Button label="Artikel verkaufen" icon="tag" onPress={() => go('/market/sell')} />
      {!!token && <Button label="Meine Käufe und Verkäufe" kind="outline" icon="list" onPress={() => go('/market/mine')} />}</View>
    <MintNote title="Sicher kaufen" text="Sehen Sie sich den Artikel an, bevor Sie bezahlen. Geben Sie nie Ihre Bankdaten oder Passwörter weiter." />
  </Screen>;
}
/** Ein Artikel über die ganze Breite. Bezahlte Plätze bleiben als „Anzeige“ erkennbar */
function EasyItem({ i }: { i: MarketCard }) {
  return <Pressable onPress={() => router.push(`/market/item/${i.id}`)} accessibilityRole="button" accessibilityLabel={`${i.title}, ${priceLabel(i)}`} style={({ pressed }) => ({ borderWidth: 1, borderColor: C.line, borderRadius: R.card, backgroundColor: '#fff', overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
    <View style={{ width: '100%', height: 200, backgroundColor: C.soft2 }}>{i.image ? <Photo source={{ uri: i.image }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={48} color={C.grey} /></View>}
      {(i.top || i.status !== 'active') && <View style={{ position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', gap: 6 }}>{i.top && <Badge label="Anzeige" />}{i.status === 'reserved' && <Badge label="Reserviert" tone="orange" />}</View>}</View>
    <View style={{ padding: 14, gap: 4 }}><T raw w="bold" size={18} color={C.navy}>{i.title}</T><T w="extrabold" size={20} color={i.priceType === 'free' ? C.green : C.navy}>{priceLabel(i).replace(/ VB$/, ', verhandelbar')}</T>
      <T size={15} color={C.muted}>{short(i.district)}{i.km != null ? `, ${String(i.km).replace('.', ',')} km entfernt` : ''}{i.business ? ', vom Händler' : ''}{i.publishedAt ? `, eingestellt: ${listedOn(i.publishedAt)}` : ''}</T>
      {i.bringmove && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="truck" size={22} color={C.green} /><T w="semibold" size={15} color={C.green}>Ein Kurier kann es bringen</T></View>}
      <View accessibilityElementsHidden style={{ minHeight: 48, marginTop: 8, borderRadius: 24, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={16.5} color="#fff">Ansehen</T></View></View>
  </Pressable>;
}
