/* Ein Beitrag mit seinen Antworten */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Field, HeaderSub, LinkBtn, Loading, Screen, T } from '@/components/ui';
import { GroupGate, KindLine, MoreButton, PersonLine, Photos, PostActions } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { type GroupPost, type GroupReply } from '@/lib/groups';

function PostView() {
  const { id } = useLocalSearchParams<{ id: string }>(), [text, setText] = useState(''), { run, busy, error, setError } = useAction(), { me } = useSession();
  const q = useQuery({ queryKey: ['group-post', id], queryFn: () => get<GroupPost & { group: { id: string; name: string }; answers: GroupReply[] }>(`/group-posts/${id}`), refetchInterval: 8000, retry: false }), p = q.data;
  if (!p || q.isError) return <Screen header={<HeaderSub title="Beitrag" />}>{q.isError ? <Empty icon="chat" title="Diesen Beitrag gibt es nicht mehr" text="Er wurde gelöscht, oder du bist nicht mehr in der Gruppe."><Button label="Zu den Gruppen" kind="outline" onPress={() => router.replace('/groups' as any)} /></Empty> : <Loading />}</Screen>;
  const toGroup = () => router.canGoBack() ? router.back() : router.replace(`/groups/${p.group.id}` as any);
  const send = async () => { if (await run(() => post(`/group-posts/${id}/replies`, { text }))) setText(''); };
  return <Screen header={<HeaderSub title="Beitrag" sub={p.group.name} onBack={toGroup} />} onRefresh={() => q.refetch()} gap={12}
    footer={<><Field label="Deine Antwort" value={text} onChangeText={v => { setText(v); setError(null); }} error={error} /><Button label="Antworten" disabled={text.trim().length < 2} loading={busy} onPress={send} /></>}>
    <PersonLine p={p.author} at={p.at} right={<MoreButton path={`/group-posts/${p.id}`} what="Beitrag" name={p.author.name} mine={p.mine} canDelete={p.canDelete} onDeleted={toGroup} />} />
    <KindLine p={p} />{!!p.title && <T raw w="bold" size={19} color={C.navy}>{p.title}</T>}<T raw size={17}>{p.text}</T>
    <Photos list={p.photos} height={260} /><PostActions p={p} />
    <View style={{ height: 1, backgroundColor: C.line }} />
    {p.answers.length ? p.answers.map(r => <View key={r.id} style={{ gap: 4 }}><PersonLine p={r.author} at={r.at} right={<MoreButton path={`/group-replies/${r.id}`} what="Antwort" name={r.author.name} mine={r.mine} canDelete={r.canDelete} />} /><T raw size={16} style={{ paddingLeft: 46 }}>{r.text}</T></View>)
      : <T size={15} color={C.muted}>Noch keine Antworten.</T>}
    {p.kind !== 'general' && me?.role === 'customer' && <LinkBtn label="Lieber einen Kurier? Lieferung anfragen" icon="truck" size={14.5} onPress={() => router.push('/customer/request' as any)} />}
  </Screen>;
}
export default function PostPage() { return <GroupGate><PostView /></GroupGate>; }
