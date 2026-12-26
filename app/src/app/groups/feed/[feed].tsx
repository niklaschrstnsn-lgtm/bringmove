/* Beiträge über alle Gruppen: Verschenken, Kaufen & Verkaufen, Hilfe & Unterstützung, Meine Beiträge (Kacheln im Bereich Community) */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, Loading, Screen, T } from '@/components/ui';
import { CButton, CHead, PlacePicker, goBack } from '@/components/Community';
import { GroupGate, PostCard } from '@/components/GroupParts';
import { C, line } from '@/lib/theme';
import { get } from '@/lib/api';
import { FEEDS, setPlace, usePlace, type Feed, type FeedPost } from '@/lib/groups';

function FeedView() {
  const p = useLocalSearchParams<{ feed: string }>(), feed = (p.feed in FEEDS ? p.feed : 'gift') as Feed, f = FEEDS[feed], mine = feed === 'mine', all = usePlace(), place = mine ? '' : all;
  const q = useQuery({ queryKey: ['community-posts', feed, place], queryFn: () => get<{ posts: FeedPost[] }>(`/community/posts?feed=${feed}${place ? `&place=${encodeURIComponent(place)}` : ''}`), refetchInterval: 20_000 }), posts = q.data?.posts;
  return <Screen header={<CHead title={f.title} onBack={goBack('/customer/community')} />} footer={<CButton icon="plus" label="Beitrag schreiben" onPress={() => router.push(`/groups/write/neu?art=${f.kind}` as any)} />} onRefresh={() => q.refetch()} refreshing={q.isRefetching} gap={12}>
    {!mine && <PlacePicker />}
    {!posts ? (q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />)
      : posts.length ? posts.map((x, i) => <View key={x.id} style={{ paddingTop: i ? 16 : 6, borderTopWidth: i ? 8 : 0, borderTopColor: line('#F1F4FA'), marginHorizontal: -20, paddingHorizontal: 20 }}><PostCard p={x} group /></View>)
      : <Empty icon="msg" title={place ? `Nichts aus ${place}` : f.empty} text={mine ? 'Teile etwas in einer deiner Gruppen.' : 'Schreib den ersten Beitrag oder schau in den Gruppen vorbei.'}>
          {place ? <Button kind="outline" label="Alle Orte ansehen" onPress={() => setPlace('')} /> : <Button kind="outline" label="Gruppen ansehen" onPress={() => router.navigate('/groups' as any)} />}</Empty>}
    {!mine && !!posts?.length && <T size={13.5} color={C.muted} center>Beiträge aus deinen Gruppen und solche, die „In meiner Nähe“ gezeigt werden.</T>}
  </Screen>;
}
export default function FeedPage() { return <GroupGate><FeedView /></GroupGate>; }
