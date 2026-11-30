import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Logo as BrandLogo } from '@/components/Start';
import { Button, Card, Field, HeaderSub, Icon, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { useSession, refreshAll } from '@/lib/session';
import { ApiError, demoApi, isDemo } from '@/lib/api';
import { C } from '@/lib/theme';
import { publishDraft, type Req } from '@/lib/draft';

export function Logo() {
  return <View style={{ alignItems: 'center', marginTop: 18 }}><BrandLogo height={52} /></View>;
}

/** Nur in der Browser-Demo: mit einem Tipp als Kunde oder Fahrer anmelden */
function DemoLogin({ onLogin }: { onLogin: (email: string) => void }) {
  const { showToast } = useSession();
  const row = (icon: 'user' | 'car', title: string, sub: string, email: string) => (
    <Button key={email} label={`${title} – ${sub}`} kind="outline" onPress={() => onLogin(email)} />
  );
  return (
    <Card padded style={{ gap: 10, backgroundColor: C.soft, borderColor: '#D6E2FB' }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="eye" size={20} color={C.blue} /><T w="bold" color={C.navy}>Demo – schnell anmelden</T></View>
      <T size={13.5} color={C.muted}>Alle Daten bleiben nur in diesem Browser. Passwort für alle Demo-Konten: BringMove!2026</T>
      {row('user', 'Als Kunde', 'Niklas', 'niklas.berger@mail.de')}
      {row('car', 'Als Fahrer', 'Jonas', 'jonas.meier@mail.de')}
      <LinkBtn label="Demo-Daten zurücksetzen" size={14} onPress={async () => { await demoApi()?.reset(); showToast({ title: 'Demo zurückgesetzt', text: 'Alle Demo-Daten sind wieder im Ausgangszustand.' }); }} />
    </Card>
  );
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
      <View style={{ alignSelf: 'flex-end', marginTop: -6 }}><LinkBtn label="Passwort vergessen?" size={14} onPress={() => router.push({ pathname: '/forgot', params: { email: email.trim() } })} /></View>
      <ErrorText>{err}</ErrorText>
      <Button label="Anmelden" onPress={submit} loading={busy} disabled={!email || !pw} />
      {isDemo() && <DemoLogin onLogin={async (mail) => { setEmail(mail); setPw('BringMove!2026'); setBusy(true); try { const me = await login(mail, 'BringMove!2026'); router.replace(me.role === 'driver' ? '/driver' : '/customer'); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung fehlgeschlagen.'); } finally { setBusy(false); } }} />}
      <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role, publish: publish ?? '' } })} />
    </Screen>
  );
}
