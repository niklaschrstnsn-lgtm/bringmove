import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { HomeHero, HomeSheet, homeCard } from '@/components/HomeHero';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, LinkBtn, Screen, T, ErrorText } from '@/components/ui';
import { useSession, refreshAll, homePath } from '@/lib/session';
import { InstallCard } from '@/components/InstallCard';
import { Icon, type IconName } from '@/components/Icon';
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
function DemoReset() {
  const { showToast } = useSession();
  return <LinkBtn label="Alle Demo-Daten in diesem Browser löschen" size={13} color={C.muted} onPress={async () => { await demoApi()?.reset(); showToast({ title: 'Daten gelöscht', text: 'Die App startet wieder leer.' }); }} />;
}

/** Unter dem Formular: der Weg zum neuen Konto und kurz, was BringMove kann (Wunsch Eigentümer 01.01.2027, die Seite wirkte leer) */
const CAN: [IconName, string, string][] = [
  ['box', 'Transport anfragen', 'Kuriere aus deiner Region machen dir Angebote.'],
  ['truck', 'Als Kurier verdienen', 'Zu Fuß, mit Rad oder Auto. Den Preis nennst du selbst.'],
  ['lock', 'Sicher übergeben', 'Abholung und Lieferung werden mit einem Code bestätigt.'],
];
function NewHere({ onRegister }: { onRegister: () => void }) {
  return <View style={{ gap: 18 }}>
    <View style={{ gap: 8 }}>
      <T w="semibold" size={15} color={C.muted} style={{ textAlign: 'center' }}>Noch kein Konto?</T>
      <Button label="Konto erstellen" kind="outline" onPress={onRegister} />
    </View>
    <View style={{ gap: 14, paddingHorizontal: 4 }}>{CAN.map(([icon, title, text]) => <View key={title} style={{ flexDirection: 'row', gap: 14 }}>
      <Icon name={icon} size={24} color={C.blue} />
      <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T></View>
    </View>)}</View>
  </View>;
}

export default function Login() {
  const params = useLocalSearchParams<{ role?: string; publish?: string; ziel?: string; weiter?: string }>();
  return <LoginForm role={params.role ?? (shopDoor || params.ziel === 'webseite' ? 'shop' : undefined)} publish={params.publish} ziel={params.ziel} weiter={backTo(params.weiter)} />;
}

/** Eine Anmeldung für alle (Wunsch Eigentümer 23.12.2026): die App erkennt am Konto, ob Kunde, Kurier oder Geschäft, und öffnet den passenden Bereich */
function LoginForm({ role, publish, ziel, weiter }: { role?: string; publish?: string; ziel?: string; /** Seite, auf der es danach weitergeht (Marktplatz als Gast) */ weiter?: string }) {
  const desk = useDesk();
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
  return (
    <Screen bleed padded={false} gap={0}>
      <HomeHero role="customer" title={easy.on ? 'Schön, dass Sie wieder da sind!' : 'Schön, dass du wieder da bist!'} sub={easy.on ? 'Bitte melden Sie sich an.' : shopDoor ? 'Melde dich als Geschäft an.' : 'Ein Zugang für Kunden, Kuriere und Geschäfte'}
        onBack={() => router.canGoBack() ? router.back() : shopDoor ? leaveToSite() : router.replace('/')} />
      <HomeSheet gap={12}>
        <View style={{ ...homeCard, padding: 18, gap: 14 }}>{form}</View>
        {!!weiter && <LinkBtn label="Noch kein Konto? Kostenlos registrieren" onPress={() => router.push({ pathname: '/register', params: { role: 'customer', weiter } })} />}
        {publish && <LinkBtn label="Noch kein Konto? Registrieren" onPress={() => router.push({ pathname: '/register', params: { role: role ?? '', publish } })} />}
        {!weiter && !publish && !shopDoor && !easy.on && <NewHere onRegister={() => router.push({ pathname: '/register', params: { role: role ?? '', ziel: ziel ?? '' } })} />}
        <InstallCard />
        <LinkBtn label="Hilfe & Support" size={15} onPress={() => router.push('/help')} />
        {isDemo() && <DemoReset />}
      </HomeSheet>
    </Screen>
  );
}
