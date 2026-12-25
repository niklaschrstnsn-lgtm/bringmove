/*
 * BringMove-Startseite für Gäste (neues Design 21.12.2026, ohne Tab-Leiste, ohne Scrollen):
 * Logo, Willkommen, Slogan, Hintergrundvideos über dem Standbild (StartVideo, kein Wischen), „Konto erstellen“, „Anmelden“, Hilfe.
 * Kein Menü, kein Umschauen ohne Konto (Wunsch Eigentümer 21.12.2026): Buchen, Marktplatz und
 * Festpreis-Kuriere gibt es nach der Anmeldung. Kurier/Unternehmen wählt man bei „Konto erstellen“.
 * Impressum, Datenschutz und AGB stehen unter „Hilfe“ (zwei Tipps von hier).
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { useCallback, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, DESK_BG, LinkBtn, T, ToastView, MAX_W } from './ui';
import { DESK_W, useDesk } from '@/lib/desk';
import { Logo } from './Start';
import { Fade, WHITE } from './Fade';
import { StartVideo } from './StartVideo';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

const BG = require('@/assets/images/brand/start-bg.jpg');
const NAVY = '10,30,92'; // C.navy

/**
 * Als App installiert färbt Android den Bereich unter der Seite fest in der Farbe aus dem Manifest (weiß, passend zur Tab-Leiste);
 * weder theme-color noch Seitenhintergrund ändern daran etwas. Dort läuft das Bild deshalb unten weiß aus statt dunkelblau.
 */
const installedOnAndroid = () => Platform.OS === 'web' && typeof window !== 'undefined' && /Android/i.test(navigator.userAgent) && window.matchMedia('(display-mode: standalone)').matches;

export function StartPage() {
  const { draft } = useSession(), desk = useDesk();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const width = Math.min(winW, MAX_W);

  const [light] = useState(installedOnAndroid);
  const fg = light ? C.navy : '#fff';

  // Im Browser nimmt der Streifen unter der Seite die Hintergrundfarbe an: hier dunkelblau wie der Verlauf
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'web' || light || desk) return;
    const theme = document.querySelector('meta[name="theme-color"]');
    const before = theme?.getAttribute('content');
    document.body.style.backgroundColor = C.navy;
    theme?.setAttribute('content', C.navy);
    return () => { document.body.style.backgroundColor = ''; if (before) theme?.setAttribute('content', before); };
  }, [light, desk]));

  if (desk) return <ScrollView style={{ flex: 1, backgroundColor: DESK_BG }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
    <View style={{ width: '100%', maxWidth: DESK_W, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 56, paddingHorizontal: 20, paddingVertical: 48 }}>
      <View style={{ flex: 1, gap: 20 }}>
        <T accessibilityRole="header" w="extrabold" size={48} color={C.navy} style={{ letterSpacing: -1, lineHeight: 56 }}>Willkommen bei BringMove</T>
        <T w="medium" size={21} color={C.navy}>Menschen verbinden. Dinge bewegen.</T>
        <T size={17} color={C.navySoft} style={{ lineHeight: 26, maxWidth: 480 }}>Du sagst, was transportiert werden soll. Kuriere aus deiner Region machen dir Angebote, und du suchst dir eines aus.</T>
        {draft && <View style={{ backgroundColor: C.soft, borderRadius: 12, padding: 14, gap: 4, alignItems: 'flex-start', maxWidth: 480 }}><T w="bold" color={C.navy}>Deine Anfrage „{draft.title || 'Dein Gegenstand'}“ ist gespeichert</T>
          <View style={{ flexDirection: 'row', gap: 10 }}><LinkBtn size={15} label="Anmelden und veröffentlichen" onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} /><LinkBtn size={15} color={C.navy} label="Weiter bearbeiten" onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} /></View></View>}
        <View style={{ flexDirection: 'row', gap: 12 }}><Button label="Konto erstellen" style={{ paddingHorizontal: 28 }} onPress={() => router.push('/register')} /><Button label="Anmelden" kind="outline" style={{ paddingHorizontal: 28 }} onPress={() => router.push('/login')} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T color={C.muted}>Du hast Fragen?</T><Pressable onPress={() => router.push('/help')} accessibilityRole="link" hitSlop={8}><T w="semibold" color={C.blue}>Hilfe</T></Pressable></View>
      </View>
      <View style={{ width: 440, height: 560, borderRadius: 20, overflow: 'hidden' }}><Image source={BG} resizeMode="cover" accessibilityLabel="Kurier übergibt ein Paket" style={{ position: 'absolute', width: '100%', height: '100%' }} /><StartVideo /></View>
    </View>
    <ToastView />
  </ScrollView>;

  return (
    <View style={{ flex: 1, backgroundColor: '#DCE8F8', alignItems: 'center' }}>
      <View style={{ flex: 1, width, overflow: 'hidden' }}>
        {/* Standbild über die ganze Fläche (bleibt, bis das erste Video läuft; kein Wischen) */}
        <Image source={BG} resizeMode="cover" accessibilityLabel="Kurier übergibt ein Paket, im Hintergrund weitere Kuriere zu Fuß, mit Rad und Auto" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
        {/* Darüber kurze Szenen als Video, die ineinander überblenden (nur Web-App) */}
        <StartVideo />

        {/* Oben hell auslaufend (Logo und Text gut lesbar) */}
        <Fade to="bottom" stops={[[0, WHITE, 0.97], [0.55, WHITE, 0.75], [1, WHITE, 0]]} style={{ height: '52%', minHeight: insets.top + 400 }} />
        {/* Unten auslaufend hinter den Knöpfen: dunkelblau, in der installierten Android-App weiß */}
        <Fade to="bottom" stops={light ? [[0, WHITE, 0], [0.45, WHITE, 0.9], [1, WHITE, 1]] : [[0, NAVY, 0], [0.45, NAVY, 0.88], [1, NAVY, 1]]} style={{ top: 'auto', bottom: 0, height: '48%', minHeight: insets.bottom + 330 }} />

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
