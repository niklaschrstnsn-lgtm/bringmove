/* „BringMove-Assistent“ (Ansicht „Einfach & groß“): schreiben, was man braucht; feste Regeln zeigen den passenden Weg (lib/wegweiser.ts). Sprechen: customer/sprechen.tsx */
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Field, Screen, T } from '@/components/ui';
import { EasyHead, Robot } from '@/components/Easy';
import { C, R, easy } from '@/lib/theme';
import { wayFor, type Way } from '@/lib/wegweiser';
import { useSession } from '@/lib/session';

export default function Assistant() {
  const { token } = useSession(), voice = useLocalSearchParams<{ weg?: string }>().weg === 'sprache', [text, setText] = useState(''), [way, setWay] = useState<Way | null>(null);
  if (!token) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/customer" />;
  if (voice) return <Redirect href={'/customer/sprechen' as any} />; // früherer Weg
  const answer = (t: string) => setWay(wayFor(t));
  return <Screen gap={18} header={<EasyHead title="BringMove-Assistent" />}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: R.card, backgroundColor: C.soft }}><Robot size={66} /><T w="bold" size={19} color={C.navy} style={{ flex: 1 }}>Wie kann ich Ihnen helfen?</T></View>
    <Field label="Ihr Wunsch" value={text} onChangeText={v => { setText(v); setWay(null); }} multiline placeholder="Zum Beispiel: Bitte einen Sessel bei meiner Schwester abholen" />
    {!way && <Button label="Weiter" arrow onPress={() => answer(text)} />}
    {way && <View accessibilityLiveRegion="polite" accessibilityRole={way.alarm ? 'alert' : undefined} style={{ gap: 14, padding: 16, borderRadius: R.card, borderWidth: way.alarm ? 2 : 1, borderColor: way.alarm ? C.red : C.stepLine, backgroundColor: '#fff' }}><T w={way.alarm ? 'bold' : 'regular'} size={17} color={C.navy}>{way.say}</T>
      {way.buttons.map((b, i) => <Button key={b.to} icon={b.to.startsWith('tel:') ? 'phone' : undefined} kind={way.alarm && !i ? 'danger' : i ? 'outline' : 'primary'} label={b.label} onPress={() => { if (b.to.startsWith('tel:')) void Linking.openURL(b.to); else router.push(b.to as any); }} />)}</View>}
  </Screen>;
}
