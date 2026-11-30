import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Button, Field, HeaderSub, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { C } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { ApiError } from '@/lib/api';
import { publishDraft, type Req } from '@/lib/draft';

export function Logo() {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 18 }}>
    <Svg width={64} height={44} viewBox="0 0 64 44"><Path d="M2 14h14M6 21h10M2 28h14" stroke={C.blue} strokeWidth={4} strokeLinecap="round" /><Path d="M40 2 60 12v20L40 42 20 32V12z" fill={C.blue} /><Path d="M20 12l20 10 20-10M40 22v20" stroke="#fff" strokeWidth={2.5} fill="none" /><Path d="M30 7l20 10" stroke="#8FB0FF" strokeWidth={3} /></Svg>
    <T w="extrabold" size={32} color={C.navy} style={{ letterSpacing: -0.6, lineHeight: 38 }}>BringMove</T></View>;
}

export default function Login() {
  const { role = 'customer', publish } = useLocalSearchParams<{ role?: string; publish?: string }>();
  const { login, draft, saveDraft, showToast } = useSession();
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true); setErr(null);
    try {
      const me = await login(email.trim(), pw);
      if (me.role === 'driver') { router.replace('/driver'); showToast({ title: `Willkommen zurück, ${me.firstName}!` }); return; }
      if (publish && draft) {
        if (me.registration.done < 3) { router.replace('/customer/verify'); return; }
        await publishDraft(draft as Req); await saveDraft(null); await refreshAll();
        showToast({ title: 'Anfrage veröffentlicht', text: 'Fahrer in deiner Nähe werden informiert.' });
      } else showToast({ title: `Willkommen zurück, ${me.firstName}!` });
      router.replace('/customer');
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung fehlgeschlagen.'); } finally { setBusy(false); }
  }
  return (
    <Screen header={<HeaderSub title="Anmelden" />}>
      <Logo />
      <T center>{role === 'driver' ? 'Melde dich im Fahrerbereich an.' : 'Melde dich an, um Transporte anzufragen.'}</T>
      <Field icon="mail" label="E-Mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Field icon="lock" label="Passwort" value={pw} onChangeText={setPw} secure autoCapitalize="none" />
      <ErrorText>{err}</ErrorText>
      <Button label="Anmelden" onPress={submit} loading={busy} disabled={!email || !pw} />
      <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role, publish: publish ?? '' } })} />
    </Screen>
  );
}
