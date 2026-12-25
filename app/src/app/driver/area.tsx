/* Einsatzgebiet: Standort per PLZ (ganz Deutschland), Umkreis in km mit Karte, Benachrichtigung auch offline */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, HeaderSub, Info, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { ZipField } from '@/components/ZipField';
import { RadiusMap } from '@/components/RadiusMap';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { get, patch } from '@/lib/api';
import { usePlace, zipOk } from '@/lib/places';

type AreaInfo = { baseZip: string | null; baseDistrict: string | null; radiusKm: number; notifyOffline: boolean; radiusOptions: number[] };

export default function AreaScreen() {
  const q = useQuery({ queryKey: ['driverArea'], queryFn: () => get<AreaInfo>('/driver/area') });
  if (!q.data) return <Screen header={<HeaderSub title="Einsatzgebiet" />}><Loading /></Screen>;
  return <AreaForm a={q.data} />;
}

function AreaForm({ a }: { a: AreaInfo }) {
  const { run, done, busy } = useAction();
  const [zip, setZip] = useState(a.baseZip ?? '');
  const [radius, setRadius] = useState(a.radiusKm);
  const [offline, setOffline] = useState(a.notifyOffline);
  const place = usePlace(zip, 'driver');
  const ok = zipOk(zip) && !!place.data?.known;
  const invalid = !!zip && !ok;
  const save = async () => {
    if (await run(() => patch('/driver/area', { baseZip: zip || null, radiusKm: radius, notifyOffline: offline }), { title: 'Einsatzgebiet gespeichert', text: zip ? `Aufträge bis ${radius} km um ${place.data?.name ?? zip}.` : `Aufträge im Umkreis von ${radius} km.`, tick: true })) router.back();
  };
  return (
    <Screen header={<HeaderSub title="Einsatzgebiet" />} footer={<Button label="Speichern" loading={busy} done={done} disabled={invalid} onPress={save} />}>
      <View style={{ gap: 4 }}><T w="bold" size={22} color={C.navy}>Wo möchtest du fahren?</T><T size={16}>Du bekommst nur Aufträge, deren Abholung in deinem Umkreis liegt.</T></View>
      <ZipField label="Mein Standort (PLZ)" icon="pin" value={zip} onChange={setZip} mode="any" source="driver" />
      {!zip ? <View style={{ gap: 2 }}>
        <T size={13} color={C.muted}>Ohne PLZ siehst du Aufträge aus allen Gebieten. Mit PLZ gilt dein Umkreis.</T>
      </View> : <View style={{ alignSelf: 'flex-start' }}><LinkBtn label="Kein fester Standort" size={14} color={C.muted} onPress={() => setZip('')} /></View>}
      <T w="bold" size={16} color={C.navy}>Umkreis</T>
      <ChoiceChips options={a.radiusOptions.map(r => ({ value: r, label: `${r} km` }))} value={radius} onChange={setRadius} />
      {ok && <RadiusMap zip={zip} km={radius} />}
      {ok && place.data && !place.data.serviced && <Info tone="grey">{`In ${place.data.name} ist BringMove noch nicht gestartet. Wir melden uns, sobald es dort losgeht – Aufträge in deinem Umkreis bekommst du trotzdem, falls er bis in ein aktives Gebiet reicht.`}</Info>}
      <T size={13} color={C.muted}>Es zählt nur die PLZ oben. Dein GPS-Standort wird dafür nicht benutzt.</T>
      <T w="bold" size={16} color={C.navy}>Benachrichtigungen</T>
      <Check on={offline} onPress={() => setOffline(!offline)} label="Auch neue Aufträge melden, wenn ich offline bin (freiwillig, jederzeit abschaltbar)" />
      <Info>{offline ? 'Neue Aufträge melden wir dir auch offline. Angebote abgeben kannst du erst, wenn du online bist.' : 'Offline melden wir dir keine neuen Aufträge. Nachrichten und Mitteilungen zu deinen laufenden Aufträgen bekommst du trotzdem.'}</Info>
    </Screen>
  );
}
