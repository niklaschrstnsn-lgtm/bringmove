/* Tab-Leiste: Start · Aufträge · großer Mittelknopf · Markt · Nachrichten · Profil
 * „Markt“ ist kein eigener Tab, sondern öffnet den Marktplatz (/market) über den Tabs – wie „Transport anfragen“. */
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C } from '@/lib/theme';
import { Icon, IconFill, type IconName } from './Icon';
import { T } from './ui';
import { useSession } from '@/lib/session';

/** Props wie BottomTabBarProps im Expo Router (SDK 58): Tabs werden über navigateToTab(routeKey) gewechselt */
type Props = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void; role: 'customer' | 'driver'; disabled?: string[]; midIdle?: boolean };

export function TabBar({ state, navigateToTab, role, disabled = [], midIdle }: Props) {
  const insets = useSafeAreaInsets();
  const { me, showToast } = useSession();
  const active = state.routes[state.index]?.name;
  const items: { name: string; label: string; icon: IconName; fill?: 'home' | 'user' }[] = [
    { name: 'index', label: 'Start', icon: 'home', fill: 'home' },
    { name: 'orders', label: 'Aufträge', icon: 'box' },
    { name: role === 'customer' ? 'new' : 'ride', label: role === 'customer' ? 'Transport\nanfragen' : 'Meine\nFahrt', icon: role === 'customer' ? 'plus' : 'wheel' },
    { name: 'market', label: 'Markt', icon: 'tag' },
    { name: 'messages', label: 'Nachrichten', icon: 'msg' },
    { name: 'profile', label: 'Profil', icon: 'user', fill: 'user' },
  ];
  const go = (name: string) => {
    if (disabled.includes(name)) { showToast({ title: 'Aktuell nicht verfügbar', text: 'Erst nach erfolgreicher Prüfung möglich.' }); return; }
    if (name === 'new') { router.push('/customer/request'); return; }
    if (name === 'market') { router.push('/market'); return; }
    const route = state.routes.find(r => r.name === name);
    if (route) navigateToTab(route.key);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingTop: 8, paddingHorizontal: 6, paddingBottom: Math.max(insets.bottom, 10) + 4, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
      {items.map((it, i) => {
        const on = active === it.name, off = disabled.includes(it.name);
        const color = off ? C.disabled : on ? C.blue : C.navySoft;
        if (i === 2) {
          const idle = role === 'driver' && (midIdle || off) && !on;
          return (
            <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', marginTop: -20, gap: 3 }} accessibilityRole="button" accessibilityLabel={it.label.replace('\n', ' ')}>
              <View style={[{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.blue, shadowColor: C.blue, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
                idle && { backgroundColor: '#fff', borderWidth: 2, borderColor: off ? '#DDE2EC' : '#C8D0E2', shadowOpacity: 0 }]}>
                <Icon name={it.icon} size={30} color={idle ? (off ? C.disabled : C.navySoft) : '#fff'} />
              </View>
              <T w={idle ? 'medium' : 'semibold'} size={12.5} color={off ? C.disabled : idle ? C.navySoft : C.navy} center style={{ lineHeight: 15 }}>{it.label}</T>
            </Pressable>
          );
        }
        const badge = it.name === 'messages' ? me?.unreadMessages ?? 0 : 0;
        return (
          <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityLabel={it.name === 'market' ? 'Marktplatz' : it.name === 'messages' ? 'Nachrichten' : it.label} accessibilityState={{ selected: on, disabled: off }}>
            <View style={{ height: 28, justifyContent: 'center' }}>
              {on && it.fill ? <IconFill name={it.fill} size={25} color={color} /> : <Icon name={it.icon} size={25} color={color} />}
              {badge > 0 && <View style={{ position: 'absolute', top: -6, right: -12, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: C.blue, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{badge}</T></View>}
            </View>
            <T w="medium" size={11.5} color={color}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
