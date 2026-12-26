/* Ausweis bestätigen – nur, wenn das Team ihn wegen einer Auffälligkeit angefordert hat (backend/src/watch.ts) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ErrorText, HeaderSub, Icon, IconFill, Info, Loading, Screen, T, Photo, PhotoBusy } from '@/components/ui';
import { DocNotice } from '@/components/DocNotice';
import { C } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { pickAndUpload, useUpload, useAction } from '@/lib/hooks';
import { post } from '@/lib/api';

type Pic = { id: string; local: string } | null;
export default function Identity() {
  const { me, showToast } = useSession();
  const [pics, setPics] = useState<Pic[]>([null, null]);
  const { run, busy, error } = useAction();
  const { upload, uploading } = useUpload();
  const header = <HeaderSub title="Identität bestätigen" />;
  if (!me) return <Screen header={header}><Loading /></Screen>;
  if (!me.identityRequest) return <Screen header={header}><Info>Du musst gerade nichts bestätigen.</Info></Screen>;
  if (me.identityStatus === 'pending') return <Screen header={header}><Info>Dein Ausweis wird geprüft. Du bekommst eine Benachrichtigung, sobald wir fertig sind.</Info></Screen>;
  const send = async () => {
    if (!await run(() => post('/me/identity', { photoIds: pics.map(p => p!.id) }))) return;
    setPics([null, null]); await refreshAll(); showToast({ title: 'Ausweis eingereicht', text: 'Wir prüfen ihn und melden uns bei dir.' }); router.back();
  };
  return (
    <Screen header={header} footer={<><ErrorText>{error}</ErrorText><Button label="Einreichen" why="Es fehlen noch Fotos." disabled={!pics.every(Boolean)} loading={busy} onPress={send} /></>}>
      <T size={16}>Bitte fotografiere deinen Ausweis von beiden Seiten. Neue Buchungen gehen danach weiter, laufende Aufträge sind nicht betroffen.</T>
      <T><T w="semibold" color={C.navy}>Grund: </T>{me.identityRequest.reason}</T>
      {me.identityStatus === 'rejected' && <Info icon="alert">Der Ausweis konnte nicht bestätigt werden. Bitte fotografiere ihn noch einmal, gut lesbar und ohne Spiegelung.</Info>}
      <View style={{ flexDirection: 'row', gap: 12 }}>{['Vorderseite', 'Rückseite'].map((l, i) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={`Ausweis ${l} fotografieren`} disabled={uploading(l)} onPress={() => upload(l, async picked => { const up = await run(() => pickAndUpload('camera', false, false, true, picked)); if (up) setPics(x => x.map((y, k) => k === i ? up : y)); })}
        style={{ flex: 1, minHeight: 160, borderWidth: 1, borderColor: C.line, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
        {uploading(l) ? <PhotoBusy style={{ width: '100%', height: 100, borderRadius: 13 }} /> : pics[i] ? <><Photo source={{ uri: pics[i]!.local }} style={{ width: '100%', height: 100, borderRadius: 13 }} /><View style={{ position: 'absolute', top: 8, right: 8 }}><IconFill name="ok" size={24} color={C.green} /></View></> : <Icon name="camera" size={34} color={C.blue} />}<T w="medium">{l}</T></Pressable>)}</View>
      <DocNotice doc="id" />
    </Screen>
  );
}
