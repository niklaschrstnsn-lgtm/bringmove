import { Redirect, useLocalSearchParams } from 'expo-router';
import { HeaderSub, Loading, Screen } from '@/components/ui';
import { ConfirmHandover } from '@/components/ConfirmHandover';
import { useOrder } from '@/lib/hooks';
export default function Drop() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useOrder(id);
  // Der bekannte Stand reicht, wenn er schon passt; nur sonst auf den Server warten
  if (!q.data || (q.data.status !== 'at_dropoff' && !q.isFetchedAfterMount)) return <Screen header={<HeaderSub title="Übergabe bestätigen" />}><Loading /></Screen>;
  if (q.data.status !== 'at_dropoff') return <Redirect href="/driver/ride" />;
  return <ConfirmHandover o={q.data} kind="delivery" />;
}
