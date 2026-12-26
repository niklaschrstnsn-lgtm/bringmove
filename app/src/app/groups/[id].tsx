/* Eine Gruppe (Vorlage des Eigentümers, Bild 3): Titelfoto mit rundem Zeichen, beitreten, Reiter Beiträge / Info / Mitglieder */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Check, Empty, ErrorText, Info, LinkBtn, Loading, Screen, Sheet, T, Photo } from '@/components/ui';
import { Glyph, Icon } from '@/components/Icon';
import { CButton, CHead, CO, HeadButton, LineTabs, Pills, goBack } from '@/components/Community';
import { GroupGate, PostCard } from '@/components/GroupParts';
import { GroupMembers } from '@/components/GroupMembers';
import { C, paint, line } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { KINDS, RULES, coverOf, memberText, type Group, type GroupPost, type PostKind } from '@/lib/groups';

type Detail = Group & { confirmed: boolean; posts: GroupPost[] };
type Tab = 'posts' | 'info' | 'members';
const TABS: { value: Tab; label: string }[] = [{ value: 'posts', label: 'Beiträge' }, { value: 'info', label: 'Info' }, { value: 'members', label: 'Mitglieder' }];
const Rules = () => <View style={{ gap: 8 }}>{RULES.map(r => <View key={r} style={{ flexDirection: 'row', gap: 10 }}><Icon name="check" size={18} color={CO.blue} /><T size={15} style={{ flex: 1 }}>{r}</T></View>)}</View>;

