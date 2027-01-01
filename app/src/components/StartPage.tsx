/*
 * BringMove-Startseite für Gäste (neues Design 21.12.2026, ohne Tab-Leiste, ohne Scrollen):
 * Logo, Willkommen, Slogan, Hintergrundvideos über dem Standbild (StartVideo, kein Wischen), „Konto erstellen“, „Anmelden“, Hilfe.
 * Kein Menü (Wunsch Eigentümer 21.12.2026): Buchen und Festpreis-Kuriere gibt es nach der Anmeldung.
 * Ausnahme Marktplatz (Wunsch Eigentümer 25.12.2026, wie bei Kleinanzeigen): ansehen und suchen geht ohne Konto. Kurier/Unternehmen wählt man bei „Konto erstellen“.
 * Impressum, Datenschutz und AGB stehen unter „Hilfe“ (zwei Tipps von hier).
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { useCallback, useState } from 'react';
import { Image, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T, ToastView, MAX_W } from './ui';
import { Logo } from './Start';
import { Fade, WHITE } from './Fade';
import { StartVideo } from './StartVideo';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useMarketLive } from '@/lib/market';
import { Icon } from './Icon';

const BG = require('@/assets/images/brand/start-bg.jpg');
const NAVY = '10,30,92'; // C.navy

/**
 * Als App installiert färbt Android den Bereich unter der Seite fest in der Farbe aus dem Manifest (weiß, passend zur Tab-Leiste);
 * weder theme-color noch Seitenhintergrund ändern daran etwas. Dort läuft das Bild deshalb unten weiß aus statt dunkelblau.
 */
export const installedOnAndroid = () => Platform.OS === 'web' && typeof window !== 'undefined' && /Android/i.test(navigator.userAgent) && window.matchMedia('(display-mode: standalone)').matches;

/** Hintergrund für Gäste: Standbild, darüber die Videos, oben hell und unten dunkelblau auslaufend (Startseite und Anmeldung) */
export function GuestBackdrop({ light, top, bottom }: { light: boolean; top: { height: `${number}%`; minHeight: number }; bottom: { height: `${number}%`; minHeight: number } }) {
  // Im Browser nimmt der Streifen unter der Seite die Hintergrundfarbe an: hier dunkelblau wie der Verlauf
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'web' || light) return;
    const theme = document.querySelector('meta[name="theme-color"]');
    const before = theme?.getAttribute('content');
    document.body.style.backgroundColor = C.navy;
    theme?.setAttribute('content', C.navy);
    return () => { document.body.style.backgroundColor = ''; if (before) theme?.setAttribute('content', before); };
  }, [light]));
  return <>
    {/* Standbild über die ganze Fläche (bleibt, bis das erste Video läuft; kein Wischen) */}
    <Image source={BG} resizeMode="cover" accessibilityLabel="Kurier übergibt ein Paket, im Hintergrund weitere Kuriere zu Fuß, mit Rad und Auto" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
    {/* Darüber kurze Szenen als Video, die ineinander überblenden */}
    <StartVideo />
    {/* Oben hell auslaufend (Logo und Text gut lesbar) */}
    <Fade to="bottom" stops={[[0, WHITE, 0.97], [0.55, WHITE, 0.75], [1, WHITE, 0]]} style={top} />
    {/* Unten auslaufend hinter den Knöpfen: dunkelblau, in der installierten Android-App weiß */}
    <Fade to="bottom" stops={light ? [[0, WHITE, 0], [0.45, WHITE, 0.9], [1, WHITE, 1]] : [[0, NAVY, 0], [0.45, NAVY, 0.88], [1, NAVY, 1]]} style={{ top: 'auto', bottom: 0, ...bottom }} />
  </>;
}

export function StartPage() {
  const { draft } = useSession(), market = useMarketLive();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const width = Math.min(winW, MAX_W);

  const [light] = useState(installedOnAndroid);
  const fg = light ? C.navy : '#fff';

  return (
    <View style={{ flex: 1, backgroundColor: '#DCE8F8', alignItems: 'center' }}>
      <View style={{ flex: 1, width, overflow: 'hidden' }}>
        <GuestBackdrop light={light} top={{ height: '52%', minHeight: insets.top + 400 }} bottom={{ height: '48%', minHeight: insets.bottom + 330 }} />

        {/* Kopf: Logo mittig (kein Menü mehr, Wunsch Eigentümer 21.12.2026) */}
        <View style={{ paddingTop: insets.top + 14, alignItems: 'center' }}>
          <Logo height={50} />
        </View>
        <View pointerEvents="none" style={{ paddingHorizontal: 24, paddingTop: 26, gap: 10 }}>
          <T w="extrabold" size={34} color={C.navy} center style={{ letterSpacing: -0.8, lineHeight: 39 }}>Willkommen bei{'\n'}BringMove</T>
          <T w="medium" size={18} color={C.navy} center style={{ lineHeight: 25 }}>Menschen verbinden. Dinge bewegen.</T>
        </View>

        <View style={{ flex: 1 }} pointerEvents="box-none" />

        {/* Unten: Punkte, Knöpfe, Hilfe */}
        <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 22, gap: 14 }}>

          {draft && (
            <View style={{ backgroundColor: light ? C.soft : 'rgba(255,255,255,0.14)', borderRadius: 18, padding: 12, gap: 6 }}>
              <T w="bold" size={15} color={fg} center>Deine Anfrage „{draft.title || 'Dein Gegenstand'}“ ist gespeichert</T>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
                <Pressable onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} accessibilityRole="button" hitSlop={8}><T w="bold" size={14.5} color={light ? C.blue : C.accent}>Anmelden und veröffentlichen</T></Pressable>
                <Pressable onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} accessibilityRole="button" hitSlop={8}><T w="semibold" size={14.5} color={fg} style={{ textDecorationLine: 'underline' }}>Weiter bearbeiten</T></Pressable>
              </View>
            </View>
          )}

          <Pressable onPress={() => router.push('/register')} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 58, borderRadius: 29, backgroundColor: pressed ? C.blueDark : C.blue, alignItems: 'center', justifyContent: 'center' }]}>
            <T w="bold" size={18} color="#fff">Konto erstellen</T>
          </Pressable>
          <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 58, borderRadius: 29, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, light && { borderWidth: 1.5, borderColor: C.navy }, pressed && { opacity: 0.85 }]}>
            <T w="bold" size={18} color={C.navy}>Anmelden</T>
          </Pressable>
          {market && <Pressable onPress={() => router.push('/market')} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
            <Icon name="search" size={19} color={fg} /><T w="semibold" size={16} color={fg}>Nur im Marktplatz stöbern</T><Icon name="right" size={17} color={fg} />
          </Pressable>}
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <T size={15} color={fg}>Du hast Fragen?</T>
            <Pressable onPress={() => router.push('/help')} accessibilityRole="link" hitSlop={8}><T w="semibold" size={15} color={fg} style={{ textDecorationLine: 'underline' }}>Hilfe</T></Pressable>
          </View>
        </View>
      </View>
      <ToastView />
    </View>
  );
}
