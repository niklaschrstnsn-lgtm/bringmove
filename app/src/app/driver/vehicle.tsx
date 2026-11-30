import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Field, HeaderSub, Info, Screen, Select } from '@/components/ui';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch } from '@/lib/api';

export default function Vehicle() {
  const me = useMe(); const v = me.driver!.vehicle;
  const [type, setType] = useState(v.type ?? 'Kombi'), [plate, setPlate] = useState(v.plate ?? ''), [area, setArea] = useState(v.area ?? '');
  const { run, busy } = useAction();
  return (
    <Screen header={<HeaderSub title="Fahrzeug bearbeiten" />}>
      <Select icon="car" label="Fahrzeugtyp" value={type} onChange={setType} options={['Kleinwagen', 'Kombi', 'Van', 'Transporter'].map(x => ({ value: x, label: x }))} />
      <Field icon="expand" label="Ladefläche" value={area} onChangeText={setArea} />
      <Field icon="id" label="Kennzeichen" value={plate} onChangeText={setPlate} autoCapitalize="none" />
      <Info>Änderungen an Fahrzeugtyp oder Kennzeichen lösen eine kurze Neuprüfung aus. Währenddessen kannst du nicht online gehen.</Info>
      <Button label="Speichern" loading={busy} onPress={async () => { const r = await run(() => patch('/driver/vehicle', { type, plate, area })); if (r) router.back(); }} />
    </Screen>
  );
}
