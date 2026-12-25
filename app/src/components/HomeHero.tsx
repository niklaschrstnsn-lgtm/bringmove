/**
 * Bausteine der Startseiten (Kunde und Kurier) nach den Entwürfen des Eigentümers vom 21.12.2026:
 * Kopfzeile, schmales Foto vom Residenzschloss, Abschnitt mit Knopf, Zeile „Sicherheit“.
 * Seit 23.12.2026 ruhige Gestaltung (Vorlage des Eigentümers): keine Illustrationen, keine schwebenden Karten.
 */
import { type ReactNode } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fade } from './Fade';
import { Bell, Icon, T } from './ui';
import { HomeMenu } from './HomeMenu';
import { Logo } from './Start';
import { C } from '@/lib/theme';
import { DESK_W, useDesk } from '@/lib/desk';

// Fotos des Eigentümers (Residenzschloss, 21.12.2026), jeweils Bild + Seitenverhältnis
const DESK_H = 300;
const HEAD = {
  customer: { image: require('@/assets/images/brand/home-kunde.jpg'), ratio: 1200 / 975 },
  driver: { image: require('@/assets/images/brand/home-kurier.jpg'), ratio: 1120 / 895 },
};
export const HOME_BG = '#fff';
const DARK = '8,16,38'; // sehr dunkles Blau über dem Foto, damit weiße Schrift lesbar ist
const HERO_H = 196;
const LIP = 16; // so weit ragt die weiße Fläche über das Foto

/** Kopf wie in den Vorlagen: Menü links, Logo mittig, Glocke rechts; darunter ein schmales Foto mit Text und die weiße Fläche (HomeSheet), die es leicht überlappt. */
export function HomeHero({ greeting, title, sub, role }: { greeting?: string; title: string; sub: string; role: 'customer' | 'driver' }) {
  const insets = useSafeAreaInsets(), desk = useDesk();
  const head = HEAD[role], { width } = useWindowDimensions();
  // Am Computer ist nur ein Streifen des Bildes zu sehen: so verschieben, dass er am Dach des Schlosses beginnt (Kurier mit Kopf im Bild)
  const shift = desk ? Math.max(0, (width / head.ratio) * (role === 'driver' ? 0.5 : 0.4) - DESK_H) : 0;
  return (
    <View>
      {!desk && <View style={{ paddingTop: insets.top + 6, paddingBottom: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff' }}>
        <HomeMenu role={role} />
        <View style={{ flex: 1, alignItems: 'center' }}><Logo height={32} /></View>
        <Bell />
      </View>}
      <View style={{ height: desk ? DESK_H : HERO_H, overflow: 'hidden', justifyContent: 'flex-end' }}>
        {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
        <View style={{ position: 'absolute', left: 0, bottom: -shift, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
          <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
        </View>
        <Fade to="bottom" stops={[[0, DARK, 0.05], [0.35, DARK, 0.35], [0.6, DARK, 0.62], [1, DARK, 0.82]]} />
        <View style={[{ paddingHorizontal: 20, paddingBottom: 14 + LIP }, desk && { width: '100%', maxWidth: DESK_W, alignSelf: 'center', paddingBottom: 32 }]}>
          {greeting ? <T w="medium" size={14.5} color="#fff">{greeting}</T> : null}
          <T accessibilityRole="header" w="bold" size={desk ? 34 : 22} color="#fff" style={{ lineHeight: desk ? 42 : 27 }}>{desk ? title.replace('\n', ' ') : title}</T>
          <T size={14.5} color="#fff" style={{ marginTop: 2 }}>{sub}</T>
        </View>
      </View>
    </View>
  );
}

/** Weiße Fläche unter dem Foto, oben leicht gerundet */
export function HomeSheet({ children, gap = 18 }: { children: ReactNode; gap?: number }) {
  if (useDesk()) return <View style={{ width: '100%', maxWidth: DESK_W, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 32, paddingBottom: 24, gap }}>{children}</View>;
  return <View style={{ marginTop: -LIP, paddingTop: 18, paddingHorizontal: 18, gap, backgroundColor: '#fff', borderTopLeftRadius: LIP, borderTopRightRadius: LIP }}>{children}</View>;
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
