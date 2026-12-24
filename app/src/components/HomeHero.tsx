/**
 * Bausteine der Startseiten (Kunde und Kurier) nach den Entwürfen des Eigentümers vom 21.12.2026:
 * Kopfzeile, schmales Foto vom Residenzschloss, Abschnitt mit Knopf, Zeile „Sicherheit“.
 * Seit 23.12.2026 ruhige Gestaltung (Vorlage des Eigentümers): keine Illustrationen, keine schwebenden Karten.
 */
import { type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade } from './Fade';
import { Bell, Icon, T } from './ui';
import { HomeMenu } from './HomeMenu';
import { Logo } from './Start';
import { BLUR, C, GLASS, PAGE } from '@/lib/theme';

// Fotos des Eigentümers (Residenzschloss, 21.12.2026), jeweils Bild + Seitenverhältnis
const HEAD = {
  customer: { image: require('@/assets/images/brand/home-kunde.jpg'), ratio: 1200 / 975 },
  driver: { image: require('@/assets/images/brand/home-kurier.jpg'), ratio: 1120 / 895 },
};
export const HOME_BG = PAGE;
const SHADE = '8,16,38'; // sehr dunkles Blau über dem Foto, damit weiße Schrift lesbar ist
const HERO_H = 196;
const LIP = 22; // so weit ragt die weiße Fläche über das Foto

/** Kopf wie in den Vorlagen: Menü links, Logo mittig, Glocke rechts; darunter ein schmales Foto mit Text und die weiße Fläche (HomeSheet), die es leicht überlappt. */
export function HomeHero({ greeting, title, sub, role }: { greeting?: string; title: string; sub: string; role: 'customer' | 'driver' }) {
  const insets = useSafeAreaInsets();
  const head = HEAD[role];
  return (
    <View>
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: PAGE }}>
        <HomeMenu role={role} />
        <View style={{ flex: 1, alignItems: 'center' }}><Logo height={32} /></View>
        <Bell />
      </View>
      <View style={{ height: HERO_H, overflow: 'hidden', justifyContent: 'flex-end' }}>
        {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
        <View style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
          <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
        </View>
        <Fade to="bottom" stops={[[0, SHADE, 0.05], [0.35, SHADE, 0.35], [0.6, SHADE, 0.62], [1, SHADE, 0.82]]} />
        <View style={{ paddingHorizontal: 20, paddingBottom: 14 + LIP }}>
          {greeting ? <T w="medium" size={14.5} color="#fff">{greeting}</T> : null}
          <T accessibilityRole="header" w="bold" size={22} color="#fff" style={{ lineHeight: 27 }}>{title}</T>
          <T size={14.5} color="#fff" style={{ marginTop: 2 }}>{sub}</T>
        </View>
      </View>
    </View>
  );
}

/** Weiße Fläche unter dem Foto, oben leicht gerundet */
export function HomeSheet({ children, gap = 18 }: { children: ReactNode; gap?: number }) {
  return <View style={{ marginTop: -LIP, paddingTop: 18, paddingHorizontal: 18, gap, paddingBottom: GLASS ? 96 : 0, backgroundColor: C.white, ...BLUR, borderTopLeftRadius: LIP, borderTopRightRadius: LIP }}>{children}</View>;
}

/** Ruhiger Abschnitt mit Titel, Text und Knopf. */
export function PromoCard({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 2, paddingVertical: 4 }}>
      <T w="bold" size={17} color={C.navy}>{title}</T>
      <T size={14.5} color={C.muted}>{text}</T>
      {children ? <View style={{ marginTop: 10 }}>{children}</View> : null}
    </View>
  );
}

/** Zeile „Sicherheit“ – führt zu „Sicherheit & Vertrauen“ in der Hilfe. */
export function TrustCard({ title }: { title: string }) {
  return (
    <Pressable onPress={() => router.push('/help/thema/sicherheit')} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="shield" size={22} color={C.blue} />
      <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{title}</T><T size={13.5} color={C.muted}>Vertrauen. Transparenz. BringMove.</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}
