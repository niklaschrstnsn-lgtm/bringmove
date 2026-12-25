/* Bausteine der Ansicht „Einfach & groß“ nach der Vorlage des Eigentümers (24.12.2026). In dieser Ansicht sagen wir „Sie“. */
import { useState, type ReactNode } from 'react';
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Glyph, Icon, IconFill, type IconName } from './Icon';
import { Sheet, T } from './ui';
import { C, R } from '@/lib/theme';

export const PHOTO = {
  alltag: require('@/assets/images/senior/alltag.jpg'), laeden: require('@/assets/images/senior/laeden.jpg'), transport: require('@/assets/images/senior/transport.jpg'),
  einkauf: require('@/assets/images/senior/einkauf.jpg'), garten: require('@/assets/images/senior/garten.jpg'), haushalt: require('@/assets/images/senior/haushalt.jpg'), abholung: require('@/assets/images/senior/abholung.jpg'), wunsch: require('@/assets/images/senior/wunsch.jpg'),
  blumen: require('@/assets/images/senior/blumen.jpg'), lebensmittel: require('@/assets/images/senior/lebensmittel.jpg'), haus: require('@/assets/images/senior/haus.jpg'), wohnen: require('@/assets/images/senior/wohnen.jpg'),
};
const card = () => ({ backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' as const });

/** Kopf der Unterseiten: Zurück links, Titel mittig, Haus rechts */
export function EasyHead({ title, onBack, onHome }: { title: string; onBack?: () => void; onHome?: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.page }}>
    <Pressable onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace('/customer'))} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={28} color={C.navy} /></Pressable>
    <T accessibilityRole="header" w="bold" size={20} color={C.navy} center style={{ flex: 1 }}>{title}</T>
    <Pressable onPress={onHome ?? (() => router.navigate('/customer'))} accessibilityRole="button" accessibilityLabel="Zum Start" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Glyph name="home" size={27} color={C.navy} /></Pressable>
  </View>;
}
export const Round = ({ icon, size = 54 }: { icon: IconName; size?: number }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={size * 0.54} color="#fff" strokeWidth={2.2} /></View>;
/** Foto, das seinen Platz füllt, ohne selbst Höhe zu verlangen */
export const Fill = ({ photo, width, dim }: { photo: ImageSourcePropType; width: `${number}%`; dim?: boolean }) => <View style={{ width, alignSelf: 'stretch' }}><Image source={photo} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%', opacity: dim ? 0.65 : 1 }} accessibilityElementsHidden importantForAccessibility="no" /></View>;
const Bald = () => <View style={{ alignSelf: 'flex-start', backgroundColor: C.soft, borderRadius: R.chip, paddingHorizontal: 10, paddingVertical: 2 }}><T w="semibold" size={13} color={C.green}>Kommt bald</T></View>;

/** Große Karte auf dem Start: Symbol, Titel, Foto mit Pfeil */
export function EasyCard({ icon, title, photo, onPress }: { icon: IconName; title: string; photo: ImageSourcePropType; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title.replace('\n', ' ')} style={({ pressed }) => [card(), { flexDirection: 'row', alignItems: 'center', minHeight: 108, opacity: pressed ? 0.8 : 1 }]}>
    <View style={{ paddingLeft: 14, paddingRight: 12 }}><Round icon={icon} /></View>
    <T w="bold" size={18.5} color={C.navy} style={{ flex: 1 }}>{title}</T>
    <View style={{ width: '33%', alignSelf: 'stretch' }}><Image source={photo} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} accessibilityElementsHidden importantForAccessibility="no" />
      <View style={{ position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center' }}><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="right" size={22} color={C.navy} strokeWidth={2.4} /></View></View></View>
  </Pressable>;
}
/** Zeile mit Foto links und Pfeil; ohne onPress: „Kommt bald“, nicht antippbar */
export function PhotoRow({ title, photo, onPress }: { title: string; photo: ImageSourcePropType; onPress?: () => void }) {
  const body = <><Fill photo={photo} width="36%" dim={!onPress} />
    <View style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}><T w="bold" size={18.5} color={C.navy}>{title}</T>{!onPress && <Bald />}</View>
    {onPress && <View style={{ paddingRight: 14 }}><Icon name="right" size={26} color={C.navy} strokeWidth={2.4} /></View>}</>;
  const box = [card(), { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 104 }];
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [...box, pressed && { opacity: 0.8 }]}>{body}</Pressable>
    : <View accessibilityLabel={`${title} – kommt bald`} style={box}>{body}</View>;
}
/** Noch nicht verfügbar: klein und ohne Foto, damit das Verfügbare oben steht */
export const SoonList = ({ titles }: { titles: string[] }) => <View style={{ gap: 4, marginTop: 6 }}><T accessibilityRole="header" w="bold" size={17} color={C.navy}>Kommt bald</T>{titles.map(t => <View key={t} accessibilityLabel={`${t} – kommt bald`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 }}><Icon name="clock" size={20} color={C.muted} /><T size={15.5} color={C.muted}>{t}</T></View>)}</View>;
/** Grüner Knopf „Ansehen“ */
export const ViewBtn = ({ label = 'Ansehen', a11y, onPress }: { label?: string; a11y?: string; onPress: () => void }) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? label}
  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 50, paddingHorizontal: 20, borderRadius: 25, backgroundColor: C.green, opacity: pressed ? 0.85 : 1 })}><T w="bold" size={16.5} color="#fff">{label}</T><Icon name="right" size={20} color="#fff" strokeWidth={2.6} /></Pressable>;
