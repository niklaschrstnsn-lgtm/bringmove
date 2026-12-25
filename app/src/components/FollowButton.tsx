/* „Folgen“ direkt am Geschäft (Wunsch Eigentümer 24.12.2026): kleiner Knopf in Listen und auf der Seite eines Geschäfts, für Läden (/shops) und Webseiten (/local/sites) gleich.
 * Der Knopf wechselt sofort und springt zurück, wenn der Server ablehnt. Geschäftskonten folgen nicht, dafür ist das private Konto da. */
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

/** Platz rechts neben dem Namen, wenn der Knopf oben rechts in einer Listenzeile sitzt (corner) */
export const FOLLOW_SPACE = 122;
export const useCanFollow = () => !useSession().me?.shopAccount;

export function FollowButton({ corner, ...p }: Props & { corner?: boolean }) {
  return corner ? <View style={{ position: 'absolute', right: 0, top: 12 }}><Follow {...p} /></View> : <Follow {...p} />;
}
type Props = { path: string; name: string; following: boolean; mine?: boolean };
function Follow({ path, name, following, mine }: Props) {
  const { token, me } = useSession(), { run, busy } = useAction(), [want, setWant] = useState<boolean | null>(null);
  if (mine || me?.shopAccount) return null;
  const on = want ?? following;
  const press = async () => {
    if (!token) return router.push('/login');
    setWant(!on);
    await run(() => post(path, { follow: !on }), on ? undefined : { title: `Du folgst ${name}`, text: 'Bei Neuigkeiten bekommst du eine Mitteilung.' });
    setWant(null); // ab hier zählt wieder der Stand vom Server
  };
  return (
    <Pressable onPress={() => void press()} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `${name} nicht mehr folgen` : `${name} folgen`} hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 40, paddingHorizontal: 15, borderRadius: 20, borderWidth: 1, borderColor: on ? C.lineStrong : C.blue, backgroundColor: on ? '#fff' : C.blue, opacity: pressed ? 0.8 : 1 })}>
      {busy && want === null ? <ActivityIndicator size="small" color={on ? C.navy : '#fff'} /> : <Icon name={on ? 'check' : 'plus'} size={17} color={on ? C.navy : '#fff'} strokeWidth={2.4} />}
      <T w="semibold" size={14.5} color={on ? C.navy : '#fff'}>{on ? 'Du folgst' : 'Folgen'}</T>
    </Pressable>
  );
}
