import { View } from 'react-native';
import { vehicleText } from '@/components/Modes';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, HeaderSub, Icon, Loading, MapSvg, Screen, T } from '@/components/ui';
import { LiveMap } from '@/components/LiveMap';
import { LiveBadge } from '@/components/LiveShare';
import { C } from '@/lib/theme';
import { useOrder } from '@/lib/hooks';
import { get, type Track } from '@/lib/api';
import { ago, hm } from '@/lib/format';

/** Überschrift je nach Fahrtabschnitt: Restzeit groß, Ankunftszeit klein */
function headline(status: string, t?: Track, away = false) {
  if (status === 'at_dropoff') return <T w="bold" size={22} color={C.navy}>Am Lieferort</T>;
  if (status === 'delivered') return <T w="bold" size={22} color={C.navy}>Zugestellt</T>;
  if (status === 'in_transit' && t?.remainingMin != null) return <>
    <T size={13} color={C.muted}>Ankunft in</T>
    <T w="bold" size={22} color={C.navy}>ca. {t.remainingMin} Min.{t.remainingKm != null ? <T size={15} color={C.muted}>{`  · ${String(t.remainingKm).replace('.', ',')} km`}</T> : null}</T>
    {t.eta ? <T size={13} color={C.muted}>voraussichtlich {hm(t.eta)} Uhr</T> : null}</>;
  if (status === 'confirmed' || status === 'at_pickup') return <>
    <T size={13} color={C.muted}>{status === 'at_pickup' ? 'Kurier ist am Abholort' : away ? 'Kurier ist auf dem Weg zur Abholung' : 'Abholung steht an'}</T>
    <T w="extrabold" size={22} color={C.navy}>{status === 'confirmed' && t?.remainingMin != null ? `ca. ${t.remainingMin} Min. bis zur Abholung` : status === 'confirmed' && !away ? 'Noch nicht losgefahren' : 'Abholung läuft'}</T></>;
  return <T w="bold" size={22} color={C.navy}>–</T>;
}

export default function LiveTrack() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const t = useQuery({ queryKey: ['track', id], queryFn: () => get<Track>(`/orders/${id}/track`), refetchInterval: 5000 });
  if (!q.data) return <Screen header={<HeaderSub title="Lieferung verfolgen" />}><Loading /></Screen>;
  const o = q.data, d = o.driver!;
  return (
    <Screen header={<HeaderSub title="Lieferung verfolgen" />} padded={false} gap={0}>
      {t.data?.pickup ? <LiveMap pickup={t.data.pickup} drop={t.data.drop} driver={t.data.driverPosition} heading={t.data.heading} route={t.data.route} target={t.data.target} height={380} follow />
        : <MapSvg progress={t.data?.progress ?? 0} height={380} />}
      <View style={{ paddingHorizontal: 20, marginTop: -40 }}>
        <Card padded style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="truck" size={28} color={C.blue} />
            <View style={{ flex: 1 }}>{headline(o.status, t.data, !!o.times.setOff)}</View></View>
          {t.data?.sharing ? <><LiveBadge />
              {!!t.data.street && !!t.data.driverPosition && <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="pin" size={20} color={C.blue} /><T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>{`Gerade hier: ${t.data.street}`}</T></View>}
              <T size={13} color={C.muted}>{t.data.simulated ? 'Demo: simulierte Lieferfahrt. In der App siehst du auf der Karte, in welcher Straße der Kurier ist.'
                : t.data.locationAt ? `${t.data.precise ? 'Position' : 'Ungefähre Position'} aktualisiert ${ago(t.data.locationAt)}${t.data.etaSource === 'route' ? ' · Fahrzeit über Straßen berechnet' : ' · Fahrzeit geschätzt'}`
                  : 'Die Position erscheint gleich. Bis dahin ist die Ankunft geschätzt.'}</T></>
            : o.status === 'in_transit' && t.data ? <T size={13} color={C.muted}>Kein Live-Standort für diesen Auftrag, die Ankunft ist geschätzt. Kuriere entscheiden freiwillig, ob sie ihn teilen. Fragen kannst du im Chat stellen.</T> : null}
          <View style={{ height: 1, backgroundColor: C.line }} />
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar initials={d.initials} /><View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{d.name}</T><T size={13} color={C.muted}>{vehicleText(d, o.mode)}</T></View>
            {o.thread && <Button small kind="outline" label="Chat" onPress={() => router.push(`/chat/${encodeURIComponent(o.thread!)}`)} style={{ minWidth: 80 }} />}</View>
          <T size={13} color={C.muted}>{o.pickup.district} → {o.drop.district}</T>
        </Card>
      </View>
    </Screen>
  );
}