/** Geschäfte: breites Foto, Symbol, Name, Knopf */
export function BannerCard({ icon, title, sub, photo, action }: { icon: IconName; title: string; sub?: string; photo: ImageSourcePropType; action?: ReactNode }) {
  return <View style={card()}><Image source={photo} resizeMode="cover" style={{ width: '100%', height: 142 }} accessibilityElementsHidden importantForAccessibility="no" />
    <View style={{ flexDirection: 'row', gap: 14, padding: 14 }}><Round icon={icon} size={50} /><View style={{ flex: 1, gap: 8 }}><View><T w="bold" size={18} color={C.navy}>{title}</T>{sub ? <T size={14.5} color={C.muted}>{sub}</T> : null}</View>{action ?? <Bald />}</View></View></View>;
}
export const MintNote = ({ title, text }: { title: string; text: string }) => <View style={{ flexDirection: 'row', gap: 12, padding: 16, borderRadius: R.card, backgroundColor: C.soft }}><IconFill name="info" size={28} color={C.green} />
  <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17} color={C.navy}>{title}</T><T size={15}>{text}</T></View></View>;
/** Auswahl mit Symbol links (Datum, Uhrzeit); öffnet eine große Liste */
export function BigPick<V extends string>({ icon, label, value, options, onChange, line }: { icon: IconName; label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; line?: boolean }) {
  const [open, setOpen] = useState(false), cur = options.find(o => o.value === value);
  return <View style={{ flexDirection: 'row', gap: 14 }}>
    <View style={{ width: 48, alignItems: 'center' }}><Icon name={icon} size={44} color={C.green} />{line && <View style={{ flex: 1, width: 2, marginTop: 6, marginBottom: -8, backgroundColor: C.stepLine }} />}</View>
    <View style={{ flex: 1, gap: 6 }}><T w="bold" size={17} color={C.navy}>{label}</T>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${cur?.label ?? 'bitte wählen'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 16, borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: '#fff' }}>
        <T w="medium" size={16.5} color={C.navy} style={{ flex: 1 }}>{cur?.label ?? 'Bitte wählen'}</T><Icon name="down" size={24} color={C.navy} /></Pressable></View>
    <Sheet visible={open} onClose={() => setOpen(false)} title={label}>{options.map((o, i) => <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: o.value === value }}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 58, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}><T w={o.value === value ? 'bold' : 'medium'} size={17} color={C.navy} style={{ flex: 1 }}>{o.label}</T>{o.value === value && <Icon name="check" size={26} color={C.green} strokeWidth={2.6} />}</Pressable>)}</Sheet>
  </View>;
}
export const Robot = ({ size = 72 }: { size?: number }) => <Svg width={size} height={size} viewBox="0 0 72 72" accessibilityElementsHidden>
  <Path d="M36 7v9" stroke={C.blue} strokeWidth={3.5} strokeLinecap="round" /><Circle cx="36" cy="6" r="4" fill={C.green} />
  <Rect x="3" y="30" width="9" height="17" rx="4.5" fill={C.blue} /><Rect x="60" y="30" width="9" height="17" rx="4.5" fill={C.blue} />
  <Rect x="9" y="15" width="54" height="45" rx="19" fill={C.blue} /><Rect x="16" y="23" width="40" height="29" rx="13" fill="#fff" />
  <Circle cx="27.5" cy="35" r="3.6" fill={C.blue} /><Circle cx="44.500" cy="35" r="3.6" fill={C.blue} /><Path d="M29 42.500c4 4.500 10 4.500 14 0" stroke={C.blue} strokeWidth={3} strokeLinecap="round" fill="none" /><Path d="M25 62h22l4 8H21z" fill={C.green} /></Svg>;
