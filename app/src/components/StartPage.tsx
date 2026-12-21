/*
 * BringMove-Startseite für Gäste (neues Design 21.12.2026, ohne Tab-Leiste, ohne Scrollen):
 * Logo, Willkommen, Slogan, Hintergrundvideos über dem Standbild (StartVideo, kein Wischen), „Konto erstellen“, „Anmelden“, Hilfe.
 * Kein Menü, kein Umschauen ohne Konto (Wunsch Eigentümer 21.12.2026): Buchen, Marktplatz und
 * Festpreis-Kuriere gibt es nach der Anmeldung. Kurier/Unternehmen wählt man bei „Konto erstellen“.
 * Impressum, Datenschutz und AGB stehen unter „Hilfe“ (zwei Tipps von hier).
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { T, ToastView, MAX_W } from './ui';
import { Logo } from './Start';
import { StartVideo } from './StartVideo';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

const BG = require('@/assets/images/brand/start-bg.jpg');

export function StartPage() {
  const { draft } = useSession();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const width = Math.min(winW, MAX_W);

  return (
    <View style={{ flex: 1, backgroundColor: '#DCE8F8', alignItems: 'center' }}>
      <View style={{ flex: 1, width, overflow: 'hidden' }}>
        {/* Standbild über die ganze Fläche (bleibt, bis das erste Video läuft; kein Wischen) */}
        <Image source={BG} resizeMode="cover" accessibilityLabel="Kurier übergibt ein Paket, im Hintergrund weitere Kuriere zu Fuß, mit Rad und Auto" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
        {/* Darüber kurze Szenen als Video, die ineinander überblenden (nur Web-App) */}
        <StartVideo />

        {/* Oben hell auslaufend (Logo und Text gut lesbar) */}
        <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '52%' }}>
          <Defs><LinearGradient id="top" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff" stopOpacity="0.97" /><Stop offset="0.55" stopColor="#fff" stopOpacity="0.75" /><Stop offset="1" stopColor="#fff" stopOpacity="0" /></LinearGradient></Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#top)" />
        </Svg>
        {/* Unten dunkelblau auslaufend (Knöpfe) */}
        <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '48%' }}>
          <Defs><LinearGradient id="bottom" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.navy} stopOpacity="0" /><Stop offset="0.45" stopColor={C.navy} stopOpacity="0.88" /><Stop offset="1" stopColor={C.navy} stopOpacity="1" /></LinearGradient></Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#bottom)" />
        </Svg>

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
            <View style={{ backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 18, padding: 12, gap: 6 }}>
              <T w="bold" size={15} color="#fff" center>Deine Anfrage „{draft.title || 'Dein Gegenstand'}“ ist gespeichert</T>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
                <Pressable onPress={() => router.push({ pathname: '/login', params: { publish: '1' } })} accessibilityRole="button" hitSlop={8}><T w="bold" size={14.5} color={C.accent}>Anmelden und veröffentlichen</T></Pressable>
                <Pressable onPress={() => router.push({ pathname: '/customer/request', params: { step: '4' } })} accessibilityRole="button" hitSlop={8}><T w="semibold" size={14.5} color="#fff" style={{ textDecorationLine: 'underline' }}>Weiter bearbeiten</T></Pressable>
              </View>
            </View>
          )}

          <Pressable onPress={() => router.push('/register')} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 58, borderRadius: 29, backgroundColor: pressed ? C.blueDark : C.blue, alignItems: 'center', justifyContent: 'center' }]}>
            <T w="bold" size={18} color="#fff">Konto erstellen</T>
          </Pressable>
          <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 58, borderRadius: 29, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.85 }]}>
            <T w="bold" size={18} color={C.navy}>Anmelden</T>
          </Pressable>
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <T size={15} color="#fff">Du hast Fragen?</T>
            <Pressable onPress={() => router.push('/help')} accessibilityRole="link" hitSlop={8}><T w="semibold" size={15} color="#fff" style={{ textDecorationLine: 'underline' }}>Hilfe</T></Pressable>
          </View>
        </View>
      </View>
      <ToastView />
    </View>
  );
}
