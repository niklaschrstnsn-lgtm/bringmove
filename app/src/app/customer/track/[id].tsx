import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, HeaderSub, Icon, Loading, MapSvg, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useOrder } from '@/lib/hooks';
import { get, type Track } from '@/lib/api';
import { ago, hm } from '@/lib/format';

export default function LiveTrack() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const t = useQuery({ queryKey: ['track', id], queryFn: () => get<Track>(`/orders/${id}/track`), refetchInterval: 8000 });
  if (!q.data) return <Screen header={<HeaderSub title="Live-Standort" />}><Loading /></Screen>;
  const o = q.data, d = o.driver!;
  return (
    <Screen header={<HeaderSub title="Live-Standort" />} padded={false} gap={0}>
      <MapSvg progress={t.data?.progress ?? 0} height={360} />
      <View style={{ paddingHorizontal: 20, marginTop: -40 }}>
        <Card padded style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="truck" size={28} color={C.blue} />
            <View><T size={13} color={C.muted}>Ankunft voraussichtlich</T><T w="extrabold" size={24} color={C.navy}>{o.status === 'in_transit' && t.data?.eta ? `${hm(t.data.eta)} Uhr` : o.status === 'at_dropoff' ? 'Am Lieferort' : o.status === 'delivered' ? 'Zugestellt' : '–'}</T></View></View>
          {t.data?.locationAt ? <T size={13} color={C.muted}>Standort aktualisiert {ago(t.data.locationAt)}</T> : <T size={13} color={C.muted}>Schätzung anhand der Strecke</T>}
          <View style={{ height: 1, backgroundColor: C.line }} />
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar initials={d.initials} /><View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{d.name}</T><T size={13} color={C.muted}>{d.vehicle} · {d.plate}</T></View>
            {o.thread && <Button small kind="outline" label="Chat" onPress={() => router.push(`/chat/${encodeURIComponent(o.thread!)}`)} style={{ minWidth: 80 }} />}</View>
          <T size={13} color={C.muted}>{o.pickup.district} → {o.drop.district}</T>
        </Card>
      </View>
    </Screen>
  );
}
