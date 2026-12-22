/* E-Mail und Handynummer müssen bestätigt sein, bevor gebucht, angeboten oder ausgezahlt wird (backend/src/terms.ts requireVerifiedContact) */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Soft, T } from './ui';
import { C } from '@/lib/theme';
import type { Me } from '@/lib/api';

/** registration vom Server, weil einzelne Konten keine Handynummer brauchen (PHONE_EXEMPT_EMAILS) */
export const phoneOpen = (me: Me) => me.registration.done < me.registration.steps;
export const contactOpen = (me: Me) => me.contactCheck !== false && (!me.emailVerified || phoneOpen(me));
export function ContactCheck({ me, what, onOpen }: { me: Me; what: string; onOpen?: () => void }) {
  if (!contactOpen(me)) return null;
  const open = [!me.emailVerified && 'E-Mail-Adresse', phoneOpen(me) && 'Handynummer'].filter(Boolean).join(' und ');
  return (
    <Soft style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="shield" size={20} color={C.blue} /><T w="bold" color={C.navy} style={{ flex: 1 }}>{`${open} bestätigen`}</T></View>
      <T size={14}>{`Beides brauchst du, um ${what}.`}</T>
      <Button label="Jetzt bestätigen" kind="outline" onPress={() => { onOpen?.(); router.push('/customer/verify'); }} />
    </Soft>
  );
}
