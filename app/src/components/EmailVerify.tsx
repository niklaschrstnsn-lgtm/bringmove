/* Hinweis, solange die E-Mail-Adresse nicht bestätigt ist – mit „erneut senden“ */
import { useState } from 'react';
import { View } from 'react-native';
import { LinkBtn, Icon, Soft, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';

export function EmailVerifyHint({ me }: { me: Me }) {
  const { run, busy, error } = useAction();
  const [sent, setSent] = useState(false);
  if (me.emailVerified) return null;
  return (
    <Soft style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="mail" size={20} color={C.blue} /><T w="bold" color={C.navy}>E-Mail noch nicht bestätigt</T></View>
      <T size={14}>{sent ? `Wir haben dir einen neuen Link an ${me.email} geschickt. Er ist 48 Stunden gültig.` : `Bitte klicke auf den Link, den wir an ${me.email} geschickt haben.`}</T>
      {error ? <T size={13.5} color={C.red}>{error}</T> : null}
      {!sent && <LinkBtn label={busy ? 'Wird gesendet …' : 'Erneut senden'} size={14} onPress={async () => { if (busy) return; const r = await run(() => post('/me/email/send-verification')); if (r) setSent(true); }} />}
    </Soft>
  );
}
