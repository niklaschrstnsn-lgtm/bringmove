/* Treffer der Suche in ganz BringMove (lib/find.ts), für die Startseite und den KI-Chat */
import { Pressable, View } from 'react-native';
import { Icon, T, Thumb } from './ui';
import type { Hit } from '@/lib/find';
import { C, R } from '@/lib/theme';

export function HitList({ hits, onOpen }: { hits: Hit[]; onOpen: (to: string) => void }) {
  return <>{hits.map(h => <Pressable key={h.key} onPress={() => onOpen(h.to)} accessibilityRole="button" accessibilityLabel={`${h.area}: ${h.title}`} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10, borderRadius: R.card, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, opacity: pressed ? 0.8 : 1 })}>
    <Thumb uri={h.image} size={56} radius={12} />
    <View style={{ flex: 1, gap: 2 }}><T raw w="bold" size={16} color={C.navy} numberOfLines={1}>{h.title}</T><T size={13.5} color={C.muted} numberOfLines={1}>{h.sub}</T><T w="semibold" size={12.5} color={C.blue}>{h.area}</T></View>
    <Icon name="right" size={18} color={C.muted} /></Pressable>)}</>;
}
