/* Profil → „Über mich“: kurzer Text, den andere sehen (Kunden bei Fahrer-Angeboten, Käufer im Verkäuferprofil) */
import { useState } from 'react';
import { router } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Info, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { put } from '@/lib/api';
import { C } from '@/lib/theme';

const MAX = 400;

export default function Bio() {
  const me = useMe();
  const [v, setV] = useState(me?.bio ?? '');
  const { run, done, busy, error } = useAction();
  const driver = me?.role === 'driver';
  const save = async () => { if (await run(() => put('/me/bio', { bio: v }), { title: v.trim() ? 'Gespeichert' : 'Text entfernt', tick: true })) router.back(); };
  return (
    <Screen header={<HeaderSub title="Über mich" />}>
      <T color={C.muted}>{driver
        ? 'Kunden sehen diesen Text bei deinen Angeboten und in deinem Profil. Erzähl kurz, wer du bist und wie du arbeitest.'
        : 'Andere Nutzer sehen diesen Text in deinem Profil.'}</T>
      <Field label="Über mich" value={v} onChangeText={t => setV(t.slice(0, MAX))} multiline
        placeholder={driver ? 'z. B. Ich fahre seit Jahren Transporter, packe gern mit an und behandle Möbel wie meine eigenen.' : 'z. B. Ich verkaufe gut erhaltene Sachen aus unserem Haushalt – nichtrauchend, schnelle Antwort.'} />
      <T size={13} color={v.length >= MAX ? C.red : C.muted} style={{ textAlign: 'right' }}>{v.length} / {MAX}</T>
      <ErrorText>{error}</ErrorText>
      <Info tone="grey">Bitte keine Telefonnummern, E-Mail-Adressen oder Links – ihr schreibt euch in der App. Das schützt vor Betrug.</Info>
      <Button label="Speichern" loading={busy} done={done} onPress={save} />
    </Screen>
  );
}
