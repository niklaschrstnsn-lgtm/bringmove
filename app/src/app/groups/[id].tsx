/* Eine Gruppe: Titelbild, beitreten (Regeln, mindestens 18), Reiter Beiträge / Info / Mitglieder, schreiben, verlassen */
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, ChoiceChips, Empty, ErrorText, HeaderSub, Info, LinkBtn, Loading, Screen, Segmented, Sheet, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { GroupGate, KindLine, MoreButton, PersonLine, Photos, PostActions } from '@/components/GroupParts';
import { GroupMembers } from '@/components/GroupMembers';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { KINDS, RULES, coverOf, memberText, type Group, type GroupPost, type PostKind } from '@/lib/groups';

type Detail = Group & { confirmed: boolean; posts: GroupPost[] };
const Rules = () => <View style={{ gap: 8 }}>{RULES.map(r => <View key={r} style={{ flexDirection: 'row', gap: 10 }}><Icon name="check" size={18} color={C.blue} /><T size={15} style={{ flex: 1 }}>{r}</T></View>)}</View>;

function Post({ p, first }: { p: GroupPost; first: boolean }) {
  const open = () => router.push(`/groups/post/${p.id}` as any);
  return <View style={{ gap: 8, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
    <PersonLine p={p.author} at={p.at} right={<MoreButton path={`/group-posts/${p.id}`} what="Beitrag" name={p.author.name} mine={p.mine} canDelete={p.canDelete} />} />
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Beitrag von ${p.author.name} öffnen`} style={({ pressed }) => ({ gap: 6, opacity: pressed ? 0.7 : 1 })}>
      <KindLine p={p} />{!!p.title && <T raw w="semibold" size={17} color={C.navy}>{p.title}</T>}<T raw size={16} numberOfLines={p.photos.length ? 3 : 6}>{p.text}</T>
    </Pressable>
    <Photos list={p.photos} /><PostActions p={p} onReplies={open} />
  </View>;
}

function GroupView() {
  const { id } = useLocalSearchParams<{ id: string }>(), [tab, setTab] = useState<'posts' | 'info' | 'members'>('posts'), [kind, setKind] = useState<PostKind | ''>(''), [sheet, setSheet] = useState<'' | 'join' | 'leave'>(''), [adult, setAdult] = useState(false), { run, busy, error } = useAction();
  const q = useQuery({ queryKey: ['group', id, kind], queryFn: () => get<Detail>(`/groups/${id}${kind ? `?kind=${kind}` : ''}`), placeholderData: p => (p?.id === id ? p : undefined), refetchInterval: 20_000 }), g = q.data;
  if (!g) return <Screen header={<HeaderSub title="Gruppe" />}>{q.isError ? <Empty icon="alert" title="Gruppe nicht gefunden" text="Vielleicht gibt es sie nicht mehr." /> : <Loading />}</Screen>;
  const inside = g.state === 'active', ask = g.join === 'request';
  const join = async () => { const r = await run(() => post<{ state: string }>(`/groups/${id}/join`, { adult: adult || g.confirmed })); if (r) setSheet(''); };
  const leave = async () => { if (await run(() => post(`/groups/${id}/leave`, {}), { title: g.state === 'pending' ? 'Anfrage zurückgezogen' : 'Du hast die Gruppe verlassen' })) setSheet(''); };
  const rules = <><T w="bold" size={17} color={C.navy} style={{ marginTop: 8 }}>So läuft es in der Gruppe</T><Rules /><T size={14} color={C.muted}>Beiträge und Mitglieder sehen nur Leute aus der Gruppe. Dein Name steht dort mit Vorname und erstem Buchstaben des Nachnamens.</T></>;
  return <Screen header={<HeaderSub title={g.name} />}
    onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isPlaceholderData}
    footer={inside ? tab !== 'posts' ? undefined : <Button label="Beitrag schreiben" icon="pencil" onPress={() => router.push(`/groups/write/${id}` as any)} /> : g.state === 'pending' ? undefined : <Button label={ask ? 'Beitritt anfragen' : 'Gruppe beitreten'} onPress={() => setSheet('join')} />}>
    <View style={{ height: 184, marginHorizontal: -20, marginTop: -4, overflow: 'hidden', backgroundColor: C.soft2 }}><Image source={coverOf(g)} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityElementsHidden importantForAccessibility="no" /></View>
    <View style={{ gap: 2 }}><T w="bold" size={20} color={C.navy}>{g.name}</T><T size={14.5} color={C.muted}>{memberText(g.members)} · {ask ? 'Beitritt auf Anfrage' : 'Beitritt offen'}</T></View>
    {!inside && <><T size={16}>{g.about}</T>
      {g.state === 'pending' ? <><Info>Deine Anfrage ist gesendet. Du bekommst eine Mitteilung, sobald sie beantwortet ist.</Info><LinkBtn label="Anfrage zurückziehen" color={C.muted} size={15} onPress={() => void leave()} /></>
        : rules}</>}
    {inside && <Segmented options={[{ value: 'posts' as const, label: 'Beiträge' }, { value: 'info' as const, label: 'Info' }, { value: 'members' as const, label: 'Mitglieder' }]} value={tab} onChange={setTab} />}
    {inside && tab === 'info' && <><T size={16}>{g.about}</T>{rules}<LinkBtn label="Gruppe verlassen" color={C.muted} size={14.5} onPress={() => setSheet('leave')} /></>}
    {inside && tab === 'members' && <GroupMembers id={id} />}
    {inside && tab === 'posts' && <>
      {g.waiting > 0 && <Button kind="outline" icon="users" label={g.waiting === 1 ? '1 Anfrage beantworten' : `${g.waiting} Anfragen beantworten`} onPress={() => setTab('members')} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20 }}><ChoiceChips options={[{ value: '' as PostKind | '', label: 'Alle' }, ...KINDS]} value={kind} onChange={setKind} /></ScrollView>
      {g.posts.length ? <View>{g.posts.map((p, i) => <Post key={p.id} p={p} first={!i} />)}</View> : <Empty icon="chat" title={kind ? 'Dazu gibt es noch nichts' : 'Noch keine Beiträge'} text="Schreib den ersten Beitrag." />}
    </>}
    <Sheet visible={sheet === 'join'} onClose={() => setSheet('')} title={ask ? 'Beitritt anfragen' : `Gruppe ${g.name} beitreten`} actions={<><Button label={ask ? 'Anfrage senden' : 'Beitreten'} disabled={!adult && !g.confirmed} loading={busy} onPress={join} /><Button label="Abbrechen" kind="link" onPress={() => setSheet('')} /></>}>
      <T size={15}>{ask ? 'Ein Admin der Gruppe oder unser Team beantwortet deine Anfrage.' : 'Du kannst die Gruppe jederzeit wieder verlassen.'}</T>
      {!g.confirmed && <Check label="Ich bin mindestens 18 Jahre alt und halte mich an die Regeln." on={adult} onPress={() => setAdult(!adult)} />}<ErrorText>{error}</ErrorText>
    </Sheet>
    <Sheet visible={sheet === 'leave'} onClose={() => setSheet('')} title="Gruppe verlassen?" actions={<><Button label="Verlassen" kind="danger" loading={busy} onPress={leave} /><Button label="Abbrechen" kind="link" onPress={() => setSheet('')} /></>}>
      <T size={15}>Deine Beiträge bleiben stehen. Möchtest du das nicht, lösche sie vorher.</T>
    </Sheet>
  </Screen>;
}
export default function GroupPage() { return <GroupGate><GroupView /></GroupGate>; }
