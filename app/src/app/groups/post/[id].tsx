/* Ein Beitrag mit seinen Antworten. Wer nicht in der Gruppe ist (Beitrag „In meiner Nähe“), kann privat schreiben oder beitreten */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Field, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { CButton, CHead, CO, goBack } from '@/components/Community';
import { GroupGate, MoreButton, PersonLine, PostCard } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { type FeedPost, type GroupReply } from '@/lib/groups';

function PostView() {
  const { id } = useLocalSearchParams<{ id: string }>(), [text, setText] = useState(''), { run, busy, error, setError } = useAction(), { me } = useSession();
  const q = useQuery({ queryKey: ['group-post', id], queryFn: () => get<FeedPost & { answers: GroupReply[] }>(`/group-posts/${id}`), refetchInterval: 8000, retry: false }), p = q.data;
  if (!p || q.isError) return <Screen header={<CHead title="Beitrag" onBack={goBack('/groups')} />}>{q.isError ? <Empty icon="chat" title="Diesen Beitrag gibt es nicht mehr" text="Er wurde gelöscht, oder du bist nicht mehr in der Gruppe."><Button label="Zu den Gruppen" kind="outline" onPress={() => router.replace('/groups' as any)} /></Empty> : <Loading />}</Screen>;
  const back = goBack(p.member ? `/groups/${p.group.id}` : '/groups');
  const send = async () => { if (await run(() => post(`/group-posts/${id}/replies`, { text }))) setText(''); };
  return <Screen header={<CHead title="Beitrag" onBack={back} />} onRefresh={() => q.refetch()} gap={14}
    footer={p.member ? <><Field label="Deine Antwort" value={text} onChangeText={v => { setText(v); setError(null); }} error={error} /><CButton label="Antworten" disabled={text.trim().length < 2} loading={busy} onPress={send} /></> : undefined}>
    <PostCard p={p} full group onDeleted={back} />
    <View style={{ height: 1, backgroundColor: CO.edge }} />
    {!p.member ? <T size={15} color={C.muted}>Antworten sehen nur Mitglieder der Gruppe {p.group.name}.</T>
      : p.answers.length ? p.answers.map(r => <View key={r.id} style={{ gap: 4 }}><PersonLine p={r.author} at={r.at} right={<MoreButton path={`/group-replies/${r.id}`} what="Antwort" id={r.author.id} name={r.author.name} mine={r.mine} canDelete={r.canDelete} />} /><View style={{ marginLeft: 46, alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: CO.bubble }}><T raw size={15.5}>{r.text}</T></View></View>)
      : <T size={15} color={C.muted}>Noch keine Antworten.</T>}
    {p.kind !== 'general' && me?.role === 'customer' && <LinkBtn label="Lieber einen Kurier? Lieferung anfragen" icon="truck" size={14.5} onPress={() => router.push('/customer/request' as any)} />}
  </Screen>;
}
export default function PostPage() { return <GroupGate><PostView /></GroupGate>; }
