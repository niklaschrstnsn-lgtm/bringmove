/* Meine Angebote: Fahrer und Unternehmen bieten sich zum Festpreis an */
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { Button, Empty, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { ListingCard } from '@/components/ListingCard';
import { C } from '@/lib/theme';
import { useFees } from '@/lib/fees';
import { useMe } from '@/lib/session';
import { get, type Listing } from '@/lib/api';

export default function MyListings() {
  const { model } = useFees();
  const me = useMe();
  const q = useQuery({ queryKey: ['my-listings'], queryFn: () => get<Listing[]>('/driver/listings') });
  const verified = me.driver?.verification === 'verified';
  const priv = me.driver?.trade?.status === 'none'; // private Mitnahme: keine eigenen Festpreise (trade.ts)
  const active = q.data?.filter(l => l.active).length ?? 0;
  return (
    <Screen header={<HeaderSub title="Meine Angebote" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={verified && !priv ? <Button label="Neues Angebot" why="Mehr als 5 Angebote gleichzeitig gehen nicht." disabled={active >= 5} onPress={() => router.push('/driver/listing')} /> : undefined}>
      <View style={{ gap: 4 }}><T w="bold" size={22} color={C.navy}>Festpreis-Angebote</T>
        <T size={16}>Biete dich zu einem festen Preis an, mit dem Auto, dem Rad oder zu Fuß. Kunden buchen dich direkt oder schreiben dich vorher an. Du bestätigst jede Buchung selbst.</T></View>
      {priv && <Info>Festpreis-Angebote gibt es nur für gewerbliche Kuriere. Als privater Kurier gibst du Angebote zu einzelnen Aufträgen ab.</Info>}
      {!verified && <Info>Angebote kannst du nach erfolgreicher Prüfung veröffentlichen.</Info>}
      {!q.data ? <Loading /> : q.data.length === 0
        ? <Empty icon="truck" title="Noch keine Angebote" text="Zum Beispiel: „Kleintransport in der Stadt, bis Größe M, 25 €“." />
        : q.data.map(l => <ListingCard key={l.id} l={l} showStatus onPress={() => router.push({ pathname: '/driver/listing', params: { id: l.id } })} />)}
      {active >= 5 && <Info tone="grey">Du hast 5 aktive Angebote. Pausiere eines, um ein neues zu veröffentlichen.</Info>}
      <Info tone="grey">Den Preis legst du selbst fest, und du kannst jede Buchung ohne Nachteile ablehnen. {model}</Info>
    </Screen>
  );
}
