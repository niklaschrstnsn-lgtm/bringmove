/* Passwort vergessen: Link per E-Mail anfordern (Endpunkt antwortet immer gleich, ob es das Konto gibt oder nicht) */
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, HeaderSub, Icon, Info, Screen, Soft, T, ErrorText } from '@/components/ui';
import { CLASSIC as C } from '@/lib/theme';
import { Classic } from '@/lib/look';
import { ApiError, post } from '@/lib/api';

function ForgotPage() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  async function submit() {
    setBusy(true); setErr(null);
    try { await post('/auth/password/forgot', { email: email.trim() }); setSent(true); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Das hat nicht geklappt. Bitte versuche es erneut.'); }
    finally { setBusy(false); }
  }
  return (
    <Screen header={<HeaderSub title="Passwort vergessen" />}
      footer={sent ? <Button label="Zurück zur Anmeldung" onPress={() => router.back()} /> : <Button label="Link senden" onPress={submit} loading={busy} disabled={!email.includes('@')} />}>
      <T w="bold" size={22} color={C.navy}>Passwort zurücksetzen</T>
      {!sent ? <>
        <T size={16}>Gib die E-Mail-Adresse deines Kontos ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.</T>
        <Field icon="mail" label="E-Mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <ErrorText>{err}</ErrorText>
      </> : <Soft style={{ alignItems: 'center', gap: 10 }}>
        <Icon name="mail" size={44} color={C.blue} />
        <T w="bold" size={18} color={C.navy} center>Schau in dein Postfach</T>
        <T center>Falls ein Konto existiert, haben wir dir eine E-Mail mit einem Link geschickt. Er ist 60 Minuten gültig.</T>
      </Soft>}
      <Info tone="grey">Nach dem Zurücksetzen wirst du auf allen Geräten abgemeldet.</Info>
    </Screen>
  );
}

/** Behält die bisherige Gestaltung (lib/look.ts) */
export default function Forgot() { return <Classic><ForgotPage /></Classic>; }
