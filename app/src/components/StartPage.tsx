/*
 * BringMove-Landingpage – nur für Gäste (ohne Tab-Leiste).
 * Lieferung buchen · Als Kunde / Fahrer registrieren · Anmelden · Fahrerwerbung · Hilfe.
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Icon, IconFill, T, Thumb, ToastView, MAX_W } from './ui';
import { FadeIn } from './anim';
import { BookButton, DriverPromo, HelpCard, Hero, LoginBlock, MenuSheet, RegisterCards, Section, Steps, useMenu } from './Start';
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
        <Hero onMenu={menu.show} />
        <Steps />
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
