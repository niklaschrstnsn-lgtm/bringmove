import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade, WHITE } from '@/components/Fade';
import { Icon } from '@/components/Icon';
import { router, useLocalSearchParams } from 'expo-router';
import { Logo as BrandLogo } from '@/components/Start';
import { Button, Field, LinkBtn, T, ErrorText } from '@/components/ui';
import { useSession, refreshAll, homePath } from '@/lib/session';
import { SocialButtons, setPendingGoogle } from '@/components/GoogleButton';
import type { AppleResult } from '@/components/AppleButton';
import { ApiError, demoApi, isDemo, type Me } from '@/lib/api';
import { leaveToSite, shopDoor } from '@/lib/door';
import { useDesk, useShopSide } from '@/lib/desk';
import { DeskExample, DeskPhoto, DeskSplit } from '@/components/DeskBar';
import { C, easy } from '@/lib/theme';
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
  const params = useLocalSearchParams<{ role?: string; publish?: string; ziel?: string }>();
  return <LoginForm role={params.role ?? (shopDoor || params.ziel === 'webseite' ? 'shop' : undefined)} publish={params.publish} ziel={params.ziel} />;
}

const BG = require('@/assets/images/brand/start-bg.jpg');
/** Eine Anmeldung für alle (Wunsch Eigentümer 23.12.2026): die App erkennt am Konto, ob Kunde, Kurier oder Geschäft, und öffnet den passenden Bereich */
function LoginForm({ role, publish, ziel }: { role?: string; publish?: string; ziel?: string }) {
  const insets = useSafeAreaInsets(), desk = useDesk(), shopSide = useShopSide();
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
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'google', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role: role ?? '', publish: publish ?? '', ziel: ziel ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Google fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function withApple({ credential, firstName, lastName }: AppleResult) {
    setBusy(true); setErr(null);
    try {
      const r = await apple(credential, { firstName, lastName });
      if ('needsSignup' in r) { setPendingGoogle({ provider: 'apple', credential, email: r.email, firstName: r.firstName, lastName: r.lastName }); router.push({ pathname: '/register', params: { role: role ?? '', publish: publish ?? '', ziel: ziel ?? '', google: '1' } }); return; }
      await afterLogin(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Anmeldung mit Apple fehlgeschlagen.'); } finally { setBusy(false); }
  }
  async function afterLogin(me: Me) {
    {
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
    {(shopDoor || (desk && shopSide)) && <LinkBtn label="Noch kein Konto? Geschäft registrieren" onPress={() => router.push({ pathname: '/register', params: { role: 'shop', ziel: ziel ?? 'webseite' } })} />}
  </>;
  if (desk) return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: '#F6F8FD' }}><DeskSplit title="Schön, dass du wieder da bist!" text={shopSide ? 'Melde dich mit dem Konto deines Geschäfts an. Danach bearbeitest du deine Seite und siehst, wie viele Leute sie besuchen.' : 'Ein Konto für Computer und Handy. Wir öffnen automatisch deinen Bereich als Kunde, Kurier oder Geschäft.'}
    image={shopSide ? <DeskExample /> : <DeskPhoto source={BG} label="Kurier übergibt ein Paket" />}><T w="bold" size={22} color={C.navy}>{shopSide ? 'Als Geschäft anmelden' : 'Anmelden'}</T>{form}
    {!shopSide && <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', publish: publish ?? '' } })} />}<LinkBtn label="Hilfe & Support" size={14} color={C.muted} onPress={() => router.push('/help')} /></DeskSplit></ScrollView>;
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        {/* Bildbereich wächst mit dem Bildschirm, das Formular sitzt unten – kein leerer weißer Rest */}
        <View style={{ flexGrow: 1 }}>
          <Image source={BG} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} accessibilityLabel="Kurier übergibt ein Paket" />
          <Fade to="bottom" stops={[[0, WHITE, 0.95], [0.55, WHITE, 0.75], [1, WHITE, 0]]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60%', minHeight: insets.top + 300 }} />
          <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, height: insets.top + 50 }}>
            <Pressable onPress={() => router.canGoBack() ? router.back() : shopDoor ? leaveToSite() : router.replace('/')} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={26} color={C.navy} /></Pressable>
          </View>
          <View style={{ alignItems: 'center', paddingHorizontal: 24, gap: 8, paddingBottom: 140 }}>
            <BrandLogo height={50} />
            <T w="extrabold" size={27} color={C.navy} center style={{ letterSpacing: -0.5, lineHeight: 32, marginTop: 10 }}>{easy.on ? 'Schön, dass Sie\nwieder da sind!' : 'Schön, dass du\nwieder da bist!'}</T>
            <T w="medium" size={16} color={C.navy} center>{easy.on ? 'Bitte melden Sie sich an.' : shopDoor ? 'Melde dich als Geschäft an.' : 'Melde dich an – wir öffnen automatisch deinen Bereich als Kunde, Kurier oder Geschäft.'}</T>
          </View>
        </View>
        <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -24, paddingHorizontal: 20, paddingTop: 22, paddingBottom: insets.bottom + 18, gap: 14 }}>
          {form}
          {publish && <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', publish } })} />}
          <Pressable onPress={() => router.push('/help')} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'center' }}><T w="semibold" size={15} color={C.blue} style={{ textDecorationLine: 'underline' }}>Hilfe & Support</T></Pressable>
          {isDemo() && <DemoReset />}
        </View>
      </ScrollView>
    </View>
  );
}
