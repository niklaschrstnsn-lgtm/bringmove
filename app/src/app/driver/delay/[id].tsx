import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, ChoiceChips, Field, HeaderSub, Info, Loading, Screen, Select, T, Thumb } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';

const fmt = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export default function ReportDelay() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useOrder(id);
  const { run, busy } = useAction();
  const [add, setAdd] = useState(30); const [reason, setReason] = useState('');
  if (!q.data) return <Screen header={<HeaderSub title="Verspätung melden" />}><Loading /></Screen>;
  const o = q.data; const m = (o.window.originalSlot ?? o.window.slot).match(/(\d\d):(\d\d)$/);
  const base = m ? Number(m[1]) * 60 + Number(m[2]) : 12 * 60; const time = fmt(base + add);
  return (
    <Screen header={<HeaderSub title="Verspätung melden" />}>
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}><Thumb uri={o.image} size={88} /><T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>Vereinbartes Zeitfenster:{'\n'}{o.window.slot} Uhr</T></Card>
      <T w="bold" size={16} color={C.navy}>Neue Ankunftszeit</T>
      <Select label="Uhrzeit" value={String(add)} onChange={v => setAdd(Number(v))} options={[15, 30, 45, 60, 90].map(x => ({ value: String(x), label: `${fmt(base + x)} Uhr` }))} />
      <ChoiceChips options={[15, 30, 60].map(x => ({ value: x, label: `+${x} Min.` }))} value={add} onChange={setAdd} />
      <T w="bold" size={16} color={C.navy}>Grund (optional)</T>
      <Field value={reason} onChangeText={setReason} placeholder="z. B. Stau auf der B3." />
      <Info>Der Kunde muss die neue Zeit bestätigen. Bis dahin gilt das vereinbarte Zeitfenster.</Info>
      <Button label="Neue Zeit senden" loading={busy} onPress={async () => { if (await run(() => post(`/orders/${id}/delay`, { time, reason }), { title: 'Neue Zeit gesendet', text: 'Der Kunde muss die neue Zeit bestätigen.' })) router.back(); }} />
    </Screen>
  );
}
