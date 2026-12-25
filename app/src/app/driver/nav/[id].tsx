import { Linking, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Loading, MapSvg, Screen, T } from '@/components/ui';
import { ArrivePickup } from '@/components/ArrivePickup';
import { LiveMap } from '@/components/LiveMap';
import { LiveShareCard } from '@/components/LiveShare';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { get, post, type Track } from '@/lib/api';
import { SlideButton } from '@/components/Confirm';

/** Navigation: öffnet die Karten-App mit der Zieladresse; danach „Ich bin da“ */
export default function Nav() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useOrder(id);
  const { run, busy } = useAction();
  const t = useQuery({ queryKey: ['track', id], queryFn: () => get<Track>(`/orders/${id}/track`), refetchInterval: 5000 });
  if (!q.data) return <Screen header={<HeaderSub title="Navigation" />}><Loading /></Screen>;
  const o = q.data; const toDrop = o.status === 'in_transit'; const a = toDrop ? o.drop : o.pickup;
  const dest = encodeURIComponent(`${a.street}, ${a.zip} ${a.district ?? ''}`.trim());
  // Fahrrad und zu Fuß: Route für Rad/Fußweg statt fürs Auto
  const m = o.mode === 'foot' ? 'walk' : o.mode === 'bike' || o.mode === 'cargobike' ? 'bike' : 'car';
  const web = `https://www.google.com/maps/dir/?api=1&destination=${dest}${m === 'walk' ? '&travelmode=walking' : m === 'bike' ? '&travelmode=bicycling' : ''}`;
  const open = () => Linking.openURL(Platform.OS === 'ios' ? `maps://?daddr=${dest}${m === 'walk' ? '&dirflg=w' : m === 'bike' ? '&dirflg=b' : ''}` : Platform.OS === 'android' ? `google.navigation:q=${dest}${m === 'walk' ? '&mode=w' : m === 'bike' ? '&mode=b' : ''}` : web).catch(() => Linking.openURL(web));
  const arrive = async () => { if (await run(() => post(`/orders/${id}/arrive-dropoff`))) router.replace(`/driver/drop/${id}`); };
  return (
    <Screen header={<HeaderSub title="Navigation" />} padded={false} gap={0}>
      {t.data?.pickup ? <LiveMap pickup={t.data.pickup} drop={t.data.drop} driver={t.data.driverPosition} heading={t.data.heading} route={t.data.route} target={t.data.target} height={380} />
        : <MapSvg progress={toDrop ? 0.55 : 0.3} seed={toDrop ? 11 : 5} height={380} />}
      <View style={{ paddingHorizontal: 20, marginTop: -40 }}><Card padded style={{ gap: 8 }}>
        <T size={13} color={C.muted}>{toDrop ? 'Lieferung' : 'Abholung'}</T><T w="bold" size={18} color={C.navy}>{a.street}</T><T color={C.muted}>{a.zip} {a.district}</T>
        {t.data?.remainingMin != null && <T w="semibold" color={C.blue}>ca. {t.data.remainingMin} Min.{t.data.remainingKm != null ? ` · ${String(t.data.remainingKm).replace('.', ',')} km` : ''}{t.data.etaSource === 'estimate' ? ' (geschätzt)' : ''}</T>}
        <Button label="In Karten-App öffnen" onPress={open} />
        {toDrop ? <SlideButton label="Ich bin am Lieferort" loading={busy} onConfirm={() => void arrive()} /> : <ArrivePickup order={o} onDone={() => router.replace(`/driver/pickup/${id}`)} />}
      </Card></View>
      <View style={{ paddingHorizontal: 20, paddingTop: 14 }}><LiveShareCard o={o} /></View>
    </Screen>
  );
}
