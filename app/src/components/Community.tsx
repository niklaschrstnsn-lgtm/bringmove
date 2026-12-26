/* Bausteine des Bereichs Community nach der Vorlage des Eigentümers (Bild mit sechs Bildschirmen, docs/GRUPPEN.md):
 * mittige Titelzeile, blaue Pillen, Reiter mit Strich, runde Knöpfe. Seit 25.12.2026 sieht die ganze App so aus (lib/theme.ts, ui.tsx), außer Start und Anmeldung (lib/look.ts). */
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Icon, Glyph, type ArtName, type IconName } from './Icon';
import { Sheet, T } from './ui';
import { C, easy, live, paint, shadow } from '@/lib/theme';
import { ALL_PLACES, PLACES, setPlace, usePlace } from '@/lib/groups';

/** Farben aus der Vorlage gemessen */
export const CO = live(() => ({ blue: easy.on ? '#0A4AE8' : C.blue, fill: easy.on ? '#0A4AE8' : C.fill, pill: easy.on ? '#E9ECF6' : C.pill, tint: easy.on ? '#E4ECFC' : C.soft, bubble: paint('#E9ECF5'), edge: easy.on ? '#E3E8F2' : C.line }));
export const goBack = (fallback: string) => () => (router.canGoBack() ? router.back() : router.replace(fallback as any));

/** Titelzeile: Zurück links, Titel mittig, höchstens ein Knopf rechts */
export function CHead({ title, onBack, right, arrow }: { title: string; onBack?: () => void; right?: ReactNode; /** Pfeil statt Winkel (Gruppenseite) */ arrow?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 8, backgroundColor: C.card }}>
    <View style={{ width: 52 }}>{onBack && <HeadButton icon={arrow ? 'back' : 'left'} label="Zurück" onPress={onBack} />}</View>
    <T accessibilityRole="header" w="semibold" size={19} color={C.navy} center numberOfLines={1} style={{ flex: 1 }}>{title}</T>
    <View style={{ width: 52, alignItems: 'flex-end' }}>{right}</View>
  </View>;
}
export const HeadButton = ({ icon, label, onPress }: { icon: IconName | ArtName; label: string; onPress: () => void }) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
  {icon === 'more' ? <Glyph name="more" size={24} color={C.navy} /> : <Icon name={icon as IconName} size={icon === 'left' ? 28 : 25} color={C.navy} strokeWidth={2.2} />}</Pressable>;

/** Auswahl als Pillen, die gewählte blau gefüllt. fill = Reihe füllt die Breite */
export function Pills<V extends string>({ options, value, onChange, fill }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; fill?: boolean }) {
  const row = options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} accessibilityLabel={o.label} style={{ minHeight: 40, borderRadius: 14, paddingHorizontal: fill ? 13 : 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? CO.fill : CO.pill, ...(fill ? { flexGrow: 1 } : {}) }}>
      <T w={on ? 'semibold' : 'medium'} size={fill ? 14 : 14.5} color={on ? '#fff' : C.navy} numberOfLines={1}>{o.label}</T></Pressable>; });
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, ...(fill ? { minWidth: '100%' as const } : {}) }}>{row}</ScrollView>;
}
/** Reiter mit blauem Strich */
export function LineTabs<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: CO.edge }}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <T w={on ? 'semibold' : 'medium'} size={15} color={on ? CO.blue : C.navySoft}>{o.label}</T>{on && <View style={{ position: 'absolute', bottom: -1, height: 3.5, left: '14%', right: '14%', borderRadius: 2, backgroundColor: CO.fill }} />}</Pressable>; })}</View>;
}
/** Knopf des Bereichs: voll blau, hellblau oder klein */
export function CButton({ label, icon, onPress, tone = 'blue', small, disabled, loading, a11y, style }: { label: string; icon?: IconName | ArtName; onPress: () => void; tone?: 'blue' | 'tint'; small?: boolean; disabled?: boolean; loading?: boolean; a11y?: string; style?: StyleProp<ViewStyle> }) {
  const off = disabled || loading, color = tone === 'blue' ? '#fff' : CO.blue;
  return <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={a11y ?? label} accessibilityState={{ disabled: !!off }}
    style={({ pressed }) => [{ minHeight: small ? 42 : tone === 'tint' ? 46 : 52, borderRadius: small ? 13 : 16, paddingHorizontal: small ? 16 : 18, flexDirection: 'row', gap: small ? 7 : 10, alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? paint('#AFC0EE') : tone === 'blue' ? CO.fill : CO.tint, opacity: pressed ? 0.8 : 1 }, style]}>
    {loading ? <ActivityIndicator color={color} /> : icon ? <Glyph name={icon} size={small ? 18 : 19} color={color} /> : null}<T w="semibold" size={small ? 15 : 16} color={color}>{label}</T></Pressable>;
}
/** Rote Zahl */
export const Count = ({ n }: { n: number }) => <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: paint('#E0141E'), alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={12} color="#fff" style={{ lineHeight: 15 }}>{n > 99 ? '99+' : n}</T></View>;
export const card = live(() => ({ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: CO.edge, ...shadow, shadowOpacity: 0.06 }));

/** Liste von Orten zum Antippen */
export function PlaceList({ value, options, onPick }: { value: string; options: { value: string; label: string }[]; onPick: (v: string) => void }) {
  return <View>{options.map((o, i) => <Pressable key={o.value} onPress={() => onPick(o.value)} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} accessibilityLabel={o.label} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, borderTopWidth: i ? 1 : 0, borderTopColor: CO.edge }}>
    <T size={16} w={o.value === value ? 'semibold' : 'regular'} color={o.value === value ? CO.blue : C.ink} style={{ flex: 1 }}>{o.label}</T>{o.value === value && <Icon name="check" size={20} color={CO.blue} />}</Pressable>)}</View>;
}
/** „Darmstadt und Umgebung“: Ort wählen, gilt für die Beiträge und die Reihenfolge der Gruppen */
export function PlacePicker({ style }: { style?: StyleProp<ViewStyle> }) {
  const place = usePlace(), [open, setOpen] = useState(false);
  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Ort: ${place || ALL_PLACES}`} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 18, borderRadius: 27, backgroundColor: C.float }, style]}>
      <Glyph name="pin" size={22} color={CO.blue} /><T w="medium" size={16} color={C.navy} style={{ flex: 1 }} numberOfLines={1}>{place || ALL_PLACES}</T><Icon name="down" size={22} color={C.navy} strokeWidth={2.4} /></Pressable>
    <Sheet visible={open} onClose={() => setOpen(false)} title="Ort wählen"><PlaceList value={place} options={[{ value: '', label: ALL_PLACES }, ...PLACES.map(p => ({ value: p, label: p === 'Darmstadt' ? 'Ganz Darmstadt' : p }))]} onPick={p => { setPlace(p); setOpen(false); }} /></Sheet>
  </>;
}
