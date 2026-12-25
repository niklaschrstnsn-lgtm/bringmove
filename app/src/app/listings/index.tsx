/* Fahrer-Angebote zum Festpreis durchsuchen (auch ohne Anmeldung) */
import { useFees } from '@/lib/fees';
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChoiceChips, Empty, Grid, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { ListingCard } from '@/components/ListingCard';
import { C } from '@/lib/theme';
import { get, type Listing } from '@/lib/api';

export default function Listings() {
  const { direct } = useFees();
  const [size, setSize] = useState<'' | 'XS' | 'S' | 'M' | 'L'>('');
  const q = useQuery({ queryKey: ['listings', size], queryFn: () => get<Listing[]>(`/listings${size ? `?size=${size}` : ''}`) });
  return (
    <Screen wide header={<HeaderSub title="Kurier-Angebote" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ gap: 4 }}><T w="bold" size={22} color={C.navy}>Kurier-Angebote durchstöbern</T><T size={16}>Kuriere mit Auto, Rad oder zu Fuß und Transportunternehmen aus deiner Region legen ihre Preise hier selbst fest. Direkt buchen oder vorher Fragen stellen.</T></View>
      <T w="bold" size={15} color={C.navy}>Wie groß ist dein Gegenstand?</T>
      <ChoiceChips options={[{ value: '' as const, label: 'Alle' }, { value: 'XS' as const, label: 'Sehr klein' }, { value: 'S' as const, label: 'Klein' }, { value: 'M' as const, label: 'Mittel' }, { value: 'L' as const, label: 'Groß' }]} value={size} onChange={setSize} />
      {!q.data ? <Loading /> : q.data.length === 0
        ? <Empty icon="truck" title="Noch keine Angebote" text={size ? 'Für diese Größe gibt es gerade kein Angebot. Stell einfach eine Anfrage – Kuriere schicken dir Angebote.' : 'Gerade gibt es keine Kurier-Angebote. Stell eine Anfrage – Kuriere schicken dir Angebote.'} />
        : <Grid>{q.data.map(l => <ListingCard key={l.id} l={l} onPress={() => router.push(`/listings/${l.id}`)} />)}</Grid>}
      <Info tone="grey">{direct ? 'Angezeigt ist der Preis, den du direkt an den Kurier zahlst.' : 'Angezeigt ist der Gesamtpreis: Lieferpreis plus Servicegebühr.'} Lieber Preise vergleichen? Stell eine normale Anfrage.</Info>
    </Screen>
  );
}
