/* Meine Lieferadresse: eine feste Adresse, an die Transporte gebracht werden (z. B. nach Umzug ändern) */
import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Check, Field, HeaderSub, Info, LinkBtn, Screen, Select, Sheet, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { api, del } from '@/lib/api';
import { DISTRICTS, FLOORS } from '@/lib/format';
import { usePlace } from '@/lib/places';
import { ZipField } from '@/components/ZipField';

export default function HomeAddressEdit() {
  const me = useMe(); const h = me.homeAddress;
  const [street, setStreet] = useState(h?.street ?? ''), [zip, setZip] = useState(h?.zip ?? '');
  const [floor, setFloor] = useState(String(h?.floor ?? 0)), [elevator, setElevator] = useState(!!h?.elevator);
  const { run, done, busy, error } = useAction();
  const [remove, setRemove] = useState(false);
  const place = usePlace(zip, 'address');
  const save = async () => { if (await run(() => api('PUT', '/me/home-address', { street, zip, floor: Number(floor), elevator }), { title: 'Lieferadresse gespeichert', text: 'Sie wird bei neuen Anfragen automatisch eingetragen.', tick: true })) router.back(); };
  return <Screen header={<HeaderSub title={h ? 'Lieferadresse ändern' : 'Lieferadresse hinterlegen'} />} footer={<Button label="Speichern" loading={busy} done={done} onPress={save} why={street.trim().length < 3 ? 'Gib Straße und Hausnummer ein.' : 'Gib eine gültige Postleitzahl ein.'} disabled={street.trim().length < 3 || !(DISTRICTS[zip] || place.data?.serviced || place.data?.paused)} />}>
    <T size={16}>Hierhin bringen wir deine Einkäufe. Bei jeder Anfrage ist sie schon eingetragen – für einzelne Aufträge kannst du sie dort ändern.</T>
    <Field icon="pin" label="Straße und Hausnummer" value={street} onChangeText={setStreet} placeholder="Straße und Hausnummer" />
    <ZipField value={zip} onChange={setZip} source="address" />
    <Select icon="stairs" label="Stockwerk" value={floor} onChange={setFloor} options={FLOORS} />
    {Number(floor) > 0 && <Check on={elevator} onPress={() => setElevator(!elevator)} label="Es gibt einen Aufzug" />}
    <ErrorText>{error}</ErrorText>
    <Info>Die Abholadresse (z. B. beim Verkäufer) gibst du bei jedem Auftrag neu an.</Info>
    {h && <LinkBtn label="Lieferadresse entfernen" color={C.red} onPress={() => setRemove(true)} />}
    <Sheet visible={remove} onClose={() => setRemove(false)} title="Lieferadresse entfernen?" actions={<>
      <Button label="Adresse entfernen" kind="danger" loading={busy} onPress={async () => { if (await run(() => del('/me/home-address'), { title: 'Lieferadresse entfernt' })) { setRemove(false); router.back(); } }} />
      <Button label="Abbrechen" kind="outline" onPress={() => setRemove(false)} /></>}>
      <T>Bei neuen Anfragen musst du sie dann wieder selbst eintragen. Laufende Aufträge ändern sich nicht.</T>
    </Sheet>
  </Screen>;
}
