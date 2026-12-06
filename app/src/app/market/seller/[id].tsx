/* Marktplatz: öffentliches Verkäuferprofil (Vorname + Initial, Abzeichen, Bewertungen, aktive Inserate) */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Card, Empty, HeaderSub, Loading, Screen, Stars, T } from '@/components/ui';
import { Badge, ItemGrid } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { get, type MarketCard, type MarketSeller } from '@/lib/api';
import { dmy, rating } from '@/lib/format';

type Profile = { seller: MarketSeller; items: MarketCard[]; reviews: { stars: number; comment: string | null; at: number; name: string; as: string }[] };

export default function SellerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['market-seller', id], queryFn: () => get<Profile>(`/market/sellers/${id}`) });
  if (!q.data) return <Screen header={<HeaderSub title="Verkäufer" />}><Loading /></Screen>;
  const { seller: s, items, reviews } = q.data;
  return (
    <Screen header={<HeaderSub title="Verkäufer" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar initials={s.initials} size={72} />
        <T w="extrabold" size={24} color={C.navy}>{s.name}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{s.rating != null ? <><Stars value={s.rating} /><T color={C.muted}>{rating(s.rating)} · {s.ratingCount} Bewertung{s.ratingCount === 1 ? '' : 'en'}</T></> : <T color={C.muted}>Noch keine Bewertungen</T>}</View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          {s.phoneVerified && <Badge label="Telefon bestätigt" tone="green" />}{s.identityVerified && <Badge label="Identität geprüft" tone="green" />}
          <Badge label={`${s.sales} Verkauf${s.sales === 1 ? '' : 'e'}`} tone="grey" /><Badge label={`Dabei seit ${dmy(s.memberSince)}`} tone="grey" />
        </View>
      </View>
      <T w="bold" size={18} color={C.navy}>Aktive Inserate ({items.length})</T>
      {items.length ? <ItemGrid items={items} onOpen={i => router.push(`/market/item/${i.id}`)} /> : <Empty icon="tag" title="Keine aktiven Inserate" text="Gerade bietet diese Person nichts an." />}
      {reviews.length > 0 && <T w="bold" size={18} color={C.navy}>Bewertungen</T>}
      {reviews.map((r, n) => <Card key={n} padded style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Stars value={r.stars} size={14} /><T size={13} color={C.muted}>{r.name} ({r.as}) · {dmy(r.at)}</T></View>
        {r.comment ? <T>{r.comment}</T> : null}
      </Card>)}
    </Screen>
  );
}
