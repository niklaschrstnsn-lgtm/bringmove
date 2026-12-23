/* Transportarten ändern (Profil → Transportarten). Weglassen geht sofort; das Auto neu dazunehmen
 * braucht Führerschein, Fahrzeug und Kennzeichen und löst eine kurze Neuprüfung aus (PATCH /api/driver/modes). */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Icon, IconFill, Info, Screen, T } from '@/components/ui';
import { ModePicker, type Mode } from '@/components/Modes';
import { VehiclePicker, vehicleBody, vehicleValid, type VehicleValue } from '@/components/VehiclePicker';
import { C } from '@/lib/theme';
import { useMe, useSession } from '@/lib/session';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { patch, type Me } from '@/lib/api';

type Pic = { id: string; local: string } | null;

export default function Modes() {
  const me = useMe(); const before = (me.driver?.modes ?? ['car']) as Mode[];
  const [modes, setModes] = useState<Mode[]>(before);
  const addsCar = modes.includes('car') && !before.includes('car');
  const [lic, setLic] = useState<Pic[]>([null, null]);
  const [veh, setVeh] = useState<VehicleValue>({ model: '', custom: '', type: 'Kombi', area: '' });
  const [plate, setPlate] = useState('');
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const valid = modes.length > 0 && (!addsCar || (lic.every(Boolean) && vehicleValid(veh) && plate.trim().length >= 4));
  const save = async () => {
    const r = await run(() => patch<{ recheck: boolean; pausedListings?: number; user: Me }>('/driver/modes', { modes, ...(addsCar ? { ...vehicleBody(veh, 'onboarding'), vehiclePlate: plate, licensePhotoIds: lic.map(x => x!.id) } : {}) }));
    if (!r) return;
    const paused = r.pausedListings ? ' Dein Festpreis-Angebot ist pausiert, bis du es angepasst hast.' : '';
    showToast(r.recheck ? { title: 'Gespeichert', text: 'Wir prüfen Führerschein und Fahrzeug – meist in 1–2 Werktagen.' + paused } : { title: 'Transportarten gespeichert', text: paused.trim() || undefined });
    router.back();
  };
  return (
    <Screen header={<HeaderSub title="Transportarten" />} footer={<><ErrorText>{error}</ErrorText><Button label="Speichern" loading={busy} disabled={!valid} onPress={save} /></>}>
      <T size={16}>Wähle alles, womit du liefern willst. Benachrichtigt wirst du nur, wenn ein Auftrag dazu passt.</T>
      <ModePicker value={modes} onChange={setModes} />
      {addsCar && <>
        <T w="bold" size={18} color={C.navy}>Führerschein</T>
        <View style={{ flexDirection: 'row', gap: 12 }}>{['Vorderseite', 'Rückseite'].map((l, i) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={`Führerschein ${l} fotografieren`} onPress={async () => { const up = await run(() => pickAndUpload('camera', false, false, true)); if (up) setLic(x => x.map((y, k) => k === i ? up : y)); }}
          style={{ flex: 1, minHeight: 150, borderWidth: 1, borderColor: C.line, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
          {lic[i] ? <><Image source={{ uri: lic[i]!.local }} style={{ width: '100%', height: 90, borderRadius: 10 }} /><View style={{ position: 'absolute', top: 8, right: 8 }}><IconFill name="ok" size={24} color={C.green} /></View></> : <><Icon name="camera" size={34} color={C.blue} /><T w="semibold" color={C.navy}>Foto aufnehmen</T></>}<T w="medium">{l}</T></Pressable>)}</View>
        <T w="bold" size={18} color={C.navy}>Fahrzeug</T>
        <VehiclePicker value={veh} onChange={setVeh} />
        <Field icon="id" label="Kennzeichen" value={plate} onChangeText={setPlate} autoCapitalize="none" placeholder="Wie im Fahrzeugschein" />
        <Info>Für das Auto prüfen wir Führerschein und Fahrzeug. Währenddessen kannst du nicht online gehen.</Info>
      </>}
    </Screen>
  );
}
