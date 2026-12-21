/*
 * BringMove-Landingpage – nur für Gäste (ohne Tab-Leiste).
 * Lieferung buchen · Als Kunde / Fahrer registrieren · Anmelden · Fahrerwerbung · Hilfe.
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Icon, IconFill, T, Thumb, ToastView, MAX_W } from './ui';
import { FadeIn } from './anim';
import { BookButton, DriverPromo, HelpCard, LoginBlock, Logo, MenuSheet, RegisterCards, Section, Steps, useMenu } from './Start';
import { ListingsPreview, MarketEntry } from './CustomerHome';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { DISTRICTS } from '@/lib/format';

const BG = '#F5F8FE';

export function StartPage() {
  const { draft } = useSession();
  const insets = useSafeAreaInsets();
  const menu = useMenu();
  const book = () => router.push('/customer/request'); // bestehender Buchungsablauf mit Anmeldung am Ende
  const becomeDriver = () => router.push({ pathname: '/register', params: { role: 'driver' } });

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 + insets.bottom, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
        <GuestWelcome onMenu={menu.show} />
        <View style={{ paddingTop: 44 }}><Steps /></View>
        <Section>
          <View style={{ height: 6 }} />
          <FadeIn delay={250}><BookButton onPress={book} /></FadeIn>
          <FadeIn delay={280}><MarketEntry /></FadeIn>
          <FadeIn delay={290}><ListingsPreview /></FadeIn>

          {/* Gespeicherter Entwurf aus dem Buchungsablauf */}
          {draft && (
            <Card style={{ overflow: 'hidden' }}>
              <View style={{ backgroundColor: C.greenBg, flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, paddingHorizontal: 16 }}><IconFill name="ok" size={22} color={C.green} /><T w="bold" size={16} color={C.green}>Deine Anfrage ist gespeichert</T></View>
              <View style={{ flexDirection: 'row', gap: 14, padding: 14, alignItems: 'center' }}>
                <Thumb uri={draft.photos?.[0]?.local ?? draft.photos?.[0]?.url} size={72} />
                <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{draft.title || 'Dein Gegenstand'}</T><T size={13.5}>{DISTRICTS[draft.pickupZip] ?? (draft.pickupZip || 'Abholung')} → {DISTRICTS[draft.dropZip] ?? (draft.dropZip || 'Lieferung')}</T></View>
              </View>
              <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 4 }}>
                <Button label="Anmelden und veröffentlichen" onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} />
                <Button label="Anfrage weiter bearbeiten" kind="link" onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} />
              </View>
            </Card>
          )}

          <FadeIn delay={330}><RegisterCards /></FadeIn>
          <FadeIn delay={400}><LoginBlock /></FadeIn>
          <FadeIn delay={470}><DriverPromo onPress={becomeDriver} /></FadeIn>
          <HelpCard />
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', marginTop: 4 }}><Icon name="shield" size={16} color={C.muted} /><T size={13} color={C.muted}>Geprüfte Kuriere · Codes bei Abholung und Übergabe</T></View>
        </Section>
      </ScrollView>
      <MenuSheet open={menu.open} onClose={menu.hide} onBook={book} />
      <ToastView />
    </View>
  );
}

/** Neues Design (21.12.2026): Willkommen – Logo, Satz, Darmstadt-Bild, darunter dunkelblau „Konto erstellen“ und „Anmelden“ */
const WELCOME = require('@/assets/images/brand/welcome-darmstadt.jpg');
function GuestWelcome({ onMenu }: { onMenu: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View>
      <View style={{ backgroundColor: '#fff', paddingTop: insets.top, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' }}>
        <View style={{ height: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
          <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="Menü öffnen" style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}><Icon name="menu" size={28} /></Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}><Logo height={34} /></View>
          <View style={{ width: 44 }} />
        </View>
        <View style={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 16, gap: 6 }}>
          <T w="extrabold" size={30} color={C.navy} center style={{ letterSpacing: -0.6, lineHeight: 35 }}>Willkommen bei BringMove</T>
          <T w="medium" size={16} color={C.muted} center>Transportieren. Kaufen. Verkaufen.{'\n'}Alles in einer App.</T>
        </View>
        <Image source={WELCOME} resizeMode="cover" style={{ width: '100%', height: 240 }} accessibilityLabel="Darmstadt" />
      </View>
      <View style={{ backgroundColor: C.navy, marginTop: -28, paddingTop: 44, paddingHorizontal: 22, paddingBottom: 26, gap: 12, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, zIndex: -1 }}>
        <Button label="Konto erstellen" onPress={() => router.push('/register')} />
        <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 54, borderRadius: 14, borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.8 }]}>
          <T w="semibold" size={17} color="#fff">Anmelden</T>
        </Pressable>
        <T size={13.5} color="#DCE3F5" center>Oder schau dich erst um – unten geht’s los.</T>
      </View>
    </View>
  );
}
