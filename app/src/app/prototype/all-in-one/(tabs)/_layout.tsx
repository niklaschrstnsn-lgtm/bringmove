import { Tabs } from 'expo-router/js-tabs';
import { ProtoTabBar } from '@/prototype/components/Proto';

export default function PrototypeTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props: any) => <ProtoTabBar {...props} />}>
      <Tabs.Screen name="index" /><Tabs.Screen name="explore" /><Tabs.Screen name="orders" /><Tabs.Screen name="provider" />
    </Tabs>
  );
}
