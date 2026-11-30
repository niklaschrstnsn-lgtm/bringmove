import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, HeaderSub, LinkBtn, Screen, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { del, patch, post } from '@/lib/api';
import { DISTRICTS } from '@/lib/format';
export default function AddressEdit() {
  const { id } = useLocalSearchParams<{ id: string }>(); const me = useMe(); const a = me.addresses.find(x => x.id === id);
  const [label, setLabel] = useState(a?.label ?? (me.addresses.some(x => x.label === 'Lieferadresse') ? 'Weitere Adresse' : 'Lieferadresse'));
  const [street, setStreet] = useState(a?.street ?? ''), [zip, setZip] = useState(a?.zip ?? '');
  const { run, busy, error } = useAction();
  const save = async () => { if (await run(() => a ? patch(`/me/addresses/${a.id}`, { label, street, zip }) : post('/me/addresses', { label, street, zip }), { title: 'Adresse gespeichert' })) router.back(); };
  return <Screen header={<HeaderSub title={a ? 'Adresse ändern' : 'Adresse hinzufügen'} />}>
    <Field label="Bezeichnung" value={label} onChangeText={setLabel} />
    <Field icon="pin" label="Straße und Hausnummer" value={street} onChangeText={setStreet} />
    <Field label="PLZ" value={zip} onChangeText={setZip} keyboardType="number-pad" error={zip.length === 5 && !DISTRICTS[zip] ? 'Diese PLZ liegt außerhalb des Servicegebiets.' : null} />
    <ErrorText>{error}</ErrorText>
    <Button label="Speichern" loading={busy} onPress={save} />
    {a && <LinkBtn label="Adresse löschen" color={C.red} onPress={async () => { if (await run(() => del(`/me/addresses/${a.id}`), { title: 'Adresse gelöscht' })) router.back(); }} />}
  </Screen>;
}
