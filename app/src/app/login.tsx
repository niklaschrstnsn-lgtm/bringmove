import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Logo as BrandLogo } from '@/components/Start';
import { Button, Field, HeaderSub, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { useSession, refreshAll } from '@/lib/session';
import { GoogleButton, setPendingGoogle } from '@/components/GoogleButton';
import { ApiError, demoApi, isDemo, type Me } from '@/lib/api';
import { C } from '@/lib/theme';
import { publishDraft, type Req } from '@/lib/draft';

export function Logo() {
  return <View style={{ alignItems: 'center', marginTop: 18 }}><BrandLogo height={52} /></View>;
}

/** Nur in der Browser-Demo: alle im Browser gespeicherten Daten löschen (es gibt keine Beispielkonten) */
function DemoReset() {
  const { showToast } = useSession();
  return <LinkBtn label="Alle Demo-Daten in diesem Browser löschen" size={13} color={C.muted} onPress={async () => { await demoApi()?.reset(); showToast({ title: 'Daten gelöscht', text: 'Die App startet wieder leer.' }); }} />;
}

export default function Login() {
  const { role = 'customer', publish } = useLocalSearchParams<{ role?: string; publish?: string }>();
  const { login, google, draft, saveDraft, showToast } = useSession();
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true); setErr(null);
    try { await afterLogin(await login(email.trim(), pw)); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function withGoogle(credential: string) {
    setBusy(true); setErr(null);
    try {
      const r = await google(credential);
      if ('needsSignup' in r) { setPendingGoogle({ credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role, publish: publish ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Google fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function afterLogin(me: Me) {
    {
      if (me.role === 'driver') { router.replace('/driver'); showToast({ title: `Willkommen zurück, ${me.firstName}!` }); return; }
      if (publish && draft) {
        if (me.registration.done < me.registration.steps) { router.replace('/customer/verify'); return; }
        await publishDraft(draft as Req); await saveDraft(null); await refreshAll();
        showToast({ title: 'Anfrage veröffentlicht', text: 'Kuriere in deiner Nähe werden informiert.' });
      } else showToast({ title: `Willkommen zurück, ${me.firstName}!` });
      router.replace('/customer');
    }
  }
  return (
    <Screen header={<HeaderSub title="Anmelden" />}>
      <Logo />
      <T center>{role === 'driver' ? 'Melde dich im Kurierbereich an.' : 'Melde dich an, um fortzufahren.'}</T>
      <GoogleButton onCredential={withGoogle} />
      <Field icon="mail" label="E-Mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Field icon="lock" label="Passwort" value={pw} onChangeText={setPw} secure autoCapitalize="none" />
      <View style={{ alignSelf: 'flex-end', marginTop: -6 }}><LinkBtn label="Passwort vergessen?" size={14} onPress={() => router.push({ pathname: '/forgot', params: { email: email.trim() } })} /></View>
      <ErrorText>{err}</ErrorText>
      <Button label="Anmelden" onPress={submit} loading={busy} disabled={!email || !pw} />
      <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role, publish: publish ?? '' } })} />
      {isDemo() && <DemoReset />}
    </Screen>
  );
}
