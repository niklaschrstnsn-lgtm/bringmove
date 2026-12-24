import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/TabBar';
import { useMyShop } from '@/components/ShopManage';
import { shopsLive } from '@/lib/shops';

export default function ShopTabs() {
  const open = useMyShop(shopsLive()).data?.extras?.openReservations ?? 0;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p: any) => <TabBar {...p} role="shop" desk={open} />}>
      <Tabs.Screen name="index" /><Tabs.Screen name="items" /><Tabs.Screen name="desk" /><Tabs.Screen name="messages" /><Tabs.Screen name="mine" />
    </Tabs>
  );
}
