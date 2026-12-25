/* Transportarten ändern (Profil → Transportarten). Weglassen geht sofort; das Auto neu dazunehmen
 * braucht die Bestätigung zum Führerschein, Fahrzeug und Kennzeichen und löst eine kurze Neuprüfung aus (PATCH /api/driver/modes). */
import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Check, ErrorText, HeaderSub, Info, Screen, T } from '@/components/ui';
import { LICENSE_TEXT, ModePicker, type Mode } from '@/components/Modes';
import { VehiclePicker, PlateField, vehicleBody, vehicleValid, type VehicleValue } from '@/components/VehiclePicker';
import { C } from '@/lib/theme';
import { useMe, useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch, type Me } from '@/lib/api';
import { plateFormat } from '@/lib/regeln';

export default function Modes() {
  const me = useMe(); const before = (me.driver?.modes ?? ['car']) as Mode[];
  const [modes, setModes] = useState<Mode[]>(before);
  const addsCar = modes.includes('car') && !before.includes('car');
  const [license, setLicense] = useState(false);
  const [veh, setVeh] = useState<VehicleValue>({ model: '', custom: '', type: 'Kombi', area: '' });
  const [plate, setPlate] = useState('');
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const valid = modes.length > 0 && (!addsCar || (license && vehicleValid(veh) && !!plateFormat(plate)));
  const save = async () => {
    const r = await run(() => patch<{ recheck: boolean; pausedListings?: number; user: Me }>('/driver/modes', { modes, ...(addsCar ? { ...vehicleBody(veh, 'onboarding'), vehiclePlate: plate, licenseConfirmed: true } : {}) }));
    if (!r) return;
    const paused = r.pausedListings ? ' Dein Festpreis-Angebot ist pausiert, bis du es angepasst hast.' : '';
    showToast(r.recheck ? { title: 'Gespeichert', text: 'Wir prüfen dein Fahrzeug – meist in 1–2 Werktagen.' + paused } : { title: 'Transportarten gespeichert', text: paused.trim() || undefined });
    router.back();
  };
  return (
    <Screen header={<HeaderSub title="Transportarten" />} footer={<><ErrorText>{error}</ErrorText><Button label="Speichern" loading={busy} why={!modes.length ? 'Wähle mindestens eine Transportart.' : !license ? 'Bestätige zuerst deinen Führerschein.' : !vehicleValid(veh) ? 'Wähle zuerst dein Fahrzeug.' : 'Gib ein gültiges Kennzeichen ein.'} disabled={!valid} onPress={save} /></>}>
      <T size={16}>Wähle alles, womit du liefern willst. Benachrichtigt wirst du nur, wenn ein Auftrag dazu passt.</T>
      <ModePicker value={modes} onChange={setModes} />
      {addsCar && <>
        <T w="bold" size={18} color={C.navy}>Fahrzeug</T>
        <VehiclePicker value={veh} onChange={setVeh} />
        <PlateField value={plate} onChange={setPlate} />
        <Check on={license} onPress={() => setLicense(!license)} label={LICENSE_TEXT} />
        <Info>Für das Auto prüfen wir dein Fahrzeug. Währenddessen kannst du nicht online gehen.</Info>
      </>}
    </Screen>
  );
}
