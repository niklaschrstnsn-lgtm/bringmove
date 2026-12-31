import { Tabs } from 'expo-router/js-tabs';
import { useQuery } from '@tanstack/react-query';
import { BarOver } from '@/components/ui';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/lib/session';
import { get, type Order } from '@/lib/api';

export default function DriverTabs() {
  const { me, token } = useSession();
  const d = me?.driver;
  const blocked = !token || !d || ['incomplete', 'rejected', 'suspended'].includes(d.verification);
  const ride = useQuery({ queryKey: ['ride'], queryFn: () => get<{ ride: Order | null }>('/driver/ride'), enabled: !!d && d.verification === 'verified', refetchInterval: 6000 });
  const disabled = blocked ? ['orders', 'ride'] : d!.verification !== 'verified' ? ['ride'] : [];
  return (
    <BarOver.Provider value={!!token}><Tabs screenOptions={{ headerShown: false }} tabBar={(p: any) => (token ? <TabBar {...p} role="driver" disabled={disabled} midIdle={!ride.data?.ride} /> : null)}>
      <Tabs.Screen name="index" /><Tabs.Screen name="orders" /><Tabs.Screen name="ride" /><Tabs.Screen name="market" /><Tabs.Screen name="messages" /><Tabs.Screen name="profile" />
    </Tabs></BarOver.Provider>
  );
}
