import { Linking, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, HeaderSub, Loading, MapSvg, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';

/** Navigation: öffnet die Karten-App mit der Zieladresse; danach „Ich bin da“ */
export default function Nav() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useOrder(id);
  const { run, busy } = useAction();
  if (!q.data) return <Screen header={<HeaderSub title="Navigation" />}><Loading /></Screen>;
  const o = q.data; const toDrop = o.status === 'in_transit'; const a = toDrop ? o.drop : o.pickup;
  const dest = encodeURIComponent(`${a.street}, ${a.zip} Darmstadt`);
  const open = () => Linking.openURL(Platform.OS === 'ios' ? `maps://?daddr=${dest}` : Platform.OS === 'android' ? `google.navigation:q=${dest}` : `https://www.google.com/maps/dir/?api=1&destination=${dest}`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest}`));
  const arrive = async () => { if (await run(() => post(`/orders/${id}/${toDrop ? 'arrive-dropoff' : 'arrive-pickup'}`))) router.replace(`/driver/${toDrop ? 'drop' : 'pickup'}/${id}`); };
  return (
    <Screen header={<HeaderSub title="Navigation" />} padded={false} gap={0}>
      <MapSvg progress={toDrop ? 0.55 : 0.3} seed={toDrop ? 11 : 5} height={360} />
      <View style={{ paddingHorizontal: 20, marginTop: -40 }}><Card padded style={{ gap: 8 }}>
        <T size={13} color={C.muted}>{toDrop ? 'Lieferung' : 'Abholung'}</T><T w="bold" size={18} color={C.navy}>{a.street}</T><T color={C.muted}>{a.zip} {a.district}</T>
        <Button label="In Karten-App öffnen" kind="outline" onPress={open} />
        <Button label={toDrop ? 'Ich bin am Lieferort' : 'Ich bin am Abholort'} loading={busy} onPress={arrive} />
      </Card></View>
    </Screen>
  );
}
