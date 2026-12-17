import { useState } from 'react';
import { router } from 'expo-router';
import { Button, HeaderSub, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';
import { useSession } from '@/lib/session';
import { SelfieFrame } from './onboarding';

export default function Selfie() {
  const { run, busy } = useAction(); const { showToast } = useSession(); const [local, setLocal] = useState<string>();
  return (
    <Screen header={<HeaderSub title="Live-Selfie" />}>
      <T w="extrabold" size={30} color={C.navy}>Live-Selfie</T><T size={17}>Halte dein Gesicht in den Rahmen und schau in die Kamera.</T>
      <SelfieFrame local={local} />
      <Button label="Selfie aufnehmen" loading={busy} onPress={async () => {
        const up = await run(() => pickAndUpload('camera', true, false, true)); if (!up) return; setLocal(up.local);
        const me = await run(() => post<Me>('/driver/selfie', { photoId: up.id }));
        if (!me) return;
        showToast(me.driver?.selfieStatus === 'ok' ? { title: 'Live-Selfie bestätigt', text: 'Du kannst wieder online gehen.' } : { title: 'Selfie eingereicht', text: 'Wir gleichen es mit deinem Ausweis ab und benachrichtigen dich.' });
        router.replace('/driver');
      }} />
      <Info tone="grey">Das Selfie wird nur zur Prüfung deiner Identität verwendet.</Info>
    </Screen>
  );
}
