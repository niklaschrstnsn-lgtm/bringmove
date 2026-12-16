/* Shops: lokale Geschäfte nach Art, Geschäftsprofil mit Sortiment und Bestellung mit Lieferung (Test). */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, Empty, Info, Row, SectionHeader, Stars, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { distKm, productsOf, shopById, SHOPS, SHOP_TYPE_LABEL, type ShopType } from '../data/shops';
import { shopOffer, type Offer } from '../ai/proposals';
import { IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { Pill, ShopCard, km } from '../components/Cards';
import { TestOrderSheet } from '../components/TestOrderSheet';

const TYPES: ('all' | ShopType)[] = ['all', 'florist', 'restaurant', 'supermarket', 'retail'];

export function Shops() {
  const [t, setT] = useState<'all' | ShopType>('all');
  const list = SHOPS.filter(s => t === 'all' || s.type === t).sort((a, b) => distKm(a) - distKm(b));
  return (
    <ProtoScreen header={<SubHeader title="Shops" sub="Lokale Geschäfte mit Lieferung" />}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {TYPES.map(x => <Pill key={x} label={x === 'all' ? 'Alle' : SHOP_TYPE_LABEL[x]} on={t === x} onPress={() => setT(x)} />)}
      </View>
      {list.map(s => <ShopCard key={s.id} s={s} km={distKm(s)} onPress={() => router.push(p(`/shop/${s.id}`))} />)}
      <Info tone="grey">Weitere Geschäftsarten (Getränkemarkt, Bäckerei, Verleih …) lassen sich als neuer Eintrag ergänzen.</Info>
    </ProtoScreen>
  );
}

export function ShopDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = shopById(id);
  const [offer, setOffer] = useState<Offer | null>(null);
  if (!s) return <ProtoScreen header={<SubHeader title="Geschäft" />}><Empty icon="store" title="Nicht gefunden" text="Dieses Beispiel-Geschäft gibt es nicht." /></ProtoScreen>;
  const products = productsOf(s.id);
  return (
    <ProtoScreen header={<SubHeader title={s.name} sub={`${SHOP_TYPE_LABEL[s.type]} · ${s.district}`} />}>
      <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <IconBubble name={s.icon} size={60} color="#fff" bg={s.color} />
        <View style={{ flex: 1, gap: 3 }}>
          <T size={14.5}>{s.text}</T>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={s.rating} size={13} /><T size={12.5} color={C.muted}>{s.rating.toLocaleString('de-DE')} ({s.reviews} Bewertungen)</T></View>
        </View>
      </Card>
      <Card style={{ paddingVertical: 2 }}>
        <Row icon="clock" label="Geöffnet" value={s.open} />
        <Row icon="pin" label="Entfernung" value={km(distKm(s))} />
        <Row icon="truck" label="Lieferung" value="über BringMove-Fahrer oder Abholung" />
      </Card>
      <SectionHeader title="Sortiment" />
      {products.map(pr => {
        const o = shopOffer(pr);
        return (
          <Card key={pr.id} padded style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconBubble name={pr.icon} />
              <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>{pr.title}</T><T size={13} color={C.muted}>{pr.text}</T></View>
              <T w="extrabold" size={17} color={C.navy}>{money(pr.price)}</T>
            </View>
            {o ? <Button small kind="outline" label={`Mit Lieferung bestellen · ${money(o.total)}`} onPress={() => setOffer(o)} /> : <T size={13} color={C.muted}>Gerade kein Fahrer frei – nur Abholung.</T>}
          </Card>
        );
      })}
      <Info tone="grey">Preise und Sortiment sind Beispieldaten. Später zeigt BringMove nur Angaben mit Quelle und Aktualisierungszeit.</Info>
      <TestOrderSheet offer={offer} onClose={() => setOffer(null)} intentId={s.type === 'florist' ? 'flowers' : undefined} />
    </ProtoScreen>
  );
}
