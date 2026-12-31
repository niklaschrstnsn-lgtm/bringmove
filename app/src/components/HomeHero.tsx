/**
 * Bausteine der Startseiten (Kunde und Kurier) nach den Entwürfen des Eigentümers vom 21.12.2026:
 * Kopfzeile, schmales Foto vom Residenzschloss, Abschnitt mit Knopf, Zeile „Sicherheit“.
 * Seit 26.12.2026 auch für Geschäfte und etwas niedriger (Vorschlag A), die übrigen Teile stehen in HomeParts.tsx.
 * Auch Anmeldung und Registrierung haben diesen Kopf (Wunsch Eigentümer, 26.12.2026).
 * Seit 25.12.2026 gestaltet wie die Startseite der Community (Wunsch Eigentümer): größeres Foto, erste Karte darüber, runde Karten.
 */
import { type ReactNode } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade, WHITE } from './Fade';
import { Bell, Icon, Photo, T, softShadow } from './ui';
import { HomeMenu } from './HomeMenu';
import { MeButton, useProfileOnTop } from './MeButton';
import { Logo } from './Start';
import { C, easy, isDark, live } from '@/lib/theme';

// Fotos des Eigentümers (Residenzschloss, 21.12.2026), jeweils Bild + Seitenverhältnis
const HEAD = {
  customer: { image: require('@/assets/images/brand/home-kunde.jpg'), ratio: 1200 / 975 },
  driver: { image: require('@/assets/images/brand/home-kurier.jpg'), ratio: 1120 / 895 },
};
/** Karte wie in der Community */
export const homeCard = live(() => ({ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: easy.on ? '#E3E8F2' : C.line, ...softShadow }));
const DARK = '8,16,38'; // sehr dunkles Blau über dem Foto, damit weiße Schrift lesbar ist
const LIP = 28; // so weit ragt die erste Karte über das Foto

/** Kopf wie in den Vorlagen: Menü links, Logo mittig, Glocke rechts; darunter das Foto mit Text; die erste Karte (HomeSheet) ragt darüber, wie die Ortswahl auf der Startseite der Community. */
export function HomeHero({ greeting, title, sub, role, image, onBack }: { greeting?: string; title: string; sub?: string; role: 'customer' | 'driver' | 'shop'; /** eigenes Titelbild des Geschäfts */ image?: string | null; /** Anmeldung und Registrierung: Zurück statt Menü, keine Glocke */ onBack?: () => void }) {
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions(), mine = useProfileOnTop() && !onBack;
  const head = HEAD[role === 'driver' ? 'driver' : 'customer'];
  const bar = insets.top + 56, photo = Math.min(212, Math.max(184, width * 0.47));
  // Kopfzeile ohne eigenen Streifen (Wunsch Eigentümer 31.12.2026): Das Foto läuft dahinter bis ganz oben, ein weicher Schleier hält Logo und Symbole lesbar
  const top = (
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingBottom: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' }}>
        {onBack ? <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={26} color={C.navy} /></Pressable> : <HomeMenu role={role} />}
        {mine && width >= 380 && <View style={{ width: 44 }} />}
        <View style={{ flex: 1, alignItems: 'center' }}><Logo height={mine && width < 350 ? 26 : 32} /></View>
        {onBack ? <View style={{ width: 44 }} /> : <><Bell /><MeButton /></>}
      </View>
  );
  return (
      <View style={{ height: bar + photo, overflow: 'hidden', justifyContent: 'flex-end' }}>
        {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
        <View style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
          <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
        </View>
        {!!image && <Photo source={{ uri: image }} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: C.soft2 }} accessibilityLabel="Titelbild" />}
        <Fade to="bottom" style={{ top: bar, height: photo }} stops={[[0, DARK, 0], [0.35, DARK, 0.35], [0.6, DARK, 0.62], [1, DARK, 0.82]]} />
        {isDark() ? <Fade to="bottom" stops={[[0, DARK, 0.86], [0.3, DARK, 0.74], [0.55, DARK, 0.5], [0.75, DARK, 0.3], [1, DARK, 0.3]]} />
          : <Fade to="bottom" style={{ height: bar + 26 }} stops={[[0, WHITE, image ? 0.86 : 0.72], [0.62, WHITE, image ? 0.78 : 0.55], [1, WHITE, 0]]} />}
        <View style={{ paddingHorizontal: 22, paddingBottom: 14 + LIP }}>
          {greeting ? <T w="semibold" size={16} color="#fff">{greeting}</T> : null}
          <T accessibilityRole="header" w="bold" size={24} color="#fff" numberOfLines={2} style={{ lineHeight: 29, letterSpacing: -0.4 }}>{title}</T>
          {!!sub && <T w="medium" size={15.5} color="#fff" style={{ marginTop: 3 }}>{sub}</T>}
        </View>
        {top}
      </View>
  );
}

/** Inhalt unter dem Foto: Die erste Karte ragt über das Bild und muss deshalb einen eigenen Grund haben */
export function HomeSheet({ children, gap = 18 }: { children: ReactNode; gap?: number }) {
  return <View style={{ marginTop: -LIP, paddingHorizontal: 18, gap }}>{children}</View>;
}
