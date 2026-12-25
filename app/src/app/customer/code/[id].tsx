import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Check, CodeShow, HeaderSub, IconFill, Info, LinkBtn, Loading, Screen, Soft, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';
import { firstName, hm, money } from '@/lib/format';

export default function HandoverCode() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy } = useAction();
  const [c1, setC1] = useState(false), [c2, setC2] = useState(false);
  if (!q.data) return <Screen header={<HeaderSub title="Übergabe bestätigen" />}><Loading /></Screen>;
  const o = q.data, d = o.driver!;
  if (o.status === 'delivered') return (
    <Screen header={<HeaderSub title="Übergabe bestätigt" />}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}><IconFill name="ok" size={72} color={C.green} /><T w="bold" size={24} color={C.navy}>Übergabe abgeschlossen</T><T center>{o.title} wurde um {hm(o.times.delivered!)} Uhr zugestellt.</T></View>
      {!o.myRating && <Button label={`${d.name} bewerten`} onPress={() => router.replace(`/customer/rate/${o.id}`)} />}
      <Button label="Zur Startseite" kind="link" onPress={() => router.dismissTo('/customer')} />
    </Screen>
  );
  if (o.status !== 'at_dropoff') return <Screen header={<HeaderSub title="Übergabe" />}><Info>{`Der Code wird freigegeben, sobald ${d?.name ?? 'der Kurier'} am Lieferort ist.`}</Info></Screen>;
  return (
    <Screen header={<HeaderSub title="Übergabe bestätigen" />}>
      {!o.deliveryCode ? <>
        <Soft style={{ alignItems: 'center', gap: 8 }}><IconFill name="alert" size={40} color={C.orange} /><T w="bold" size={18} color={C.navy}>Erst prüfen, dann Code zeigen</T><T center>Mit dem Code bestätigst du, dass du deinen Gegenstand vollständig und unbeschädigt erhalten hast.</T></Soft>
        <Check label="Der Gegenstand ist vollständig." on={c1} onPress={() => setC1(!c1)} />
        <Check label="Ich habe keine Schäden festgestellt." on={c2} onPress={() => setC2(!c2)} />
        <Button label="Code anzeigen" why="Bestätige zuerst beide Punkte." disabled={!(c1 && c2)} loading={busy} onPress={() => run(() => post(`/orders/${id}/reveal-code`))} />
      </> : <>
        {o.payment?.status === 'direct' && o.payment.due === 'delivery' && !o.payment.paid && <Info icon="alert">{`Gib ${firstName(d.name)} zuerst ${money(o.payment.amount)} (${o.payment.methodText}). Nenne danach den Code.`}</Info>}
        <T center style={{ marginTop: 12 }}>Nenne {d.name} diesen Code:</T>
        <CodeShow code={o.deliveryCode} />
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator color={C.blue} /><T color={C.muted}>Warte auf Bestätigung durch {firstName(d.name)} …</T></View>
        <Info>Mit der Eingabe des Codes ist die Übergabe abgeschlossen. Gib den Code nicht vorab weiter.</Info>
      </>}
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
    </Screen>
  );
}
