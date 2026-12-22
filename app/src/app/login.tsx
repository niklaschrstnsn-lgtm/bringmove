import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icon, type IconName } from '@/components/Icon';
import { router, useLocalSearchParams } from 'expo-router';
import { Logo as BrandLogo } from '@/components/Start';
import { Button, Field, HeaderSub, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { useSession, refreshAll } from '@/lib/session';
import { SocialButtons, setPendingGoogle } from '@/components/GoogleButton';
import type { AppleResult } from '@/components/AppleButton';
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
  const params = useLocalSearchParams<{ role?: string; publish?: string }>();
  const { publish } = params;
  // Ohne Vorgabe zuerst die Auswahl „Als Kunde weiter“ / „Als Kurier weiter“ (neues Design 21.12.2026)
  const [role, setRole] = useState<string | null>(params.role ?? (publish ? 'customer' : null));
  if (!role) return <Welcome onPick={setRole} />;
  return <LoginForm role={role} publish={publish} />;
}

const BG = require('@/assets/images/brand/start-bg.jpg');
/** Willkommen zurück: Kunde oder Kurier wählen, dann Anmeldeformular; Registrieren und Hilfe */
function Welcome({ onPick }: { onPick: (role: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Image source={BG} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '78%' }} accessibilityLabel="Kurier übergibt ein Paket" />
      <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '45%' }}>
        <Defs><LinearGradient id="lt" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff" stopOpacity="0.95" /><Stop offset="0.6" stopColor="#fff" stopOpacity="0.7" /><Stop offset="1" stopColor="#fff" stopOpacity="0" /></LinearGradient></Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lt)" />
      </Svg>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, height: insets.top + 50 }}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/')} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={26} color={C.navy} /></Pressable>
      </View>
      <View style={{ alignItems: 'center', paddingHorizontal: 24, gap: 10 }}>
        <BrandLogo height={58} />
        <T w="extrabold" size={31} color={C.navy} center style={{ letterSpacing: -0.6, lineHeight: 36, marginTop: 14 }}>Schön, dass du{'\n'}wieder da bist!</T>
        <T w="medium" size={17} color={C.navy} center>Verbinde dich – als Kunde oder Kurier.</T>
        <View style={{ width: 72, height: 4, borderRadius: 2, backgroundColor: C.blue, marginTop: 8 }} />
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ backgroundColor: 'rgba(255,255,255,0.94)', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 26, paddingBottom: insets.bottom + 18, gap: 14 }}>
        <RoleBtn icon="user" title="Als Kunde weiter" sub="Bestellen, anfragen, verbinden" onPress={() => onPick('customer')} />
        <RoleBtn icon="bike" title="Als Kurier weiter" sub="Aufträge in deiner Nähe finden" filled onPress={() => onPick('driver')} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><T size={15} color={C.navy}>oder</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
        </View>
        <Pressable onPress={() => router.push('/register')} accessibilityRole="button" accessibilityLabel="Registrieren" style={({ pressed }) => [{ minHeight: 56, borderRadius: 28, borderWidth: 1.5, borderColor: C.navy, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }, pressed && { opacity: 0.7 }]}>
          <T w="bold" size={18} color={C.navy}>Registrieren</T>
          <View style={{ position: 'absolute', right: 22 }}><Icon name="right" size={22} color={C.navy} /></View>
        </Pressable>
        <Pressable onPress={() => router.push('/help')} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'center', marginTop: 4 }}><T w="semibold" size={15.5} color={C.blue} style={{ textDecorationLine: 'underline' }}>Hilfe & Support</T></Pressable>
        {isDemo() && <DemoReset />}
      </View>
    </View>
  );
}
function RoleBtn({ icon, title, sub, filled, onPress }: { icon: IconName; title: string; sub: string; filled?: boolean; onPress: () => void }) {
  const fg = filled ? '#fff' : C.navy;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [{ minHeight: 68, borderRadius: 34, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 24, backgroundColor: filled ? (pressed ? C.blueDark : C.blue) : '#fff', borderWidth: filled ? 0 : 1.5, borderColor: C.navy }, !filled && pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={30} color={filled ? '#fff' : C.blue} />
      <View style={{ flex: 1 }}><T w="bold" size={18} color={fg}>{title}</T><T size={14.5} color={filled ? '#E3EAFB' : C.muted}>{sub}</T></View>
      <Icon name="right" size={22} color={fg} />
    </Pressable>
  );
}

function LoginForm({ role, publish }: { role: string; publish?: string }) {
  const { login, google, apple, draft, saveDraft, showToast } = useSession();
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
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'google', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role, publish: publish ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Google fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function withApple({ credential, firstName, lastName }: AppleResult) {
    setBusy(true); setErr(null);
    try {
      const r = await apple(credential, { firstName, lastName });
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'apple', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role, publish: publish ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Apple fehlgeschlagen.'); } finally { setBusy(false); }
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
      <SocialButtons onGoogle={withGoogle} onApple={withApple} onError={setErr} />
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
