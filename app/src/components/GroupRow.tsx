/* Eine Gruppe in der Liste (groß, mit Beschreibung) und auf der Startseite der Community (klein, rundes Bild) */
import { Image, Pressable, View, type GestureResponderEvent } from 'react-native';
import { openFrom } from '@/components/Grow';
import { T } from '@/components/ui';
import { Glyph, Icon } from '@/components/Icon';
import { CO, card } from '@/components/Community';
import { C } from '@/lib/theme';
import { coverOf, memberText, type Group } from '@/lib/groups';

const open = (g: Group) => (e: GestureResponderEvent) => openFrom(e, `/groups/${g.id}`);
export function GroupRow({ g }: { g: Group }) {
  const state = g.state === 'pending' ? 'Angefragt' : g.waiting ? (g.waiting === 1 ? '1 Anfrage' : `${g.waiting} Anfragen`) : g.state === 'active' ? 'Du bist dabei' : g.join === 'request' ? 'Auf Anfrage' : '';
  return <Pressable onPress={open(g)} accessibilityRole="button" accessibilityLabel={`Gruppe ${g.name}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: CO.edge, opacity: pressed ? 0.6 : 1 })}>
    <View><Image source={coverOf(g)} resizeMode="cover" style={{ width: 92, height: 86, borderRadius: 12, backgroundColor: C.soft2 }} accessibilityElementsHidden importantForAccessibility="no" />
      <View style={{ position: 'absolute', right: -3, bottom: -2, width: 31, height: 31, borderRadius: 16, borderWidth: 2, borderColor: C.card, backgroundColor: CO.fill, alignItems: 'center', justifyContent: 'center' }}><Glyph name="teamFill" size={13} color="#fff" /></View></View>
    <View style={{ flex: 1, gap: 2 }}><T w="semibold" size={16.5} color={C.navy} style={{ lineHeight: 21 }}>{g.name}</T><T size={14} color={C.muted}>{[memberText(g.members), state].filter(Boolean).join(' · ')}</T><T size={14} color={C.navySoft} numberOfLines={2} style={{ lineHeight: 19 }}>{g.about}</T></View>
    <Icon name="right" size={22} color={C.navy} strokeWidth={2.4} />
  </Pressable>;
}
export const GroupCard = ({ g }: { g: Group }) => <Pressable onPress={open(g)} accessibilityRole="button" accessibilityLabel={`${g.name}, beliebte Gruppe`} style={({ pressed }) => [card, { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 16, borderRadius: 14, opacity: pressed ? 0.7 : 1 }]}>
  <Image source={coverOf(g)} resizeMode="cover" style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.soft2 }} accessibilityElementsHidden importantForAccessibility="no" />
  <View style={{ flex: 1 }}><T w="semibold" size={16} color={C.navy}>{g.name}</T><T size={14} color={C.muted}>{memberText(g.members)}</T></View><Icon name="right" size={22} color={C.navy} strokeWidth={2.4} /></Pressable>;
