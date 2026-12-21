/*
 * BringMove-Landingpage – nur für Gäste (ohne Tab-Leiste).
 * Ein Hauptziel (Lieferung anfragen), darunter Vertrauen, Ablauf, weitere Wege (Festpreis, Marktplatz –
 * später Shops und Dienstleistungen als weitere Karten), ein Kurier-Bereich und „Gut zu wissen“.
 * Anmelden steht oben rechts, Registrieren im Menü und im Kurier-Bereich.
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, IconFill, T, Thumb, ToastView, MAX_W } from './ui';
import { FadeIn } from './anim';
import { BookButton, DriverPromo, GoodToKnow, Hero, LegalLinks, MenuSheet, Section, Steps, TrustRow, useMenu } from './Start';
import { ListingsPreview, MarketEntry } from './CustomerHome';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { useSession } from '@/lib/session';
import { DISTRICTS } from '@/lib/format';

const BG = '#F5F8FE';

type Area = { name: string; districts: { zip: string; name: string }[] };

/** Orte der freigeschalteten Gebiete (live aus dem Server, nichts fest eingetragen) */
function useAreas() {
  const q = useQuery({ queryKey: ['service-areas'], queryFn: () => get<Area[]>('/service-areas'), staleTime: 3600_000 });
  const areas = q.data ?? [];
  const towns = [...new Set(areas.flatMap(a => a.districts.map(d => d.name.split('/')[0].trim())))];
  return towns.length && towns.length <= 4 ? towns : areas.map(a => a.name);
}

export function StartPage() {
  const { draft } = useSession();
  const insets = useSafeAreaInsets();
  const menu = useMenu();
  const areas = useAreas();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ beta?: boolean }>('/meta'), staleTime: 3600_000 });
  const book = () => router.push('/customer/request'); // bestehender Buchungsablauf mit Anmeldung am Ende
  const becomeDriver = () => router.push({ pathname: '/register', params: { role: 'driver' } });

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 + insets.bottom, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
        <Hero onMenu={menu.show} areas={areas} />
        <Section gap={22}>
          <View style={{ marginTop: -34 }}><FadeIn delay={150}><BookButton onPress={book} /></FadeIn></View>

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

          <FadeIn delay={220}><TrustRow /></FadeIn>
          <FadeIn delay={280}><Steps /></FadeIn>

          <FadeIn delay={340} style={{ gap: 12 }}>
            <T w="extrabold" size={22} color={C.navy}>Weitere Möglichkeiten</T>
            <ListingsPreview />
            <MarketEntry />
          </FadeIn>

          <FadeIn delay={400}><DriverPromo onPress={becomeDriver} /></FadeIn>
          <GoodToKnow areas={areas} beta={!!meta.data?.beta} />
          <LegalLinks />
        </Section>
      </ScrollView>
      <MenuSheet open={menu.open} onClose={menu.hide} onBook={book} />
      <ToastView />
    </View>
  );
}
