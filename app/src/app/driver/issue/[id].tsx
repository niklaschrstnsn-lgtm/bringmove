/* Fahrer: Abholung bzw. Übergabe nicht möglich – Grund, Beschreibung, optional Foto. Der Kunde wird sofort informiert. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Icon, Info, Loading, Radio, Screen, T, Photo, PhotoBusy } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder, pickAndUpload, useUpload } from '@/lib/hooks';
import { post } from '@/lib/api';

const REASONS: Record<'pickup' | 'delivery', [string, string][]> = {
  pickup: [['seller_absent', 'Verkäufer nicht angetroffen'], ['not_fitting', 'Passt nicht ins Fahrzeug'], ['damaged', 'Gegenstand beschädigt oder anders als beschrieben'], ['wrong_address', 'Adresse nicht auffindbar'], ['other', 'Anderer Grund']],
  delivery: [['customer_absent', 'Kunde nicht angetroffen'], ['wrong_address', 'Adresse nicht auffindbar'], ['damaged', 'Problem mit dem Gegenstand'], ['other', 'Anderer Grund']],
};

export default function IssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy, error } = useAction();
  const { upload, uploading } = useUpload();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ id: string; local: string } | null>(null);
  if (!q.data) return <Screen header={<HeaderSub title="Problem melden" />}><Loading /></Screen>;
  const o = q.data;
  const stage: 'pickup' | 'delivery' = ['confirmed', 'at_pickup'].includes(o.status) ? 'pickup' : 'delivery';
  const ok = !!reason && (reason !== 'other' || note.trim().length >= 5);
  const submit = async () => {
    const r = await run(() => post(`/orders/${id}/issue`, { reason, note: note.trim() || undefined, photoIds: photo ? [photo.id] : [] }),
      { title: 'Problem gemeldet', text: 'Der Kunde ist informiert. Der Support meldet sich bei dir.' });
    if (r) router.replace('/driver/ride');
  };
  return (
    <Screen header={<HeaderSub title={stage === 'pickup' ? 'Abholung nicht möglich' : 'Übergabe nicht möglich'} />} footer={<Button label="Problem melden" kind="danger" why={!reason ? 'Wähle zuerst einen Grund.' : 'Beschreib das Problem kurz.'} disabled={!ok} loading={busy} onPress={submit} />}>
      <T size={16}>{stage === 'pickup' ? 'Was ist passiert? Der Kunde kann dann einen neuen Termin wählen oder kostenlos stornieren.' : 'Was ist passiert? Der Kunde vereinbart einen neuen Liefertermin. Bewahre den Gegenstand bis dahin sicher auf.'}</T>
      <View style={{ gap: 8 }}>{REASONS[stage].map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}</View>
      <Field icon="doc" label={reason === 'other' ? 'Beschreibung (Pflicht)' : 'Beschreibung (optional)'} value={note} onChangeText={setNote} multiline placeholder="z. B. 15 Minuten gewartet, zweimal geklingelt" />
      <Pressable accessibilityRole="button" accessibilityLabel="Foto als Nachweis aufnehmen" disabled={uploading()} onPress={() => upload('photo', async picked => { const up = await run(() => pickAndUpload('camera', false, false, false, picked)); if (up) setPhoto(up); })}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: photo ? C.green : C.line, borderRadius: 16, padding: 12 }}>
        {uploading() ? <PhotoBusy small style={{ width: 56, height: 56, borderRadius: 16 }} /> : photo ? <Photo source={{ uri: photo.local }} style={{ width: 56, height: 56, borderRadius: 16 }} /> : <Icon name="camera" size={28} color={C.blue} />}
        <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>{uploading() ? 'Foto lädt …' : photo ? 'Foto hinzugefügt' : 'Foto als Nachweis (empfohlen)'}</T><T size={13} color={C.muted}>z. B. geschlossenes Tor oder leerer Abholplatz – keine Personen, Namen oder Klingelschilder</T></View>
      </Pressable>
      <ErrorText>{error}</ErrorText>
      <Info>Über eine Anfahrtspauschale entscheidet der Support anhand deiner Meldung.</Info>
    </Screen>
  );
}
