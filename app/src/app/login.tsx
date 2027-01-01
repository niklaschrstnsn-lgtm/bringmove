import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { HomeHero, HomeSheet, homeCard } from '@/components/HomeHero';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, LinkBtn, Screen, T, ToastView, ErrorText, MAX_W } from '@/components/ui';
import { useSession, refreshAll, homePath } from '@/lib/session';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Start';
import { GuestBackdrop, installedOnAndroid } from '@/components/StartPage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SocialButtons, setPendingGoogle } from '@/components/GoogleButton';
import type { AppleResult } from '@/components/AppleButton';
import { ApiError, demoApi, isDemo, type Me } from '@/lib/api';
import { leaveToSite, shopDoor } from '@/lib/door';
import { useDesk } from '@/lib/desk';
import { DeskExample, DeskSplit } from '@/components/DeskBar';
import { C, easy } from '@/lib/theme';
import { publishDraft, type Req } from '@/lib/draft';
import { backTo, openAfterLogin } from '@/lib/weiter';

/** Nur in der Browser-Demo: alle im Browser gespeicherten Daten löschen (es gibt keine Beispielkonten) */
function DemoReset({ color = C.muted }: { color?: string }) {
  const { showToast } = useSession();
  return <LinkBtn label="Alle Demo-Daten in diesem Browser löschen" size={13} color={color} onPress={async () => { await demoApi()?.reset(); showToast({ title: 'Daten gelöscht', text: 'Die App startet wieder leer.' }); }} />;
}

/** Durchscheinende Eingabekarte, damit das Video dahinter zu sehen bleibt (Wunsch Eigentümer 01.01.2027); im Browser mit Weichzeichner */
const GLASS = { backgroundColor: 'rgba(255,255,255,0.76)', borderColor: 'rgba(255,255,255,0.75)', boxShadow: 'none', elevation: 0, ...(Platform.OS === 'web' ? { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } : null) } as object;

export default function Login() {
  const params = useLocalSearchParams<{ role?: string; publish?: string; ziel?: string; weiter?: string }>();
  return <LoginForm role={params.role ?? (shopDoor || params.ziel === 'webseite' ? 'shop' : undefined)} publish={params.publish} ziel={params.ziel} weiter={backTo(params.weiter)} />;
}

