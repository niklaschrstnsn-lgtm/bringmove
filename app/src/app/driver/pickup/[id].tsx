import { Redirect, useLocalSearchParams } from 'expo-router';
import { HeaderSub, Loading, Screen } from '@/components/ui';
import { ConfirmHandover } from '@/components/ConfirmHandover';
import { useOrder } from '@/lib/hooks';
export default function Pickup() {
  const { id, chat } = useLocalSearchParams<{ id: string; chat?: string }>(); const q = useOrder(id);
  // Der bekannte Stand reicht, wenn er schon passt; nur sonst auf den Server warten
  if (!q.data || (q.data.status !== 'at_pickup' && !q.isFetchedAfterMount)) return <Screen header={<HeaderSub title="Abholung bestätigen" />}><Loading /></Screen>;
  if (q.data.status !== 'at_pickup') return <Redirect href="/driver/ride" />;
  return <ConfirmHandover o={q.data} kind="pickup" useShared={chat === '1'} />;
}
