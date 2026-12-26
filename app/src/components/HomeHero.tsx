/**
 * Bausteine der Startseiten (Kunde und Kurier) nach den Entwürfen des Eigentümers vom 21.12.2026:
 * Kopfzeile, schmales Foto vom Residenzschloss, Abschnitt mit Knopf, Zeile „Sicherheit“.
 * Seit 25.12.2026 gestaltet wie die Startseite der Community (Wunsch Eigentümer): größeres Foto, erste Karte darüber, runde Karten.
 */
import { type ReactNode } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade } from './Fade';
import { Bell, Icon, T, softShadow } from './ui';
import { HomeMenu } from './HomeMenu';
import { Logo } from './Start';
import { C, easy, live, paint } from '@/lib/theme';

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
export function HomeHero({ greeting, title, sub, role }: { greeting?: string; title: string; sub: string; role: 'customer' | 'driver' }) {
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions();
  const head = HEAD[role];
  return (
    <View>
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: paint('#F5F7FD') }}>
        <HomeMenu role={role} />
        <View style={{ flex: 1, alignItems: 'center' }}><Logo height={32} /></View>
        <Bell />
      </View>
      <View style={{ height: Math.min(252, Math.max(216, width * 0.55)), overflow: 'hidden', justifyContent: 'flex-end' }}>
        {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
        <View style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
          <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
        </View>
        <Fade to="bottom" stops={[[0, DARK, 0.05], [0.35, DARK, 0.35], [0.6, DARK, 0.62], [1, DARK, 0.82]]} />
        <View style={{ paddingHorizontal: 22, paddingBottom: 14 + LIP }}>
          {greeting ? <T w="semibold" size={16} color="#fff">{greeting}</T> : null}
          <T accessibilityRole="header" w="bold" size={28} color="#fff" style={{ lineHeight: 33, letterSpacing: -0.5 }}>{title}</T>
          <T w="medium" size={15.5} color="#fff" style={{ marginTop: 3 }}>{sub}</T>
        </View>
      </View>
    </View>
  );
}

/** Inhalt unter dem Foto: Die erste Karte ragt über das Bild und muss deshalb einen eigenen Grund haben */
export function HomeSheet({ children, gap = 18 }: { children: ReactNode; gap?: number }) {
  return <View style={{ marginTop: -LIP, paddingHorizontal: 18, gap }}>{children}</View>;
}

/** Ruhiger Abschnitt mit Titel, Text und Knopf. */
export function PromoCard({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 2, paddingVertical: 4 }}>
      <T w="semibold" size={20} color={C.navy}>{title}</T>
      <T size={14.5} color={C.muted}>{text}</T>
      {children ? <View style={{ marginTop: 10 }}>{children}</View> : null}
    </View>
  );
}

/** Zeile „Sicherheit“ – führt zu „Sicherheit & Vertrauen“ in der Hilfe. */
export function TrustCard({ title }: { title: string }) {
  return (
    <Pressable onPress={() => router.push('/help/thema/sicherheit')} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, ...homeCard, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="shield" size={22} color={C.blue} />
      <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{title}</T><T size={13.5} color={C.muted}>Vertrauen. Transparenz. BringMove.</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}
