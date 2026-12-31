import { Tabs } from 'expo-router/js-tabs';
import { BarOver } from '@/components/ui';
import { TabBar } from '@/components/TabBar';
import { useMyShop } from '@/components/ShopManage';
import { useDesk } from '@/lib/desk';
import { shopsLive } from '@/lib/shops';

export default function ShopTabs() {
  const open = useMyShop(shopsLive()).data?.extras?.openReservations ?? 0;
  const over = !useDesk();
  return (
    <BarOver.Provider value={over}><Tabs screenOptions={{ headerShown: false }} tabBar={(p: any) => <TabBar {...p} role="shop" desk={open} />}>
      <Tabs.Screen name="index" /><Tabs.Screen name="items" /><Tabs.Screen name="desk" /><Tabs.Screen name="messages" /><Tabs.Screen name="mine" />
    </Tabs></BarOver.Provider>
  );
}
