/* Einsatzgebiet: Stadtteil als Standort, Umkreis in km, Benachrichtigung auch offline */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, HeaderSub, Info, Loading, Screen, Select, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { get, patch } from '@/lib/api';

type AreaInfo = { baseZip: string | null; baseDistrict: string | null; radiusKm: number; notifyOffline: boolean; radiusOptions: number[]; districts: { zip: string; name: string }[] };

export default function AreaScreen() {
  const q = useQuery({ queryKey: ['driverArea'], queryFn: () => get<AreaInfo>('/driver/area') });
  if (!q.data) return <Screen header={<HeaderSub title="Einsatzgebiet" />}><Loading /></Screen>;
  return <AreaForm a={q.data} />;
}

function AreaForm({ a }: { a: AreaInfo }) {
  const { run, busy } = useAction();
  const [zip, setZip] = useState(a.baseZip ?? '');
  const [radius, setRadius] = useState(a.radiusKm);
  const [offline, setOffline] = useState(a.notifyOffline);
  const save = async () => { if (await run(() => patch('/driver/area', { baseZip: zip || null, radiusKm: radius, notifyOffline: offline }), { title: 'Einsatzgebiet gespeichert', text: `Aufträge im Umkreis von ${radius} km.` })) router.back(); };
  return (
    <Screen header={<HeaderSub title="Einsatzgebiet" />} footer={<Button label="Speichern" loading={busy} onPress={save} />}>
      <View style={{ gap: 4 }}><T w="extrabold" size={26} color={C.navy}>Wo möchtest du fahren?</T><T size={16}>Du bekommst nur Aufträge, deren Abholung in deinem Umkreis liegt.</T></View>
      <Select icon="pin" label="Mein Standort (Stadtteil)" value={zip} onChange={setZip} options={[{ value: '', label: 'Kein fester Standort' }, ...a.districts.map(d => ({ value: d.zip, label: d.name }))]} />
      <T size={13} color={C.muted}>Solange du online bist und GPS an ist, zählt dein aktueller Standort. Sonst der gewählte Stadtteil.</T>
      <T w="bold" size={16} color={C.navy}>Umkreis</T>
      <ChoiceChips options={a.radiusOptions.map(r => ({ value: r, label: `${r} km` }))} value={radius} onChange={setRadius} />
      <T w="bold" size={16} color={C.navy}>Benachrichtigungen</T>
      <Check on={offline} onPress={() => setOffline(!offline)} label="Auch benachrichtigen, wenn ich offline bin – bei neuen Aufträgen und wenn ein Auftrag in meiner Nähe wieder frei wird" />
      <Info>{offline ? 'Du bekommst Mitteilungen auch offline. Angebote abgeben kannst du erst, wenn du online bist.' : 'Du bekommst Mitteilungen nur, solange du online bist.'}</Info>
    </Screen>
  );
}