function GroupView() {
  const { id } = useLocalSearchParams<{ id: string }>(), [tab, setTab] = useState<Tab>('posts'), [kind, setKind] = useState<PostKind | ''>(''), [sheet, setSheet] = useState<'' | 'join' | 'leave' | 'more'>(''), [adult, setAdult] = useState(false), { run, busy, error } = useAction(), { me } = useSession();
  const q = useQuery({ queryKey: ['group', id, kind], queryFn: () => get<Detail>(`/groups/${id}${kind ? `?kind=${kind}` : ''}`), placeholderData: p => (p?.id === id ? p : undefined), refetchInterval: 20_000 }), g = q.data, back = goBack('/groups');
  if (!g) return <Screen header={<CHead title="Gruppe" arrow onBack={back} />}>{q.isError ? <Empty icon="alert" title="Gruppe nicht gefunden" text="Vielleicht gibt es sie nicht mehr." /> : <Loading />}</Screen>;
  const inside = g.state === 'active', asked = g.state === 'pending', ask = g.join === 'request';
  const join = async () => { const r = await run(() => post<{ state: string }>(`/groups/${id}/join`, { adult: adult || g.confirmed })); if (r) setSheet(''); };
  const leave = async () => { if (await run(() => post(`/groups/${id}/leave`, {}), { title: asked ? 'Anfrage zurückgezogen' : 'Du hast die Gruppe verlassen' })) { setSheet(''); setTab('posts'); } };
  const write = () => router.push(`/groups/write/${id}` as any);
  const locked = <Empty icon="team" title="Nur für Mitglieder" text={asked ? 'Sobald deine Anfrage angenommen ist, siehst du alles hier.' : 'Tritt der Gruppe bei, um Beiträge und Mitglieder zu sehen.'} />;
  return <Screen header={<CHead title={g.name} arrow onBack={back} right={<HeadButton icon="more" label="Mehr zur Gruppe" onPress={() => setSheet('more')} />} />} gap={12} onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isPlaceholderData}>
    <View style={{ marginHorizontal: -16, marginTop: -4 }}>
      <Photo source={coverOf(g)} resizeMode="cover" style={{ width: '100%', height: 176, borderRadius: 16, backgroundColor: C.soft2 }} accessibilityElementsHidden importantForAccessibility="no" />
      <View style={{ marginTop: -26, paddingTop: 12, paddingHorizontal: 16, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: C.card, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <View style={{ width: 82, height: 82, marginTop: -34, borderRadius: 41, borderWidth: 5, borderColor: C.card, backgroundColor: CO.fill, alignItems: 'center', justifyContent: 'center' }}><Glyph name="teamFill" size={31} color="#fff" /></View>
          <View style={{ flex: 1 }}><T w="semibold" size={19} color={C.navy} style={{ lineHeight: 24 }}>{g.name}</T><T size={14.5} color={C.muted}>{memberText(g.members)} · {ask ? 'Auf Anfrage' : 'Offen für alle'}</T></View>
        </View>
        <View style={{ alignSelf: "flex-end", marginTop: -4 }}>{inside ? <CButton small tone="tint" icon="check" label="Dabei" a11y="Du bist dabei. Gruppe verlassen" onPress={() => setSheet('leave')} />
          : asked ? <CButton small tone="tint" icon="clock" label="Angefragt" a11y="Anfrage gesendet. Zurückziehen" onPress={() => setSheet('leave')} />
          : <CButton small icon="plus" label={ask ? 'Anfragen' : 'Beitreten'} a11y={ask ? 'Beitritt anfragen' : 'Gruppe beitreten'} onPress={() => setSheet('join')} />}</View>
      </View>
    </View>
    <T size={15.5} color={C.navySoft}>{g.about}</T>
    {asked && <Info>Deine Anfrage ist gesendet. Du bekommst eine Mitteilung, sobald sie beantwortet ist.</Info>}
    <LineTabs options={TABS} value={tab} onChange={setTab} />
    {tab === 'info' && <><T w="bold" size={17} color={C.navy} style={{ marginTop: 6 }}>So läuft es in der Gruppe</T><Rules />
      <T size={14} color={C.muted}>Beiträge und Mitglieder sehen nur Leute aus der Gruppe. Dein Name steht dort mit Vorname und erstem Buchstaben des Nachnamens. Schaltest du bei einem Beitrag „In meiner Nähe anzeigen“ ein, sehen ihn auch andere im Bereich Community.</T>
      {inside && <LinkBtn label="Gruppe verlassen" color={C.muted} size={14.5} onPress={() => setSheet('leave')} />}</>}
    {tab === 'members' && (inside ? <GroupMembers id={id} /> : locked)}
    {tab === 'posts' && (!inside ? locked : <>
      {g.waiting > 0 && <Button kind="outline" icon="users" label={g.waiting === 1 ? '1 Anfrage beantworten' : `${g.waiting} Anfragen beantworten`} onPress={() => setTab('members')} />}
      <Pressable onPress={write} accessibilityRole="button" accessibilityLabel="Beitrag schreiben" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}><Avatar initials={me?.initials ?? ''} uri={me?.avatarUrl} size={42} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 46, borderRadius: 23, paddingHorizontal: 18, backgroundColor: paint('#F1F4FB') }}><T size={15.5} color={C.muted} style={{ flex: 1 }}>Was möchtest du teilen?</T><Icon name="image" size={21} color={CO.blue} /></View></Pressable>
      {(!!kind || g.posts.length > 5) && <Pills options={[{ value: '' as PostKind | '', label: 'Alle' }, ...KINDS]} value={kind} onChange={setKind} />}
      {g.posts.length ? g.posts.map((p, i) => <View key={p.id} style={{ paddingTop: i ? 16 : 6, borderTopWidth: i ? 8 : 0, borderTopColor: line('#F1F4FA'), marginHorizontal: -20, paddingHorizontal: 20 }}><PostCard p={p} /></View>) : <Empty icon="msg" title={kind ? 'Dazu gibt es noch nichts' : 'Noch keine Beiträge'} text="Schreib den ersten Beitrag." />}
    </>)}
    <Sheet visible={sheet === 'join'} onClose={() => setSheet('')} title={ask ? 'Beitritt anfragen' : `Gruppe ${g.name} beitreten`} actions={<><Button label={ask ? 'Anfrage senden' : 'Beitreten'} why="Bestätige zuerst dein Alter." disabled={!adult && !g.confirmed} loading={busy} onPress={join} /><Button label="Abbrechen" kind="link" onPress={() => setSheet('')} /></>}>
      <T size={15}>{ask ? 'Ein Admin der Gruppe oder unser Team beantwortet deine Anfrage.' : 'Du kannst die Gruppe jederzeit wieder verlassen.'}</T><Rules />
      {!g.confirmed && <Check label="Ich bin mindestens 18 Jahre alt und halte mich an die Regeln." on={adult} onPress={() => setAdult(!adult)} />}<ErrorText>{error}</ErrorText>
    </Sheet>
    <Sheet visible={sheet === 'leave'} onClose={() => setSheet('')} title={asked ? 'Anfrage zurückziehen?' : 'Gruppe verlassen?'} actions={<><Button label={asked ? 'Zurückziehen' : 'Verlassen'} kind="danger" loading={busy} onPress={leave} /><Button label="Abbrechen" kind="link" onPress={() => setSheet('')} /></>}>
      <T size={15}>{asked ? 'Du kannst später wieder anfragen.' : 'Deine Beiträge bleiben stehen. Möchtest du das nicht, lösche sie vorher.'}</T>
    </Sheet>
    <Sheet visible={sheet === 'more'} onClose={() => setSheet('')} title={g.name} actions={<Button label="Schließen" kind="link" onPress={() => setSheet('')} />}>
      {inside && <Button label="Beitrag schreiben" kind="outline" icon="pencil" onPress={() => { setSheet(''); write(); }} />}
      <Button label="Regeln der Gruppe" kind="outline" icon="info" onPress={() => { setSheet(''); setTab('info'); }} />
      {inside && g.admin && <Button label="Gruppe verwalten" kind="outline" icon="gear" onPress={() => { setSheet(''); setTab('members'); }} />}
      {(inside || asked) && <Button label={asked ? 'Anfrage zurückziehen' : 'Gruppe verlassen'} kind="outline" icon="logout" onPress={() => setSheet('leave')} />}
    </Sheet>
  </Screen>;
}
export default function GroupPage() { return <GroupGate><GroupView /></GroupGate>; }
