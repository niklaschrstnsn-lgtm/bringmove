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
import { Avatar, Bell, Icon, T } from './ui';
import { Logo } from './Start';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

// Fotos des Eigentümers (Residenzschloss, 21.12.2026), jeweils Bild + Seitenverhältnis
const HEAD = {
  customer: { image: require('@/assets/images/brand/home-kunde.jpg'), ratio: 1200 / 975 },
  driver: { image: require('@/assets/images/brand/home-kurier.jpg'), ratio: 1120 / 895 },
};
export const HOME_BG = '#fff';
const DARK = '8,16,38'; // sehr dunkles Blau über dem Foto, damit weiße Schrift lesbar ist
const HERO_H = 176;

/** Weiße Kopfzeile (Logo, Glocke/Postfach, Profil), darunter ein schmales Foto vom Residenzschloss mit Begrüßung. */
export function HomeHero({ title, sub, slogan, profile }: { title: string; sub: string; slogan?: string; profile: '/customer/profile' | '/driver/profile' }) {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const head = profile === '/driver/profile' ? HEAD.driver : HEAD.customer;
  return (
    <View>
      <View style={{ paddingTop: insets.top + 8, paddingBottom: 8, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff' }}>
        <Logo height={32} />
        <View style={{ flex: 1 }} />
        <Bell />
        <Pressable accessibilityRole="button" onPress={() => router.push(profile)} hitSlop={4} accessibilityLabel="Profil öffnen"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          {me?.avatarUrl ? <Avatar initials={me.initials} uri={me.avatarUrl} size={32} /> : <Icon name="user" size={24} color={C.navy} />}
        </Pressable>
      </View>
      <View style={{ height: HERO_H, overflow: 'hidden', justifyContent: 'flex-end' }}>
        {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
        <View style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
          <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
        </View>
        <Fade to="bottom" stops={[[0, DARK, 0], [0.35, DARK, 0.3], [0.6, DARK, 0.62], [1, DARK, 0.8]]} />
        <View style={{ paddingHorizontal: 18, paddingBottom: 14 }}>
          <T accessibilityRole="header" w="bold" size={22} color="#fff">{title}</T>
          {slogan ? <T w="semibold" size={16} color="#fff">{slogan}</T> : null}
          <T size={14.5} color="#fff">{sub}</T>
        </View>
      </View>
    </View>
  );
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
