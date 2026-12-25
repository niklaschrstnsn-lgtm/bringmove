/* Mitglieder; Admins beantworten hier Anfragen, entfernen Leute und ernennen weitere Admins */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Loading, Screen, Sheet, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ReportButton } from '@/components/Legal';
import { GroupGate, PersonLine } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { memberText, type GroupPerson } from '@/lib/groups';

type Person = GroupPerson & { me: boolean };
function Members() {
  const { id } = useLocalSearchParams<{ id: string }>(), { run, busy } = useAction(), [who, setWho] = useState<Person | null>(null), [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['group-members', id], queryFn: () => get<{ name: string; admin: boolean; join: 'open' | 'request'; members: Person[]; waiting: Person[] }>(`/groups/${id}/members`), retry: false }), d = q.data;
  const act = async (p: Person, action: string, title: string) => { if (await run(() => post(`/groups/${id}/members/${p.id}`, { action }), { title })) setOpen(false); };
  if (!d) return <Screen header={<HeaderSub title="Mitglieder" />}>{q.isError ? <Empty icon="users" title="Nur für Mitglieder" text="Tritt der Gruppe bei, um die Mitglieder zu sehen." /> : <Loading />}</Screen>;
  const more = (p: Person) => p.me && !p.admin ? undefined : <Pressable onPress={() => { setWho(p); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`Mehr zu ${p.name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" size={20} color={C.muted} /></Pressable>;
  return <Screen header={<HeaderSub title="Mitglieder" sub={d.name} />} onRefresh={() => q.refetch()} refreshing={q.isRefetching} gap={18}>
    {d.waiting.length > 0 && <View style={{ gap: 12 }}><T w="bold" size={17} color={C.navy}>Anfragen</T>{d.waiting.map(p => <View key={p.id} style={{ gap: 8 }}><PersonLine p={p} />
      <View style={{ flexDirection: 'row', gap: 10 }}><Button small label="Annehmen" disabled={busy} style={{ flex: 1 }} onPress={() => void act(p, 'accept', `${p.name} ist dabei`)} /><Button small kind="outline" label="Ablehnen" disabled={busy} style={{ flex: 1 }} onPress={() => void act(p, 'decline', 'Anfrage abgelehnt')} /></View></View>)}</View>}
    <View style={{ gap: 10 }}><T w="bold" size={17} color={C.navy}>{memberText(d.members.length)}</T>{d.members.map(p => <PersonLine key={p.id} p={p} right={p.me ? <><T size={14} color={C.muted}>Du</T>{more(p)}</> : more(p)} />)}</View>
    {d.admin && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 }}>
      <View style={{ flex: 1 }}><T w="semibold" size={15.5} color={C.navy}>Beitritt nur auf Anfrage</T><T size={14} color={C.muted}>Neue Leute sind erst dabei, wenn ein Admin sie annimmt.</T></View>
      <Toggle label="Beitritt nur auf Anfrage" value={d.join === 'request'} onChange={v => void run(() => post(`/groups/${id}/join-mode`, { join: v ? 'request' : 'open' }))} /></View>}
    <Sheet visible={open} onClose={() => setOpen(false)} title={who?.name ?? ''} actions={<Button label="Schließen" kind="link" onPress={() => setOpen(false)} />}>
      {who && (who.me ? <Button kind="outline" label="Nicht mehr Admin sein" loading={busy} onPress={() => void act(who, 'member', 'Du bist kein Admin mehr')} /> : <>
        {d.admin && !who.admin && <><Button kind="outline" label="Zum Admin machen" loading={busy} onPress={() => void act(who, 'admin', `${who.name} ist jetzt Admin`)} /><Button kind="outline" label="Aus der Gruppe entfernen" loading={busy} onPress={() => void act(who, 'remove', `${who.name} wurde entfernt`)} /></>}
        <ReportButton userId={who.id} /></>)}
    </Sheet>
  </Screen>;
}
export default function MembersPage() { return <GroupGate><Members /></GroupGate>; }
