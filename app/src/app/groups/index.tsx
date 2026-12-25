/* Gruppen: eigene zuerst, darunter Orte und Hochschulen */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Empty, HeaderSub, Loading, Screen, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { GroupGate } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { memberText, type Group } from '@/lib/groups';

function GroupRow({ g, first }: { g: Group; first: boolean }) {
  const state = g.state === 'pending' ? 'Angefragt' : g.waiting ? (g.waiting === 1 ? '1 Anfrage' : `${g.waiting} Anfragen`) : '';
  return <Pressable onPress={() => router.push(`/groups/${g.id}` as any)} accessibilityRole="button" accessibilityLabel={`Gruppe ${g.name}`}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
    <Icon name={g.kind === 'campus' ? 'book' : 'pin'} size={22} color={C.blue} />
    <View style={{ flex: 1 }}><T w="semibold" size={16} color={C.navy}>{g.name}</T><T size={14} color={C.muted}>{memberText(g.members)}{g.join === 'request' && !g.state ? ' · Beitritt auf Anfrage' : ''}</T></View>
    {!!state && <T w="medium" size={14} color={g.waiting ? C.blue : C.muted}>{state}</T>}<Icon name="right" size={18} color={C.navySoft} />
  </Pressable>;
}
function Part({ title, list }: { title: string; list: Group[] }) {
  return list.length ? <View><T w="bold" size={17} color={C.navy}>{title}</T>{list.map((g, i) => <GroupRow key={g.id} g={g} first={!i} />)}</View> : null;
}
function Groups() {
  const q = useQuery({ queryKey: ['groups'], queryFn: () => get<{ groups: Group[] }>('/groups') });
  const all = q.data?.groups ?? [], mine = all.filter(g => g.state), rest = all.filter(g => !g.state);
  return <Screen header={<HeaderSub title="Gruppen" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching} gap={22}>
    <T size={15} color={C.muted}>Leute aus deinem Ort oder von deiner Hochschule: zusammen transportieren, beim Umzug helfen, Fahrten teilen.</T>
    {!q.data ? (q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />) : <>
      <Part title="Meine Gruppen" list={mine} /><Part title="Orte" list={rest.filter(g => g.kind === 'place')} /><Part title="Hochschulen" list={rest.filter(g => g.kind === 'campus')} />
    </>}
  </Screen>;
}
export default function GroupsPage() { return <GroupGate><Groups /></GroupGate>; }
