import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, HeaderSub, Info, Loading, Screen, T, Task, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';

export default function DelayAnswer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy } = useAction();
  if (!q.data) return <Screen header={<HeaderSub title="Verspätung" />}><Loading /></Screen>;
  const o = q.data, d = o.driver, dl = o.delay;
  if (!dl || !d) return <Screen header={<HeaderSub title="Verspätung" />}><Info>Keine offene Verspätung.</Info></Screen>;
  return (
    <Screen header={<HeaderSub title="Verspätung" />}>
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}><Thumb uri={o.image} size={88} /><View><T w="bold" size={19} color={C.navy}>{o.title}</T><T>{d.name}</T></View></Card>
      <Task icon="clock" inline title={`${d.name} verspätet sich`} text={`Neue Ankunftszeit:\n${dl.time} Uhr statt ${o.window.originalSlot ?? o.window.slot} Uhr${dl.reason ? `\nGrund: ${dl.reason}` : ''}`} />
      {dl.status !== 'pending' ? <><Info>{dl.status === 'accepted' ? 'Du hast die neue Zeit bestätigt.' : 'Du hast die neue Zeit abgelehnt. Es gilt das vereinbarte Zeitfenster.'}</Info><Button label="Zum Auftrag" onPress={() => router.dismissTo(`/customer/order/${id}`)} /></> : <>
        <Button label="Neue Zeit bestätigen" loading={busy} onPress={() => run(() => post(`/orders/${id}/delay/respond`, { accept: true }), { title: 'Neue Zeit bestätigt' })} />
        <Button label="Neue Zeit ablehnen" kind="outline" onPress={async () => {
          if (await run(() => post(`/orders/${id}/delay/respond`, { accept: false }), { title: 'Neue Zeit abgelehnt', text: `${d.name} weiß Bescheid. Es gilt das vereinbarte Zeitfenster.` })) router.dismissTo(`/customer/order/${id}`);
        }} />
        <Info tone="grey">Bis zu deiner Bestätigung gilt das vereinbarte Zeitfenster.</Info>
      </>}
    </Screen>
  );
}
