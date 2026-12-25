import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, HeaderSub, Info, Screen, ErrorText } from '@/components/ui';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch } from '@/lib/api';
const L: Record<string, string> = { middleName: 'Zweiter Vorname', email: 'E-Mail-Adresse', phone: 'Handynummer' };
const H: Record<string, string> = { middleName: 'Optional. Erscheint nicht für Kuriere.', email: 'Du meldest dich danach mit der neuen Adresse an.', phone: 'Danach bestätigst du die neue Nummer per SMS-Code.' };
export default function Edit() {
  const { field } = useLocalSearchParams<{ field: string }>(); const me = useMe();
  const [v, setV] = useState(field === 'phone' ? '' : (me as any)[field] ?? ''); const { run, done, busy, error } = useAction();
  return <Screen header={<HeaderSub title={L[field]} />}>
    <Field label={L[field]} value={v} onChangeText={setV} keyboardType={field === 'phone' ? 'phone-pad' : field === 'email' ? 'email-address' : 'default'} autoCapitalize={field === 'middleName' ? 'words' : 'none'} placeholder={field === 'phone' ? '+49 151 12345678' : undefined} />
    <ErrorText>{error}</ErrorText><Info tone="grey">{H[field]}</Info>
    <Button label="Speichern" loading={busy} done={done} onPress={async () => { if (await run(() => patch('/me', { [field]: v }), { title: 'Gespeichert', tick: true })) { if (field === 'phone') router.replace('/customer/verify'); else router.back(); } }} />
  </Screen>;
}
