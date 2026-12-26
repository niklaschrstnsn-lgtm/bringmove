/**
 * Gemeinsame Teile der drei Startseiten (Kunde, Kurier, Geschäft), Vorschlag A, Wunsch Eigentümer 26.12.2026.
 * Überall dieselbe Reihenfolge: Kopf mit Foto, das Wichtigste, vier Kacheln, was gerade ansteht, Neues und Zahlen.
 * Nur Aufgaben, die sofort dran sind (`Task`), stehen vor den Kacheln.
 */
import { type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { homeCard } from './HomeHero';
import { Glyph, Icon, type IconName } from './Icon';
import { T } from './ui';
import { C, paint } from '@/lib/theme';

export type HomeTile = { icon: IconName; label: string; /** Vorlesetext, muss den sichtbaren Text enthalten */ name?: string; onPress: () => void; count?: number };
/** Vier Kacheln nebeneinander, auf sehr schmalen Handys zwei mal zwei */
export function HomeTiles({ items }: { items: HomeTile[] }) {
  const slim = useWindowDimensions().width < 360, rows = slim ? [items.slice(0, 2), items.slice(2)] : [items];
  return <View style={{ gap: 9 }}>{rows.map((row, i) => <View key={i} style={{ flexDirection: 'row', gap: 9 }}>{row.map(k => (
    <Pressable key={k.label} onPress={k.onPress} accessibilityRole="button" accessibilityLabel={`${k.name ?? k.label}${k.count ? `, ${k.count}` : ''}`}
      style={({ pressed }) => ({ ...homeCard, flex: 1, minWidth: 0, minHeight: 98, alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 8, paddingHorizontal: 3, backgroundColor: pressed ? C.soft2 : C.card })}>
      <Glyph name={k.icon} size={30} color={C.blue} />
      <View style={{ minHeight: 32, justifyContent: 'center' }}><T w="medium" size={12.5} color={C.navy} center style={{ lineHeight: 16 }}>{k.label}</T></View>
      {!!k.count && <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.redFill, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={12} color="#fff" style={{ lineHeight: 16 }}>{k.count}</T></View>}
    </Pressable>))}</View>)}</View>;
}

export function HomeHead({ title, action, name, onAction }: { title: string; action?: string; name?: string; onAction?: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}><T w="semibold" size={20} color={C.navy} accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</T>
    {!!action && <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={name ?? action} hitSlop={10}><T w="semibold" size={15} color={C.blue}>{action}</T></Pressable>}</View>;
}

/** Was gerade ansteht: laufende Lieferung, nächste Abholung, neue Reservierungen */
export function HomeNow({ icon, kicker, title, text, action, name, warm, onPress }: { icon: IconName; kicker: string; title: string; text?: string; action: string; name?: string; /** wartet auf eine Antwort */ warm?: boolean; onPress: () => void }) {
  const tone = warm ? C.orange : C.blue;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={name ?? `${kicker}: ${title}. ${action}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: warm ? C.orangeBg : paint('#EAF0FD'), opacity: pressed ? 0.75 : 1 })}>
    <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={tone} /></View>
    <View style={{ flex: 1, minWidth: 0 }}><T w="semibold" size={13} color={tone}>{kicker}</T><T w="bold" size={16} color={C.navy} numberOfLines={2}>{title}</T>{!!text && <T size={14} color={C.muted}>{text}</T>}</View>
    <View style={{ backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 }}><T w="semibold" size={14.5} color={C.blue}>{action}</T></View>
  </Pressable>;
}

/** Drei Zahlen nebeneinander, nur echte Werte; fehlt einer, steht dort „–“ */
export function HomeNumbers({ items }: { items: { value: ReactNode; text: string; label: string }[] }) {
  return <View style={{ ...homeCard, flexDirection: 'row', paddingVertical: 13 }}>{items.map((n, i) => (
    <View key={n.label} accessible accessibilityLabel={`${n.label}: ${n.text}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
      {typeof n.value === 'string' ? <T w="bold" size={20} color={C.navy}>{n.value}</T> : n.value}
      <T size={13} color={C.muted} center style={{ lineHeight: 16 }}>{n.label}</T>
    </View>))}</View>;
}

/** Ruhige Liste mit weiteren Wegen */
export function HomeRows({ rows }: { rows: { icon: IconName; label: string; text?: string; onPress: () => void }[] }) {
  return <View style={{ ...homeCard, overflow: 'hidden' }}>{rows.map((r, i) => (
    <Pressable key={r.label} onPress={r.onPress} accessibilityRole="button" accessibilityLabel={r.label} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }, pressed && { backgroundColor: C.soft2 }]}>
      <Icon name={r.icon} size={20} color={C.blue} /><View style={{ flex: 1 }}><T w="medium" size={15} color={C.navy}>{r.label}</T>{!!r.text && <T size={13.5} color={C.muted}>{r.text}</T>}</View><Icon name="right" size={18} color={C.navySoft} />
    </Pressable>))}</View>;
}
