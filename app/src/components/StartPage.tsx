/*
 * BringMove-Startseite für Gäste (neues Design 21.12.2026, ohne Tab-Leiste, ohne Scrollen):
 * Logo + Menü, Willkommen, Bild-Karussell, „Konto erstellen“, „Anmelden“, Hilfe.
 * Alles Weitere (Lieferung buchen, Marktplatz, Auto-Kurier zum Festpreis, Registrierung als
 * Kurier/Unternehmen, Hilfe, Datenschutz) steht im Menü oben rechts.
 * Angemeldete Kunden sehen stattdessen CustomerHome (eigener Kopf, Tab-Leiste).
 */
import { useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icon, T, ToastView, MAX_W } from './ui';
import { Logo, MenuSheet, useMenu } from './Start';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

const SLIDES = [
  { src: require('@/assets/images/brand/start-bg.jpg'), label: 'Kurier übergibt ein Paket, im Hintergrund weitere Kuriere zu Fuß, mit Rad und Auto' },
  { src: require('@/assets/images/brand/hero-darmstadt.jpg'), label: 'Kurier lädt einen Sessel in einen Transporter' },
  { src: require('@/assets/images/brand/welcome-darmstadt.jpg'), label: 'Darmstadt' },
  { src: require('@/assets/images/brand/promo-car.jpg'), label: 'Kurier lädt Kartons in ein Auto' },
];

export function StartPage() {
  const { draft } = useSession();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const width = Math.min(winW, MAX_W);
  const menu = useMenu();
  const [slide, setSlide] = useState(0);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const show = (i: number) => { setSlide(i); pager.current?.scrollTo({ x: i * width, animated: true }); };
  const book = () => router.push('/customer/request'); // bestehender Buchungsablauf mit Anmeldung am Ende

  return (
    <View style={{ flex: 1, backgroundColor: C.navy, alignItems: 'center' }}>
      <View style={{ flex: 1, width, overflow: 'hidden' }}>
        {/* Bild-Karussell über die ganze Fläche (wischen oder Punkte antippen) */}
        <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          scrollEventThrottle={32} onScroll={e => { const i = Math.round(e.nativeEvent.contentOffset.x / width); if (i !== slide) setSlide(i); }}>
          {SLIDES.map(s => <Image key={s.label} source={s.src} resizeMode="cover" accessibilityLabel={s.label} style={{ width, height: '100%' }} />)}
        </ScrollView>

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

        {/* Kopf: Logo links, Menü rechts */}
        <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo height={46} />
          <Pressable onPress={menu.show} hitSlop={10} accessibilityRole="button" accessibilityLabel="Menü öffnen" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="menu" size={30} /></Pressable>
        </View>
        <View pointerEvents="none" style={{ paddingHorizontal: 24, paddingTop: 26, gap: 10 }}>
          <T w="extrabold" size={34} color={C.navy} center style={{ letterSpacing: -0.8, lineHeight: 39 }}>Willkommen bei{'\n'}BringMove</T>
          <T w="medium" size={18} color={C.navy} center style={{ lineHeight: 25 }}>Transportieren. Kaufen. Verkaufen.{'\n'}Und vieles mehr.</T>
        </View>

        <View style={{ flex: 1 }} pointerEvents="box-none" />

        {/* Unten: Punkte, Knöpfe, Hilfe */}
        <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 22, gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, marginBottom: 6 }}>
            {SLIDES.map((s, i) => (
              <Pressable key={s.label} onPress={() => show(i)} accessibilityRole="button" accessibilityLabel={`Bild ${i + 1} von ${SLIDES.length}`} hitSlop={6} style={{ padding: 4 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i === slide ? '#fff' : 'rgba(255,255,255,0.45)' }} />
              </Pressable>
            ))}
          </View>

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
      <MenuSheet open={menu.open} onClose={menu.hide} onBook={book} />
      <ToastView />
    </View>
  );
}
