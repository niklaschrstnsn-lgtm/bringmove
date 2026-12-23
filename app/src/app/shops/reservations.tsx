/* Meine Reservierungen in Läden (Kunde) */
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Button, Empty, HeaderSub, LinkBtn, Loading, Screen } from '@/components/ui';
import { Left, ShopsSoon } from '@/components/ShopParts';
import { ReservationCard } from '@/components/ReservationCard';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { shopsLive, type Reservation } from '@/lib/shops';

function Reservations() {
  const { token } = useSession(), { run } = useAction();
  const q = useQuery({ queryKey: ['shop-reservations'], queryFn: () => get<Reservation[]>('/shops/reservations'), enabled: !!token, refetchInterval: 15_000 });
  const header = <HeaderSub title="Meine Reservierungen" />;
  if (!token) return <Screen header={header}><Empty icon="inbox" title="Meine Reservierungen" text="Melde dich an, um deine Reservierungen zu sehen."><Button label="Anmelden" onPress={() => router.push('/login')} /></Empty></Screen>;
  if (!q.data) return <Screen header={header}>{q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />}</Screen>;
  return <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching} gap={16}>
    {q.data.length ? q.data.map((r, i) => <ReservationCard key={r.id} r={r} first={!i}>
      {['open', 'ready'].includes(r.status) && <Left><LinkBtn label="Reservierung stornieren" size={14} color={C.muted} onPress={() => void run(() => post(`/shops/reservations/${r.id}/cancel`, {}), { title: 'Reservierung storniert' })} /></Left>}
    </ReservationCard>) : <Empty icon="inbox" title="Noch nichts reserviert" text="Öffne in einem Laden einen Artikel und tippe auf „Reservieren“." />}
  </Screen>;
}
export default function ReservationsGate() { return shopsLive() ? <Reservations /> : <ShopsSoon />; }
