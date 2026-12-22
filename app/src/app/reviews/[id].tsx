import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Card, HeaderSub, Info, Loading, Screen, Stars, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, type DriverPublic } from '@/lib/api';
import { dmy, monthYear, rating } from '@/lib/format';
import { ReportButton } from '@/components/Legal';
import { useSession } from '@/lib/session';
import { CHECKED_TEXT } from '@/lib/fees';

export default function Reviews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const q = useQuery({ queryKey: ['reviews', id], queryFn: () => get<{ driver: DriverPublic; reviews: { name: string; stars: number; comment: string; at: number }[] }>(`/drivers/${id}/reviews`) });
  if (!q.data) return <Screen header={<HeaderSub title="Bewertungen" />}><Loading /></Screen>;
  const { driver: d, reviews } = q.data;
  return (
    <Screen header={<HeaderSub title="Bewertungen" />}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><Avatar initials={d.initials} size={64} color={C.blue} uri={d.avatarUrl} /><View style={{ flex: 1 }}><T w="bold" size={26} color={C.navy}>{d.name}</T>{d.company ? <T color={C.blue}>{d.company}</T> : null}{d.memberSince ? <T size={13} color={C.muted}>Aktiv seit {monthYear(d.memberSince)}</T> : null}</View></View>
      {d.bio ? <Card padded style={{ gap: 2 }}><T w="bold" color={C.navy}>Über mich</T><T>{d.bio}</T></Card> : null}
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><T w="extrabold" size={44} color={C.navy} style={{ lineHeight: 52 }}>{d.rating ? rating(d.rating) : '–'}</T><Stars value={d.rating ?? 0} size={30} /></View>
      <T center>{d.rides} abgeschlossene Lieferungen</T>
      <T w="bold" size={18} color={C.navy}>Letzte Kommentare</T>
      {reviews.map((r, i) => <Card key={i} padded style={{ gap: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" color={C.navy}>{r.name}</T><T>{dmy(r.at)}</T></View><Stars value={r.stars} size={20} /><T>{r.comment || 'Ohne Kommentar'}</T></Card>)}
      {!reviews.length && <T color={C.muted} center>Noch keine freigegebenen Bewertungen.</T>}
      <Info tone="grey">{CHECKED_TEXT}</Info>
      <Info>Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.</Info>
      {me && me.id !== id && <ReportButton userId={id} />}
    </Screen>
  );
}
