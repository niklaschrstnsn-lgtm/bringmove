/* Mein Laden: Übersicht für Inhaber (shops.ts) – ohne Laden der Einstieg, mit Laden Zahlen, Katalog, Tarif und Sichtbarkeit */
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, HeaderSub, List, Loading, Row, Screen, T, Toggle } from '@/components/ui';
import { Glyph, Icon } from '@/components/Icon';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { money } from '@/lib/format';
import { C } from '@/lib/theme';
import { useMyShop } from '@/lib/shops';

const PERKS: [string, string][] = [['store', 'Eigenes Ladenprofil mit Logo und Titelbild'], ['clock', 'Öffnungszeiten & Standort mit Route'], ['boxes', 'Katalog mit deinen Artikeln'], ['heart', 'Kunden folgen dir und bewerten dich'], ['truck', 'Kuriere aus der Region liefern für deine Kunden']];

export default function MyShop() {
  const q = useMyShop();
  const { run, busy } = useAction();
  if (!q.data) return <Screen header={<HeaderSub title="Mein Laden" />}><Loading /></Screen>;
  const { shop: s, stats } = q.data;
  if (!s) return (
    <Screen header={<HeaderSub title="Mein Laden" />} footer={<Button label="Ladenprofil anlegen" arrow onPress={() => router.push('/shop/edit')} />}>
      <T w="bold" size={22} color={C.navy}>Dein Geschäft bei BringMove</T>
      <T color={C.muted}>Zeig Kunden aus deiner Region, was du anbietest.</T>
      <View style={{ gap: 12, marginTop: 4 }}>{PERKS.map(([i, t]) => <View key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Glyph name={i as any} size={26} /><T style={{ flex: 1 }}>{t}</T></View>)}</View>
    </Screen>
  );
  const visible = s.status !== 'hidden';
  return (
    <Screen header={<HeaderSub title="Mein Laden" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Card padded onPress={() => router.push(`/shops/${s.id}`)} accessibilityLabel="Ladenprofil ansehen" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {s.logoUrl ? <Image source={{ uri: s.logoUrl }} style={{ width: 56, height: 56, borderRadius: 8 }} /> : <View style={{ width: 56, height: 56, borderRadius: 8, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={22} color="#fff">{s.name.slice(0, 1).toUpperCase()}</T></View>}
        <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{s.name}</T><T size={14} color={C.muted}>{s.categoryLabel} · {s.city}</T><T size={14} color={C.blue}>So sehen Kunden deinen Laden</T></View>
        <Icon name="right" size={18} />
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[[String(stats?.followers ?? 0), 'Follower'], [s.rating.avg != null ? String(s.rating.avg).replace('.', ',') : '–', `${stats?.reviews ?? 0} Bewertungen`], [`${s.catalog.length}`, 'Artikel']].map(([v, l]) =>
          <Card key={l} padded style={{ flex: 1, alignItems: 'center', gap: 2 }}><T w="bold" size={20} color={C.navy}>{v}</T><T size={12.5} color={C.muted} center>{l}</T></Card>)}
      </View>
      <List>
        <Row icon="pencil" label="Ladenprofil bearbeiten" onPress={() => router.push('/shop/edit')} />
        <Row icon="plusCircle" label="Artikel hinzufügen" onPress={() => router.push('/shop/product')} />
        <Row icon="eye" label="Für Kunden sichtbar" right={<Toggle value={visible} label="Für Kunden sichtbar" onChange={v => run(() => post('/me/shop/visibility', { visible: v }), { title: v ? 'Dein Laden ist sichtbar' : 'Dein Laden ist ausgeblendet' }).then(() => q.refetch())} locked={busy} />} />
      </List>
      <T w="bold" size={17} color={C.navy}>Sortiment</T>
      {s.catalog.length ? <List>{s.catalog.map(p => (
        <Pressable key={p.id} onPress={() => router.push({ pathname: '/shop/product', params: { id: p.id } })} accessibilityRole="button" accessibilityLabel={`${p.title} bearbeiten`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, opacity: pressed ? 0.7 : 1 })}>
          {p.imageUrl ? <Image source={{ uri: p.imageUrl }} style={{ width: 48, height: 48, borderRadius: 6 }} /> : <View style={{ width: 48, height: 48, borderRadius: 6, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={22} color="#7C9BE8" /></View>}
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy} numberOfLines={1}>{p.title}</T><T size={13.5} color={C.muted}>{p.price == null ? 'Preis auf Anfrage' : money(p.price)}{p.available ? '' : ' · ausgeblendet'}</T></View>
          <Icon name="pencil" size={18} color={C.navySoft} />
        </Pressable>))}</List>
        : <T color={C.muted}>Noch keine Artikel. Füge deinen ersten Artikel hinzu – Name, Foto und Preis reichen.</T>}
      <Button label="Artikel hinzufügen" kind="outline" icon="plus" onPress={() => router.push('/shop/product')} />
    </Screen>
  );
}
