import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Field, HeaderSub, Info, Screen } from '@/components/ui';
import { VehiclePicker, vehicleBody, vehicleValid, type VehicleValue } from '@/components/VehiclePicker';
import { useMe, useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch } from '@/lib/api';

export default function Vehicle() {
  const me = useMe(); const v = me.driver!.vehicle;
  // Bisher ohne Katalogmodell gespeichert → als „Anderes Fahrzeug“ vorbelegen
  const [veh, setVeh] = useState<VehicleValue>(() => v.model && v.model !== 'other'
    ? { model: v.model, custom: '', type: v.type ?? 'Kombi', area: '' }
    : { model: v.model === 'other' || v.type ? 'other' : '', custom: v.custom ?? '', type: v.type ?? 'Kombi', area: v.area ?? '' });
  const [plate, setPlate] = useState(v.plate ?? '');
  const { run, busy } = useAction();
  const { showToast } = useSession();
  return (
    <Screen header={<HeaderSub title="Fahrzeug bearbeiten" />}
      footer={<Button label="Speichern" loading={busy} disabled={!vehicleValid(veh) || plate.trim().length < 4} onPress={async () => { const r = await run(() => patch<{ pausedListings?: number }>('/driver/vehicle', { ...vehicleBody(veh, 'patch'), plate })); if (r?.pausedListings) showToast({ title: 'Festpreis-Angebot pausiert', text: 'Nimm ein Foto vom neuen Fahrzeug auf, dann kannst du es wieder aktivieren.' }); if (r) router.back(); }} />}>
      <VehiclePicker value={veh} onChange={setVeh} />
      <Field icon="id" label="Kennzeichen" value={plate} onChangeText={setPlate} autoCapitalize="none" />
      <Info>Änderungen an Fahrzeug oder Kennzeichen lösen eine kurze Neuprüfung aus. Währenddessen kannst du nicht online gehen. Bei einem anderen Fahrzeug braucht dein Festpreis-Angebot ein neues Foto.</Info>
    </Screen>
  );
}
