import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/TabBar';

export default function CustomerTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p: any) => <TabBar {...p} role="customer" />}>
      <Tabs.Screen name="index" /><Tabs.Screen name="orders" /><Tabs.Screen name="new" /><Tabs.Screen name="messages" /><Tabs.Screen name="profile" />
    </Tabs>
  );
}
