import { useState } from 'react';
import { router } from 'expo-router';
import { Button, HeaderSub, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, pickAndUpload, useUpload } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';
import { useSession } from '@/lib/session';
import { SelfieFrame } from './onboarding';
import { DocNotice } from '@/components/DocNotice';

export default function Selfie() {
  const { run, busy } = useAction();
  const { upload, uploading } = useUpload(); const { showToast } = useSession(); const [local, setLocal] = useState<string>();
  return (
    <Screen header={<HeaderSub title="Live-Selfie" />}>
      <T w="bold" size={22} color={C.navy}>Live-Selfie</T><T size={17}>Halte dein Gesicht in den Rahmen und schau in die Kamera.</T>
      <SelfieFrame local={local} busy={uploading()} />
      <Button label="Selfie aufnehmen" loading={busy} onPress={() => upload('selfie', async picked => {
        const up = await run(() => pickAndUpload('camera', true, false, true, picked)); if (!up) return; setLocal(up.local);
        const me = await run(() => post<Me>('/driver/selfie', { photoId: up.id }));
        if (!me) return;
        showToast(me.driver?.checks.selfie === 'ok' ? { title: 'Live-Selfie bestätigt', text: 'Du kannst wieder online gehen.' } : { title: 'Selfie eingereicht', text: 'Wir gleichen es mit deinem Ausweis ab und benachrichtigen dich.' });
        setLocal(undefined); // Vorschau nicht länger halten
        router.replace('/driver');
      })} />
      <DocNotice doc="selfie" />
    </Screen>
  );
}
