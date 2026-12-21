/**
 * Bausteine der Startseiten (Kunde und Kurier) nach den Entwürfen des Eigentümers vom 21.12.2026:
 * Kopf mit Foto vom Residenzschloss, schwebende Karte, Karte mit Illustration, Karte „Sicherheit“.
 */
import { type ReactNode } from 'react';
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Bell, Icon, T } from './ui';
import { Logo } from './Start';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

// Fotos des Eigentümers (Residenzschloss, 21.12.2026), jeweils Bild + Seitenverhältnis
const HEAD = {
  customer: { image: require('@/assets/images/brand/home-kunde.jpg'), ratio: 1200 / 975 },
  driver: { image: require('@/assets/images/brand/home-kurier.jpg'), ratio: 1120 / 895 },
};
export const CARD_KUNDE = require('@/assets/images/brand/card-kunde.png');
export const CARD_KURIER = require('@/assets/images/brand/card-kurier.png');
export const HOME_BG = '#F6F9FF';
export const HOME_SHADOW = { shadowColor: '#0A1E5C', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 } as const;
const HERO_H = 318;

/** Kopf mit Bild: Logo, Glocke/Postfach und Profilbild, darunter Begrüßung. Der Inhalt darunter schiebt sich 40 px darüber. */
export function HomeHero({ title, sub, profile }: { title: string; sub: string; profile: '/customer/profile' | '/driver/profile' }) {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const head = profile === '/driver/profile' ? HEAD.driver : HEAD.customer;
  return (
    <View style={{ height: HERO_H + insets.top, overflow: 'hidden' }}>
      {/* unten ausgerichtet: Schloss bzw. Kurier bleiben auch auf breiten Bildschirmen sichtbar */}
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', aspectRatio: head.ratio, minHeight: '100%' }}>
        <Image source={head.image} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityLabel="Residenzschloss Darmstadt" />
      </View>
      <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
        <Defs>
          <LinearGradient id="homeTop" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.4" /><Stop offset="0.5" stopColor="#fff" stopOpacity="0.25" /><Stop offset="0.7" stopColor="#fff" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="homeEnd" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.84" stopColor={HOME_BG} stopOpacity="0" /><Stop offset="1" stopColor={HOME_BG} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#homeTop)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#homeEnd)" />
      </Svg>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Logo height={38} />
          <View style={{ flex: 1 }} />
          <View style={{ borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.9)' }}><Bell /></View>
          <Pressable accessibilityRole="button" onPress={() => router.push(profile)} hitSlop={4} accessibilityLabel="Profil öffnen"
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            {me?.avatarUrl ? <Avatar initials={me.initials} uri={me.avatarUrl} size={40} /> : <Icon name="user" size={24} color={C.navy} />}
          </Pressable>
        </View>
        <T accessibilityRole="header" w="extrabold" size={33} color={C.navy} style={{ marginTop: 20, lineHeight: 39, letterSpacing: -0.6 }}>{title}</T>
        <T w="medium" size={18} color={C.navy} style={{ marginTop: 4, lineHeight: 25, maxWidth: 270 }}>{sub}</T>
      </View>
    </View>
  );
}

/** Hellblaue Karte mit Illustration, Titel, Text und Knopf. */
export function PromoCard({ image, ratio, title, text, children }: { image: ImageSourcePropType; ratio: number; title: string; text: string; children?: ReactNode }) {
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: '#E9F1FF', paddingBottom: 18 }}>
      {/* Bild im eigenen Rahmen: sonst nimmt das Web die Originalhöhe der Datei */}
      <View style={{ width: '100%', aspectRatio: ratio, marginTop: 6 }}><Image source={image} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} accessible={false} /></View>
      <View style={{ paddingHorizontal: 18, gap: 4, marginTop: 8 }}>
        <T w="extrabold" size={21} color={C.navy} center style={{ letterSpacing: -0.3 }}>{title}</T>
        <T w="medium" size={15} color={C.navySoft} center>{text}</T>
        {children ? <View style={{ marginTop: 12 }}>{children}</View> : null}
      </View>
    </View>
  );
}

/** Karte mit blauem Schild – führt zu „Sicherheit & Vertrauen“ in der Hilfe. */
export function TrustCard({ title }: { title: string }) {
  return (
    <Pressable onPress={() => router.push('/help/thema/sicherheit')} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 22, paddingVertical: 14, paddingLeft: 18, paddingRight: 12, opacity: pressed ? 0.85 : 1 }, HOME_SHADOW]}>
      <Svg width={40} height={46} viewBox="0 0 40 46" accessible={false}>
        <Path d="M20 1 38 7v15c0 12-8 19-18 23C10 41 2 34 2 22V7Z" fill={C.blue} />
        <Path d="m12 23 6 6 11-12" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <View style={{ flex: 1, gap: 1 }}><T w="bold" size={16.5} color={C.navy}>{title}</T><T size={13.5} color={C.muted} style={{ letterSpacing: -0.1 }}>Vertrauen. Transparenz. BringMove.</T></View>
      <Icon name="right" size={22} color={C.navy} />
    </Pressable>
  );
}
