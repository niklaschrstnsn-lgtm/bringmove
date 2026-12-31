/* Chat wie in iMessage (Vorlage des Eigentümers 31.12.2026): runder Zurück-Knopf, Bild mittig mit Namensschild, volle Blasen mit Zipfel, Eingabe als Pille.
 * Genutzt von app/chat/[thread].tsx und customer/ki.tsx. */
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Icon, MAX_W, Photo, T } from '@/components/ui';
import { C, paint, shadow } from '@/lib/theme';

export const mineColor = () => C.bubble || C.fill;
export const otherColor = () => paint('#E9E9EB');

export const FloatButton = ({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.7 : 1 }, shadow]}>{children}</Pressable>;

/** Kopf: Bild oder Anfangsbuchstabe, darunter das Namensschild. onName öffnet, worum es geht */
export function ChatHead({ name, sub, avatarUrl, face, onName, nameLabel, right, fallback = '/' }: { name: string; sub?: string; avatarUrl?: string | null; face?: ReactNode; onName?: () => void; nameLabel?: string; right?: ReactNode; fallback?: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
    <View style={{ width: 46 }}><FloatButton label="Zurück" onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as any))}><Icon name="left" size={26} color={C.navy} strokeWidth={2.4} /></FloatButton></View>
    <View style={{ flex: 1, alignItems: 'center' }}>
      {face ?? (avatarUrl ? <Photo source={{ uri: avatarUrl }} style={{ width: 58, height: 58, borderRadius: 29 }} /> : <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8C9AC4' }}><T raw w="bold" size={26} color="#fff">{name.trim().charAt(0).toUpperCase()}</T></View>)}
      <Pressable disabled={!onName} onPress={onName} accessibilityRole={onName ? 'button' : 'header'} accessibilityLabel={onName ? nameLabel : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: -6, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
        <T w="bold" size={14.5} color={C.navy} numberOfLines={1} style={{ flexShrink: 1 }}>{name}</T>{!!onName && <Icon name="right" size={14} color={C.muted} />}</Pressable>
      {!!sub && <T size={12.5} color={C.muted} center numberOfLines={1}>{sub}</T>}
    </View>
    <View style={{ width: 46, alignItems: 'flex-end' }}>{right}</View>
  </View>;
}

/** Eine Blase. tail = Zipfel (nur an der letzten einer Folge) */
export function Bubble({ mine, tail = true, children, pad = true }: { mine?: boolean; tail?: boolean; children: ReactNode; pad?: boolean }) {
  const color = mine ? mineColor() : otherColor();
  return <View style={{ maxWidth: '78%', alignSelf: mine ? 'flex-end' : 'flex-start' }}>
    {tail && <Svg width={16} height={16} viewBox="0 0 16 16" style={{ position: 'absolute', bottom: 0, ...(mine ? { right: -5 } : { left: -5, transform: [{ scaleX: -1 }] }) }}><Path d="M0 0 L11 0 C11 8 12 12 16 15.5 C10 17 4 15 0 11 Z" fill={color} /></Svg>}
    <View style={{ backgroundColor: color, borderRadius: 20, paddingHorizontal: pad ? 14 : 5, paddingVertical: pad ? 8 : 5 }}>{children}</View>
  </View>;
}

/** Nur ein bis drei Smileys: groß und ohne Blase */
export const onlyEmoji = (text: string) => { try { return /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(text.trim()); } catch { return false; } };
