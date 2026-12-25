/* Hinweis, solange die E-Mail-Adresse nicht bestätigt ist – mit „erneut senden“ */
import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { LinkBtn, Icon, Soft, T } from '@/components/ui';
import { useLook } from '@/lib/look';
import { useAction } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';

export function EmailVerifyHint({ me }: { me: Me }) {
  const { C } = useLook();
  const { run, busy, error } = useAction();
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  if (me.emailVerified) return null;
  return (
    <Soft style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="mail" size={20} color={C.blue} /><T w="bold" color={C.navy}>E-Mail noch nicht bestätigt</T></View>
      <T size={14}>{sent ? `Wir haben dir einen neuen Link an ${me.email} geschickt. Er ist 48 Stunden gültig.` : `Bitte klicke auf den Link, den wir an ${me.email} geschickt haben.`}</T>
      {error ? <T size={13.5} color={C.red}>{error}</T> : null}
      {!sent && <LinkBtn label={busy ? 'Wird gesendet …' : 'Erneut senden'} size={14} onPress={async () => { if (busy) return; const r = await run(() => post<{ devToken?: string }>('/me/email/send-verification')); if (r) { setSent(true); setDevToken(r.devToken ?? null); } }} />}
      {devToken && <>
        <T size={13} color={C.muted}>Entwicklungsmodus: Es ist noch kein Mailversand angebunden. Du kannst die Adresse hier direkt bestätigen.</T>
        <LinkBtn label="E-Mail jetzt bestätigen" size={14} onPress={() => router.push({ pathname: '/email-confirm', params: { token: devToken } })} />
      </>}
    </Soft>
  );
}
