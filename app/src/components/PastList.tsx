import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Grid, Card, Chip, Empty, Icon, Stars, T, Thumb } from './ui';
import { C } from '@/lib/theme';
import { useNow, useOrders } from '@/lib/hooks';
import { get, type Case, type Order } from '@/lib/api';
import { router } from 'expo-router';
import { dmy } from '@/lib/format';

export function PastCard({ o, again }: { o: Order; again?: boolean }) {
  return (
    <Card onPress={() => router.push(`/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 16, padding: 12 }}>
      <Thumb uri={o.image} size={104} />
      <View style={{ flex: 1, gap: 4 }}>
        <T w="bold" size={18} color={C.navy}>{o.title}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="cal" size={16} /><T size={14}>{dmy(o.times.delivered ?? o.times.cancelled ?? o.createdAt)}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="route" size={16} /><T size={14} style={{ flex: 1 }}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
        {o.driver && <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="users" size={16} /><T size={14}>{o.driver.name}</T></View>}
        <Chip label={o.status === 'delivered' ? 'Abgeschlossen' : o.status === 'expired' ? 'Abgelaufen' : 'Storniert'} tone={o.status === 'delivered' ? 'green' : 'grey'} />
        {o.myRating && <Stars value={o.myRating.stars} size={17} />}
        {again && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/customer/request', params: { from: o.id } })}><T w="semibold" size={13.5} color={C.blue} style={{ textDecorationLine: 'underline' }}>Ähnlichen Transport erneut anfragen</T></Pressable>}
      </View>
    </Card>
  );
}

const FILTERS = ['Alle', 'Abgeschlossen', 'Storniert', 'Problem/Klärung'];
export function FilterChips({ value, onChange, extra }: { value: string; onChange: (v: string) => void; extra?: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{FILTERS.map(f => { const on = f === value;
    return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} key={f} onPress={() => onChange(f)} style={{ borderWidth: 1, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.blue : '#fff', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 }}><T w="medium" color={on ? '#fff' : C.navy}>{f}</T></Pressable>; })}{extra}</View>;
}
export function PastList() {
  const past = useOrders('past');
  const cases = useQuery({ queryKey: ['cases'], queryFn: () => get<Case[]>('/cases') });
  const [f, setF] = useState('Alle'); const [recent, setRecent] = useState(false); const now = useNow();
  let list = past.data ?? [];
  if (f === 'Abgeschlossen') list = list.filter(o => o.status === 'delivered');
  if (f === 'Storniert') list = list.filter(o => o.status !== 'delivered');
  if (f === 'Problem/Klärung') list = list.filter(o => cases.data?.some(c => c.orderId === o.id));
  if (recent) list = list.filter(o => now - (o.times.delivered ?? o.createdAt) < 30 * 86400_000);
  return <>
    <FilterChips value={f} onChange={setF} extra={<Pressable accessibilityRole="button" onPress={() => setRecent(!recent)} style={{ flexDirection: 'row', gap: 4, alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 }}><T w="medium" color={C.navy}>{recent ? 'Letzte 30 Tage' : 'Zeitraum'}</T><Icon name="down" size={14} /></Pressable>} />
    {list.length ? <Grid>{list.map(o => <PastCard key={o.id} o={o} again />)}</Grid> : <Empty title="Keine Aufträge" text={f === 'Alle' && !recent ? 'Hier erscheinen deine abgeschlossenen und stornierten Aufträge.' : 'Für diesen Filter gibt es keine Aufträge.'} />}
  </>;
}
