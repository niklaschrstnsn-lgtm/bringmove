/* Marketplace: Inserate privat, gewerblich und lokal – suchen, filtern, mit Lieferung kaufen (Test). */
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Card, Chip, Empty, Info, Row, SectionHeader, T, Button } from '@/prototype/kit/ui';
import { C, F } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { LISTINGS, SELLER_LABEL, type Listing, type SellerType } from '../data/listings';
import { distKm } from '../data/shops';
import { listingOffer, type Offer } from '../ai/proposals';
import { IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { Kicker, Pill, km } from '../components/Cards';
import { PIcon } from '../components/ProtoIcon';
import { TestOrderSheet } from '../components/TestOrderSheet';
import { useProto } from '../store';

const FILTERS: { value: 'all' | SellerType; label: string }[] = [
  { value: 'all', label: 'Alle' }, { value: 'private', label: 'Privat' }, { value: 'business', label: 'Gewerblich' }, { value: 'local', label: 'Lokale Geschäfte' },
];
const priceText = (l: Listing) => (l.price > 0 ? `${money(l.price)}${l.negotiable ? ' VB' : ''}` : 'Zu verschenken');

function ListingCard({ l }: { l: Listing }) {
  return (
    <Card onPress={() => router.push(p(`/item/${l.id}`))} accessibilityLabel={`${l.title}, ${priceText(l)}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
      <IconBubble name={l.icon} size={60} color="#fff" bg={l.color} />
      <View style={{ flex: 1, gap: 3 }}>
        <T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{l.title}</T>
        <T w="extrabold" size={17} color={C.navy}>{priceText(l)}</T>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <Chip label={SELLER_LABEL[l.sellerType]} tone={l.sellerType === 'private' ? 'grey' : 'blue'} />
          <T size={12.5} color={C.muted}>{l.district} · {km(distKm(l))}</T>
        </View>
      </View>
      <PIcon name="right" size={18} />
    </Card>
  );
}

export function Market() {
  const { listings: own } = useProto();
  const [q, setQ] = useState('');
  const [f, setF] = useState<'all' | SellerType>('all');
  const all = [...own, ...LISTINGS];
  const needle = q.trim().toLowerCase();
  const list = all.filter(l => (f === 'all' || l.sellerType === f) && (!needle || `${l.title} ${l.category} ${l.district}`.toLowerCase().includes(needle)));
  return (
    <ProtoScreen header={<SubHeader title="Marktplatz" sub="Kaufen und verkaufen – privat, gewerblich, lokal" />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, height: 50 }}>
        <PIcon name="search" size={20} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Was suchst du?" placeholderTextColor="#8E98B3" accessibilityLabel="Marktplatz durchsuchen"
          style={{ flex: 1, fontFamily: F.medium, fontSize: 16, color: C.ink, outlineStyle: 'none' } as any} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {FILTERS.map(x => <Pill key={x.value} label={x.label} on={f === x.value} onPress={() => setF(x.value)} />)}
      </View>
      <Info tone="grey">Private und gewerbliche Angebote werden gleich behandelt. Sortiert nach Entfernung zu dir.</Info>
      {!list.length && <Empty icon="search" title="Nichts gefunden" text="Versuch es mit einem anderen Begriff oder Filter." />}
      {list.sort((a, b) => distKm(a) - distKm(b)).map(l => <ListingCard key={l.id} l={l} />)}
    </ProtoScreen>
  );
}

export function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { listings: own } = useProto();
  const l = [...own, ...LISTINGS].find(x => x.id === id);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [heavy, setHeavy] = useState(false);
  if (!l) return <ProtoScreen header={<SubHeader title="Inserat" />}><Empty icon="tag" title="Nicht gefunden" text="Dieses Beispiel-Inserat gibt es nicht." /></ProtoScreen>;
  const preview = listingOffer(l, heavy);
  return (
    <ProtoScreen header={<SubHeader title={l.title} sub={`${l.seller} · ${l.district}`} />}
      footer={preview ? <>
        <Button label={`Mit Lieferung kaufen · ${money(preview.total)}`} onPress={() => setOffer(preview)} />
        {l.size === 'L' && l.category === 'Möbel' && !l.mine && <Button label="Liefern und aufbauen lassen" kind="outline" onPress={() => router.push(p(`/project/new?item=${l.id}`))} />}
      </> : undefined}>
      <View style={{ height: 190, borderRadius: 18, backgroundColor: l.color, alignItems: 'center', justifyContent: 'center' }}>
        <PIcon name={l.icon} size={84} color="#fff" />
      </View>
      <View style={{ gap: 4 }}>
        <T w="extrabold" size={26} color={C.navy}>{priceText(l)}</T>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={SELLER_LABEL[l.sellerType]} tone={l.sellerType === 'private' ? 'grey' : 'blue'} />
          <Chip label={l.condition} tone="green" />
        </View>
      </View>
      <T>{l.text}</T>
      <Card style={{ paddingVertical: 2 }}>
        <Row icon="tag" label="Kategorie" value={l.category} />
        <Row icon="pin" label="Standort" value={`${l.district} · ${km(distKm(l))}`} />
        <Row icon="user" label="Verkäufer" value={l.seller} />
      </Card>
      {l.sellerType === 'private' && <Info tone="grey">Privatverkauf: in der Regel kein Widerrufsrecht und eingeschränkte Gewährleistung.</Info>}

      {preview && (
        <>
          <SectionHeader title="Kaufen und liefern lassen" />
          <T size={14} color={C.muted}>BringMove kombiniert den Kauf mit einem passenden Fahrer. Jeder Teil ist ein eigener Vertrag.</T>
          <Card padded style={{ gap: 10 }}>
            <Kicker>Vorschlag der KI</Kicker>
            {preview.lines.map(x => (
              <View key={x.label} style={{ flexDirection: 'row', gap: 10 }}><T size={14.5} style={{ flex: 1 }}>{x.label}</T><T w="medium" size={14.5}>{money(x.amount)}</T></View>
            ))}
            <View style={{ height: 1, backgroundColor: C.line }} />
            <View style={{ flexDirection: 'row' }}><T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>Gesamt</T><T w="extrabold" size={19} color={C.navy}>{money(preview.total)}</T></View>
            {(l.size === 'L' || l.size === 'M') && <Pill label={heavy ? 'Tragehilfe dabei' : 'Tragehilfe dazubuchen (+ 25 €)'} on={heavy} onPress={() => setHeavy(h => !h)} />}
          </Card>
        </>
      )}
      <TestOrderSheet offer={offer} onClose={() => setOffer(null)} details={[`Inserat: ${l.title}`, heavy ? 'Mit Tragehilfe' : 'Ohne Tragehilfe']} />
    </ProtoScreen>
  );
}
