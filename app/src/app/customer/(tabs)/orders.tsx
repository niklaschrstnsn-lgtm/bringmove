import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Button, Card, Chip, Empty, Grid, HeaderTitle, Icon, Screen, Segmented, T, Thumb } from '@/components/ui';
import { DraftCard } from '@/components/DraftCard';
import { SavedDrafts } from '@/components/SavedDrafts';
import { PastList } from '@/components/PastList';
import { C, easy } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { useOrders } from '@/lib/hooks';
import { useDesk } from '@/lib/desk';

const LABEL: Record<string, string> = { confirmed: 'Bestätigt', at_pickup: 'Abholung', in_transit: 'Unterwegs', at_dropoff: 'Übergabe' };
export default function Orders() {
  const { token } = useSession(), desk = useDesk();
  const active = useOrders('active', !!token);
  const [seg, setSeg] = useState<'active' | 'past'>('active');
  const n = active.data?.length ?? 0;
  if (!token) return <Screen header={<HeaderTitle title={easy.on ? 'Meine Aufträge' : 'Aufträge'} />}><Empty icon="lock" title="Melde dich an" text="Um deine Aufträge zu sehen, melde dich an."><Button label="Anmelden" onPress={() => router.push('/login')} style={{ marginTop: 10, alignSelf: 'stretch' }} /></Empty></Screen>;
  return (
    <Screen wide header={<HeaderTitle title={easy.on ? 'Meine Aufträge' : 'Aufträge'} right={<Bell />} />} onRefresh={refreshAll}>
      <Segmented value={seg} onChange={setSeg} options={[{ value: 'active' as const, label: n ? `Laufend (${n})` : 'Laufend' }, { value: 'past' as const, label: 'Vergangen' }]} />
      {seg === 'active' && <><DraftCard /><SavedDrafts /></>}
      {seg === 'active' && active.data && !n && <Empty icon="box" title="Keine laufenden Aufträge" text={easy.on ? 'Hier sehen Sie Ihre Aufträge, sobald Sie etwas angefragt haben.' : desk ? 'Sobald du etwas anfragst, siehst du hier den Stand.' : 'Tippe unten auf das Plus, um einen Transport anzufragen.'}><Button label="Transport anfragen" onPress={() => router.push('/customer/request')} style={{ marginTop: 10, alignSelf: 'stretch' }} /></Empty>}
      {seg === 'active' && !!n && <Grid>{active.data!.map(o => (
        <Card key={o.id} onPress={() => router.push(o.status === 'open' && o.offerCount ? `/customer/offers/${o.id}` : `/customer/order/${o.id}`)} style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}>
          <Thumb uri={o.image} size={88} />
          <View style={{ flex: 1, gap: 6 }}><Chip label={o.status === 'open' ? (o.offerCount ? (o.offerCount === 1 ? '1 Angebot' : `${o.offerCount} Angebote`) : 'Warte auf Angebote') : LABEL[o.status]} tone="blue" dot />
            <T w="bold" size={18} color={C.navy}>{o.title}</T><T size={14}>{o.pickup.district} →{'\n'}{o.drop.district}</T></View>
          <Icon name="right" size={20} />
        </Card>
      ))}</Grid>}
      {seg === 'past' && <PastList />}
    </Screen>
  );
}
