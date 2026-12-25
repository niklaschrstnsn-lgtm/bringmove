/* Gruppen: Suche, Alle / Meine / Städte, Liste mit Titelbild (Vorlage des Eigentümers, 25.12.2026) */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChoiceChips, Empty, Field, HeaderSub, Loading, Screen, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { GroupGate } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { coverOf, matches, memberText, type Group } from '@/lib/groups';

type Tab = 'all' | 'mine' | 'places';
const TABS: { value: Tab; label: string }[] = [{ value: 'all', label: 'Alle Gruppen' }, { value: 'mine', label: 'Meine Gruppen' }, { value: 'places', label: 'Städte' }];
function GroupRow({ g, first }: { g: Group; first: boolean }) {
  const state = g.state === 'pending' ? 'Angefragt' : g.waiting ? (g.waiting === 1 ? '1 Anfrage' : `${g.waiting} Anfragen`) : g.state === 'active' ? 'Du bist dabei' : g.join === 'request' ? 'Beitritt auf Anfrage' : '';
  return <Pressable onPress={() => router.push(`/groups/${g.id}` as any)} accessibilityRole="button" accessibilityLabel={`Gruppe ${g.name}`}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
    <Image source={coverOf(g)} resizeMode="cover" style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: C.soft2 }} accessibilityElementsHidden importantForAccessibility="no" />
    <View style={{ flex: 1, gap: 2 }}><T w="semibold" size={16.5} color={C.navy}>{g.name}</T><T size={14} color={C.muted}>{[memberText(g.members), state].filter(Boolean).join(' · ')}</T><T size={14} numberOfLines={2}>{g.about}</T></View>
    <Icon name="right" size={18} color={C.navySoft} />
  </Pressable>;
}
function Groups() {
  const [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState(''), list = useQuery({ queryKey: ['groups'], queryFn: () => get<{ groups: Group[] }>('/groups') });
  const shown = (list.data?.groups ?? []).filter(g => (tab === 'all' || (tab === 'mine' ? !!g.state : g.kind === 'place')) && matches(g, q));
  return <Screen header={<HeaderSub title="Gruppen" />} onRefresh={() => list.refetch()} refreshing={list.isRefetching} gap={14}>
    <Field icon="search" value={q} onChangeText={setQ} placeholder="Gruppe suchen" autoCapitalize="none" />
    <ChoiceChips options={TABS} value={tab} onChange={setTab} />
    {!list.data ? (list.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />)
      : shown.length ? <View>{shown.map((g, i) => <GroupRow key={g.id} g={g} first={!i} />)}</View>
      : q.trim() ? <Empty icon="search" title="Keine Gruppe gefunden" text="Versuch es mit einem anderen Wort oder schau unter „Alle Gruppen“." />
      : <Empty icon="users" title="Noch in keiner Gruppe" text="Unter „Alle Gruppen“ findest du Gruppen aus deiner Stadt und von deiner Hochschule." />}
  </Screen>;
}
export default function GroupsPage() { return <GroupGate><Groups /></GroupGate>; }
