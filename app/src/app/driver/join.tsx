/* Einladungscode eines Transportunternehmens einlösen: danach fährt der Fahrer für das Unternehmen */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, ErrorText, Field, HeaderSub, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { post } from '@/lib/api';

export default function JoinCompany() {
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const [code, setCode] = useState('');
  const join = async () => {
    const r = await run(() => post<{ company: string }>('/company/join', { code: code.trim() }));
    if (r) { showToast({ title: `Willkommen bei ${r.company}`, text: 'Dein Unternehmen teilt dir jetzt Lieferfahrten zu.' }); router.back(); }
  };
  return (
    <Screen header={<HeaderSub title="Einladungscode" />} footer={<Button label="Team beitreten" loading={busy} why="Gib den ganzen Einladungscode ein." disabled={code.trim().length < 6} onPress={join} />}>
      <View style={{ gap: 4 }}>
        <T w="bold" size={22} color={C.navy}>Für ein Unternehmen fahren</T>
        <T size={16}>Hat dir ein Transportunternehmen einen Code geschickt? Gib ihn hier ein.</T>
      </View>
      <Field icon="users" label="Einladungscode" value={code} onChangeText={v => setCode(v.toUpperCase())} autoCapitalize="none" placeholder="8 Zeichen" />
      <ErrorText>{error}</ErrorText>
      <Info tone="grey">Danach teilt dir das Unternehmen Lieferfahrten zu. Angebote und Auszahlungen laufen dann über das Unternehmen; offene Angebote von dir werden zurückgezogen.</Info>
    </Screen>
  );
}
