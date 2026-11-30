import { useState } from 'react';
import { router } from 'expo-router';
import { Button, HeaderSub, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { post } from '@/lib/api';
import { SelfieFrame } from './onboarding';

export default function Selfie() {
  const { run, busy } = useAction(); const [local, setLocal] = useState<string>();
  return (
    <Screen header={<HeaderSub title="Live-Selfie" />}>
      <T w="extrabold" size={30} color={C.navy}>Live-Selfie</T><T size={17}>Halte dein Gesicht in den Rahmen und schau in die Kamera.</T>
      <SelfieFrame local={local} />
      <Button label="Selfie aufnehmen" loading={busy} onPress={async () => {
        const up = await run(() => pickAndUpload('camera', true)); if (!up) return; setLocal(up.local);
        if (await run(() => post('/driver/selfie', { photoId: up.id }), { title: 'Live-Selfie bestätigt', text: 'Du kannst wieder online gehen.' })) router.replace('/driver');
      }} />
      <Info tone="grey">Das Selfie wird nur zur Prüfung deiner Identität verwendet.</Info>
    </Screen>
  );
}
