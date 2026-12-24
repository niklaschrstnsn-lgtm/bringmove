/* Ein Fahrer-Angebot: Details, Anbieter anschreiben, zum Festpreis buchen */
import { router, useLocalSearchParams } from 'expo-router';
import { Image, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Info, LinkBtn, List, Loading, Row, Screen, T } from '@/components/ui';
import { ProviderRow, SIZE_SHORT, areaLabel, comesWith, helpersLabel } from '@/components/ListingCard';
import { MODE_ICON } from '@/components/Modes';
import { C } from '@/lib/theme';
import { useFees } from '@/lib/fees';
import { ReportButton } from '@/components/Legal';
import { useSession } from '@/lib/session';
import { BookingSoon } from '@/components/BookingSoon';
import { useBookingOpen } from '@/lib/booking';
import { useAction } from '@/lib/hooks';
import { get, post, type Listing } from '@/lib/api';
import { money } from '@/lib/format';

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, me } = useSession();
  const fees = useFees(), open = useBookingOpen();
  const { run, busy } = useAction();
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => get<Listing>(`/listings/${id}`) });
  if (!q.data) return <Screen header={<HeaderSub title="Angebot" />}><Loading /></Screen>;
  const l = q.data;
  const isCustomer = !token || me?.role === 'customer';
  const book = () => router.push({ pathname: '/customer/request', params: { listing: l.id } });
  const contact = async () => {
    if (!token) { router.push('/login'); return; }
    const r = await run(() => post<{ thread: string }>(`/listings/${l.id}/contact`));
    if (r) router.push(`/chat/${encodeURIComponent(r.thread)}`);
  };
  return (
    <Screen header={<HeaderSub title="Angebot" />}
      footer={isCustomer && !l.mine ? <View style={{ gap: 4 }}>
        <Button label={`Für ${money(l.price)} buchen`} disabled={!l.bookable || !open} onPress={book} />
        <LinkBtn label={token ? 'Frage stellen' : 'Anmelden und Frage stellen'} onPress={contact} />
      </View> : undefined}>
      {l.vehiclePhoto && <View style={{ marginHorizontal: -20, marginTop: -14, height: 230, backgroundColor: '#EEF1F6' }}><Image source={{ uri: l.vehiclePhoto }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Foto vom Fahrzeug" /></View>}
      <T w="bold" size={22} color={C.navy}>{l.title}</T>
      <View style={{ gap: 2 }}><T w="bold" size={24} color={C.navy}>{money(l.price)}</T><T color={C.muted}>{`Gesamtpreis: ${money(Math.max(0, l.price - fees.serviceFee))} Lieferpreis (vom Kurier festgelegt) + ${money(fees.serviceFee)} Servicegebühr`}</T></View>
      {isCustomer && !l.mine && <BookingSoon text="Schau dir das Angebot schon an. Buchen kannst du es, sobald wir starten." />}
      {!l.bookable && <Info tone="grey">Dieses Angebot ist gerade nicht buchbar.</Info>}
      <Card padded><ProviderRow l={l} /></Card>
      {!!l.description && <T size={16}>{l.description}</T>}
      <List>
        <Row icon="expand" label="Größe" value={SIZE_SHORT[l.maxSize]} />
        <Row icon="users" label="Tragehilfe" value={helpersLabel(l.helpers)} />
        <Row icon="pin" label="Einsatzgebiet" value={l.area === 'all' ? areaLabel(l) : l.area.map(a => a.name).join('\n')} />
        {l.mode !== 'car' ? <Row icon={MODE_ICON[l.mode]} label="Lieferung" value={comesWith(l).replace(' · ', '\n')} /> : l.driver?.vehicle ? <Row icon="car" label="Fahrzeug" value={[l.driver.vehicle, l.driver.vehicleType && l.driver.vehicleType !== l.driver.vehicle ? l.driver.vehicleType : null, l.driver.plate].filter(Boolean).join('\n')} /> : null}
        {l.mode === 'car' && l.driver?.cargo ? <Row icon="expand" label="Ladefläche" value={l.driver.cargo} /> : null}
      </List>
      {l.driver && <LinkBtn label="Bewertungen ansehen" onPress={() => router.push(`/reviews/${l.driver!.id}`)} />}
      <Info>{'So funktioniert’s: Du gibst Gegenstand, Adressen und Zeitfenster an. Der Kurier bestätigt – dann bekommst du Abholcode und Übergabecode wie gewohnt. Kann er nicht, wird deine Anfrage automatisch für alle Kuriere sichtbar.'}</Info>
      {l.driver && !l.mine && !!token && <ReportButton userId={l.driver.id} />}
      {busy && <Loading />}
    </Screen>
  );
}
