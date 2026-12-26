import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, HeaderSub, Icon, IconFill, Info, Radio, Screen, Sheet, T, ErrorText, Photo, PhotoBusy } from '@/components/ui';
import { C, line } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction, pickAndUpload, useUpload } from '@/lib/hooks';
import { get, post, type Case, type Order } from '@/lib/api';
import { dmy } from '@/lib/format';

export default function Problem() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const { me, token } = useSession();
  const isDriver = me?.role === 'driver';
  const orders = useQuery({ queryKey: ['problemOrders', me?.role], queryFn: () => get<Order[]>(isDriver ? '/driver/rides' : '/orders'), enabled: !!token });
  const ride = useQuery({ queryKey: ['ride'], queryFn: () => get<{ ride: Order | null }>('/driver/ride'), enabled: isDriver });
  const list = [...(ride.data?.ride ? [ride.data.ride] : []), ...(orders.data ?? [])].filter(o => o.status !== 'expired');
  const types = isDriver ? ['Verkäufer nicht erreichbar', 'Gegenstand passt nicht ins Fahrzeug', 'Abweichung von der Beschreibung', 'Sonstiges'] : ['Gegenstand beschädigt', 'Abweichung von der Beschreibung', 'Kurier nicht erschienen / zu spät', 'Sonstiges'];
  const [orderId, setOrderId] = useState<string | null>(order ?? null);
  const [type, setType] = useState(''); const [desc, setDesc] = useState(''); const [photos, setPhotos] = useState<{ id: string; local: string }[]>([]);
  const [pick, setPick] = useState(false);
  const { run, busy, error, setError } = useAction();
  const { upload, uploading } = useUpload();
  const sel = list.find(o => o.id === orderId);
  const needPhoto = /beschädigt|Abweichung/.test(type);
  if (!token) return <Screen header={<HeaderSub title="Problem melden" />}><Info>Bitte melde dich an, um ein Problem zu melden. Bei Gefahr sofort 110 wählen.</Info><Button label="Anmelden" onPress={() => router.push('/login')} /></Screen>;
  const send = async () => {
    if (!type) return setError('Bitte wähle die Art des Problems.');
    if (desc.trim().length < 10) return setError('Bitte beschreibe das Problem kurz (mind. 10 Zeichen).');
    if (needPhoto && !photos.length) return setError('Bitte füge mindestens ein Foto hinzu.');
    const c = await run(() => post<Case>('/cases', { orderId, type, description: desc, photoIds: photos.map(p => p.id) }));
    if (c) { router.replace(`/case/${c.id}`); }
  };
  return (
    <Screen header={<HeaderSub title="Problem melden" />} footer={<Button label="Meldung senden" loading={busy} onPress={send} />}>
      <T w="bold" size={16} color={C.navy}>Auftrag</T>
      <Pressable accessibilityRole="button" onPress={() => setPick(true)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1.5, borderColor: C.field, borderRadius: 16, padding: 14 }}><T w="medium" size={16}>{sel ? `${sel.title} · ${dmy(sel.times.delivered ?? sel.createdAt)}` : 'Allgemeines Anliegen'}</T><Icon name="right" size={20} /></Pressable>
      <T w="bold" size={16} color={C.navy}>Art des Problems</T>
      <View>{types.map(t => <Radio key={t} label={t} on={type === t} onPress={() => setType(t)} />)}</View>
      <T w="bold" size={16} color={C.navy}>Beschreibung</T>
      <Field value={desc} onChangeText={setDesc} multiline placeholder="Was ist passiert?" />
      <T w="bold" size={16} color={C.navy}>Fotos <T color={C.muted}>{needPhoto ? '(Pflicht bei Beschädigung)' : '(optional)'}</T></T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {photos.map((p, i) => <View key={p.id} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13, overflow: 'hidden' }}><Photo source={{ uri: p.local }} style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', top: 6, right: 6 }}><IconFill name="ok" size={22} color={C.green} /></View></View>)}
        {uploading() ? <PhotoBusy style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13 }} /> : photos.length < 3 && <Pressable accessibilityRole="button" onPress={() => upload('photo', async picked => { const up = await run(() => pickAndUpload('camera', false, false, false, picked)); if (up) setPhotos(x => [...x, up]); })} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#B8C3DC'), alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="camera" size={28} color={C.blue} /><T size={14} center>+ Foto{'\n'}hinzufügen</T></Pressable>}
        {photos.length < 1 && <View style={{ flex: 1 }} />}
      </View>
      <Info>Bitte nur den Gegenstand fotografieren – keine Personen, Hausnummern oder Kennzeichen.</Info>
      <ErrorText>{error}</ErrorText>
      <Sheet visible={pick} onClose={() => setPick(false)} title="Auftrag wählen">
        {list.map(o => <Pressable accessibilityRole="button" key={o.id} onPress={() => { setOrderId(o.id); setPick(false); }} style={{ paddingVertical: 12 }}><T w={o.id === orderId ? 'semibold' : 'regular'} color={o.id === orderId ? C.blue : C.ink}>{o.title} · {dmy(o.times.delivered ?? o.createdAt)}</T></Pressable>)}
        <Pressable accessibilityRole="button" onPress={() => { setOrderId(null); setPick(false); }} style={{ paddingVertical: 12 }}><T>Allgemeines Anliegen</T></Pressable>
      </Sheet>
    </Screen>
  );
}
