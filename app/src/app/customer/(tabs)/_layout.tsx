import { Tabs } from 'expo-router/js-tabs';
import { BarOver } from '@/components/ui';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/lib/session';

/** Tab-Leiste nur für angemeldete Nutzer – Gäste sehen sie nie */
export default function CustomerTabs() {
  const { token } = useSession();
  return (
    <BarOver.Provider value={!!token}><Tabs screenOptions={{ headerShown: false }} tabBar={(p: any) => (token ? <TabBar {...p} role="customer" /> : null)}>
      <Tabs.Screen name="index" /><Tabs.Screen name="orders" /><Tabs.Screen name="new" /><Tabs.Screen name="market" /><Tabs.Screen name="messages" /><Tabs.Screen name="profile" /><Tabs.Screen name="discover" /><Tabs.Screen name="alltag" /><Tabs.Screen name="community" /><Tabs.Screen name="gruppen" />
    </Tabs></BarOver.Provider>
  );
}
