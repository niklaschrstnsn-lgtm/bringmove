/* Gruppen: Alle / Meine / Städte, Suche hinter der Lupe, Liste mit Titelbild (Vorlage des Eigentümers, Bild 2) */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Empty, Field, Loading, Screen } from '@/components/ui';
import { CHead, CO, HeadButton, Pills, goBack } from '@/components/Community';
import { GroupRow } from '@/components/GroupRow';
import { get } from '@/lib/api';
import { matches, popular, usePlace, type Group } from '@/lib/groups';

type Tab = 'all' | 'mine' | 'places';
const TABS: { value: Tab; label: string }[] = [{ value: 'all', label: 'Alle Gruppen' }, { value: 'mine', label: 'Meine Gruppen' }, { value: 'places', label: 'Städte' }];
export function Groups({ inTabs }: { inTabs?: boolean }) {
  const { zeig, von } = useLocalSearchParams<{ zeig?: string; von?: string }>(), tab: Tab = zeig === 'meine' ? 'mine' : zeig === 'staedte' ? 'places' : 'all', [find, setFind] = useState(false), [q, setQ] = useState(''), place = usePlace();
  // Reiter steht in der Adresse: Die Seite bleibt in der Leiste geöffnet, „Meine Gruppen“ oder „Alle ansehen“ stellen ihn um
  const setTab = (t: Tab) => router.setParams({ zeig: t === 'mine' ? 'meine' : t === 'places' ? 'staedte' : 'alle' });
  const list = useQuery({ queryKey: ['groups'], queryFn: () => get<{ groups: Group[] }>('/groups') });
  const shown = popular((list.data?.groups ?? []).filter(g => (tab === 'all' || (tab === 'mine' ? !!g.state : g.kind === 'place')) && matches(g, find ? q : '')), place);
  const back = inTabs ? () => router.navigate((von === 'profil' ? '/customer/profile' : '/customer/community') as any) : goBack('/');
  return <Screen header={<><CHead title="Gruppen" onBack={back} right={<HeadButton icon={find ? 'x' : 'search'} label={find ? 'Suche schließen' : 'Gruppe suchen'} onPress={() => { setFind(!find); setQ(''); }} />} />
    <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14, gap: 12, borderBottomWidth: 1, borderBottomColor: CO.edge }}>{find && <Field icon="search" value={q} onChangeText={setQ} placeholder="Gruppe suchen" autoCapitalize="none" />}<Pills options={TABS} value={tab} onChange={setTab} /></View></>}
    onRefresh={() => list.refetch()} refreshing={list.isRefetching} gap={0}>
    {!list.data ? (list.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />)
      : shown.length ? <View style={{ marginTop: -4 }}>{shown.map(g => <GroupRow key={g.id} g={g} />)}</View>
      : find && q.trim() ? <Empty icon="search" title="Keine Gruppe gefunden" text="Versuch es mit einem anderen Wort oder schau unter „Alle Gruppen“." />
      : <Empty icon="team" title="Noch in keiner Gruppe" text="Unter „Alle Gruppen“ findest du Gruppen aus deiner Stadt und von deiner Hochschule." />}
  </Screen>;
}