/** Eine Anmeldung für alle (Wunsch Eigentümer 23.12.2026): die App erkennt am Konto, ob Kunde, Kurier oder Geschäft, und öffnet den passenden Bereich */
function LoginForm({ role, publish, ziel, weiter }: { role?: string; publish?: string; ziel?: string; /** Seite, auf der es danach weitergeht (Marktplatz als Gast) */ weiter?: string }) {
  const desk = useDesk(), insets = useSafeAreaInsets();
  const [light] = useState(installedOnAndroid);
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
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'google', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role: role ?? '', publish: publish ?? '', ziel: ziel ?? '', weiter: weiter ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Google fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function withApple({ credential, firstName, lastName }: AppleResult) {
    setBusy(true); setErr(null);
    try {
      const r = await apple(credential, { firstName, lastName });
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'apple', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role: role ?? '', publish: publish ?? '', ziel: ziel ?? '', weiter: weiter ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Apple fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function afterLogin(me: Me) {
    {
      if (weiter) { openAfterLogin(me, weiter, ziel); return; }
      if (me.role === 'driver' || me.shopAccount) { router.replace(homePath(me, ziel)); return; }
      if (publish && draft) {
        if (me.contactOpen) { router.replace('/customer'); return; } // Eingangssperre; die Anfrage bleibt als Entwurf
        if (me.registration.done < me.registration.steps) { router.replace('/customer/verify'); return; }
        await publishDraft(draft as Req); await saveDraft(null); await refreshAll();
        showToast({ title: 'Anfrage veröffentlicht', text: 'Kuriere in deiner Nähe werden informiert.' });
      }
      router.replace('/customer');
    }
  }
  const form = <>
    <SocialButtons onGoogle={withGoogle} onApple={withApple} onError={setErr} />
    <Field icon="mail" label="E-Mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
    <Field icon="lock" label="Passwort" value={pw} onChangeText={setPw} secure autoCapitalize="none" />
    <View style={{ alignSelf: 'flex-end', marginTop: -6 }}><LinkBtn label="Passwort vergessen?" size={14} onPress={() => router.push({ pathname: '/forgot', params: { email: email.trim() } })} /></View>
    <ErrorText>{err}</ErrorText>
    <Button label="Anmelden" onPress={submit} loading={busy} disabled={!email || !pw} />
    {/* Registrieren steht auf der Startseite; nur wer gerade eine Anfrage als Gast abschickt, braucht den Weg hier, sonst ginge die wartende Anfrage verloren */}
    {(shopDoor || desk) && <LinkBtn label="Noch kein Konto? Geschäft registrieren" onPress={() => router.push({ pathname: '/register', params: { role: 'shop', ziel: ziel ?? 'webseite' } })} />}
  </>;
  if (desk) return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: '#F6F8FD' }}><DeskSplit title="Schön, dass du wieder da bist!" text="Melde dich mit dem Konto deines Geschäfts an. Danach bearbeitest du deine Seite und siehst, wie viele Leute sie besuchen."
    image={<DeskExample />}><T w="bold" size={22} color={C.navy}>Als Geschäft anmelden</T>{form}<LinkBtn label="Hilfe & Support" size={14} color={C.muted} onPress={() => router.push('/help')} /></DeskSplit></ScrollView>;
  const back = () => router.canGoBack() ? router.back() : shopDoor ? leaveToSite() : router.replace('/');
  const register = !!weiter || !!publish; // wer etwas Angefangenes mitbringt, braucht den Weg hier, sonst ginge es verloren
  if (easy.on) return (
    <Screen bleed padded={false} gap={0}>
      <HomeHero role="customer" title="Schön, dass Sie wieder da sind!" sub="Bitte melden Sie sich an." onBack={back} />
      <HomeSheet gap={12}>
        <View style={{ ...homeCard, padding: 18, gap: 14 }}>{form}</View>
        {!!weiter && <LinkBtn label="Noch kein Konto? Kostenlos registrieren" onPress={() => router.push({ pathname: '/register', params: { role: 'customer', weiter } })} />}
        {publish && <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', publish } })} />}
        <LinkBtn label="Hilfe & Support" size={15} onPress={() => router.push('/help')} />
        {isDemo() && <DemoReset />}
      </HomeSheet>
    </Screen>
  );
  // Wunsch Eigentümer 01.01.2027: Videos der Startseite laufen im Hintergrund, die Eingaben stehen weiter unten
  const fg = light ? C.navy : '#fff';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#DCE8F8', alignItems: 'center' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_W, overflow: 'hidden' }}>
        <GuestBackdrop light={light} top={{ height: '34%', minHeight: insets.top + 240 }} bottom={{ height: '48%', minHeight: insets.bottom + 330 }} />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }}>
            <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={26} color={C.navy} /></Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}><Logo height={36} /></View>
            <View style={{ width: 44 }} />
          </View>
          <View style={{ paddingHorizontal: 22, paddingTop: 14, gap: 4 }}>
            <T accessibilityRole="header" w="bold" size={24} color={C.navy} center style={{ letterSpacing: -0.4 }}>Schön, dass du wieder da bist!</T>
            <T w="medium" size={15.5} color={C.navy} center>{shopDoor ? 'Melde dich als Geschäft an.' : 'Ein Zugang für Kunden, Kuriere und Geschäfte'}</T>
          </View>
          <View style={{ flex: 1, minHeight: 40 }} />
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <View style={[{ ...homeCard, padding: 18, gap: 14 }, GLASS]}>
              {form}
              {!!weiter && <LinkBtn label="Noch kein Konto? Kostenlos registrieren" onPress={() => router.push({ pathname: '/register', params: { role: 'customer', weiter } })} />}
              {publish && <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', publish } })} />}
              {!register && !shopDoor && <LinkBtn label="Noch kein Konto? Jetzt erstellen" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', ziel: ziel ?? '' } })} />}
            </View>
            <LinkBtn label="Hilfe & Support" size={15} color={fg} onPress={() => router.push('/help')} />
            {isDemo() && <DemoReset color={fg} />}
          </View>
        </ScrollView>
      </View>
      <ToastView />
    </KeyboardAvoidingView>
  );
}
