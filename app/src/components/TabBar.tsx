/* Tab-Leiste.
 * Kunden: Aufträge · Markt · großer Mittelknopf „Anfragen“ · Nachrichten · Profil. Die Übersicht (index) steht nicht in der Leiste:
 * dort ist kein Punkt aktiv; erneutes Tippen auf den aktiven Punkt führt zurück zur Übersicht. „Anfragen“ öffnet die Auswahl
 * Transport anfragen / Artikel verkaufen. Benachrichtigungen im Postfach oben rechts (/inbox).
 * Fahrer: Start · Aufträge · „Meine Fahrt“ · Markt · Profil, Nachrichten + Benachrichtigungen im Postfach oben rechts.
 * „Markt“ ist ein eigener Tab ((tabs)/market) – die Leiste bleibt im Marktplatz sichtbar. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C } from '@/lib/theme';
import { Icon, IconFill, type IconName } from './Icon';
import { MAX_W, Sheet, T } from './ui';
import { useSession } from '@/lib/session';

/** Props wie BottomTabBarProps im Expo Router (SDK 58): Tabs werden über navigateToTab(routeKey) gewechselt */
type Props = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void; role: 'customer' | 'driver'; disabled?: string[]; midIdle?: boolean };

export function TabBar({ state, navigateToTab, role, disabled = [], midIdle }: Props) {
  const insets = useSafeAreaInsets();
  const { showToast, me } = useSession();
  const active = state.routes[state.index]?.name;
  const [pick, setPick] = useState(false);
  const choose = (path: '/customer/request' | '/market/sell' | '/market/sell?kind=wanted') => { setPick(false); router.push(path); };
  const items: { name: string; label: string; icon: IconName; fill?: 'home' | 'user'; badge?: number }[] = role === 'customer' ? [
    { name: 'orders', label: 'Aufträge', icon: 'box' },
    { name: 'market', label: 'Markt', icon: 'store' },
    { name: 'new', label: 'Anfragen', icon: 'plus' },
    { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages },
    { name: 'profile', label: 'Profil', icon: 'user', fill: 'user' },
  ] : [
    { name: 'index', label: 'Start', icon: 'home', fill: 'home' },
    { name: 'orders', label: 'Aufträge', icon: 'box' },
    { name: 'ride', label: 'Meine\nFahrt', icon: 'wheel' },
    { name: 'market', label: 'Markt', icon: 'tag' },
    { name: 'profile', label: 'Profil', icon: 'user', fill: 'user' },
  ];
  const go = (name: string) => {
    if (disabled.includes(name)) { showToast({ title: 'Aktuell nicht verfügbar', text: 'Erst nach erfolgreicher Prüfung möglich.' }); return; }
    if (name === 'new') { setPick(true); return; }
    // Kunden: aktiven Punkt erneut antippen → zurück zur Übersicht
    const target = role === 'customer' && name === active ? 'index' : name;
    const route = state.routes.find(r => r.name === target);
    if (route) navigateToTab(route.key);
  };
  return (
    <>
    <View style={{ paddingTop: 8, paddingHorizontal: 2, paddingBottom: Math.max(insets.bottom, 10) + 4, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
    {/* am Computer so breit wie der Inhalt (MAX_W), nicht über den ganzen Bildschirm verteilt */}
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
      {items.map((it, i) => {
        const on = active === it.name, off = disabled.includes(it.name);
        const color = off ? C.disabled : on ? C.blue : C.navy;
        if (i === 2) {
          const idle = role === 'driver' && (midIdle || off) && !on;
          return (
            <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', marginTop: -20, gap: 3 }} accessibilityRole="button" accessibilityLabel={role === 'customer' ? 'Anfragen: Transport oder Verkauf' : it.label.replace('\n', ' ')}>
              <View style={[{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.blue, shadowColor: C.blue, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
                idle && { backgroundColor: '#fff', borderWidth: 2, borderColor: off ? '#DDE2EC' : '#C8D0E2', shadowOpacity: 0 }]}>
                <Icon name={it.icon} size={30} color={idle ? (off ? C.disabled : C.navySoft) : '#fff'} />
              </View>
              <T w={idle ? 'medium' : 'semibold'} size={12.5} color={off ? C.disabled : idle ? C.navySoft : C.navy} center style={{ lineHeight: 15 }}>{it.label}</T>
            </Pressable>
          );
        }
        return (
          <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityLabel={it.name === 'market' ? 'Marktplatz' : it.badge ? `${it.label}, ${it.badge} neu` : it.label} accessibilityState={{ selected: on, disabled: off }} aria-selected={on}>
            <View style={{ height: 28, justifyContent: 'center' }}>
              {on && it.fill ? <IconFill name={it.fill} size={25} color={color} /> : <Icon name={it.icon} size={25} color={color} />}
              {it.badge ? <View style={{ position: 'absolute', top: -2, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.blue, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><T w="bold" size={10.5} color="#fff" style={{ lineHeight: 12 }}>{it.badge > 99 ? '99+' : it.badge}</T></View> : null}
            </View>
            <T w={on ? 'bold' : 'semibold'} size={12.5} color={color} numberOfLines={1} style={{ letterSpacing: -0.2 }}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
    </View>
    <Sheet visible={pick} onClose={() => setPick(false)} title="Was möchtest du machen?">
      <T color={C.muted}>Wähle aus, wie BringMove dir helfen soll.</T>
      <Choice icon="truck" main title="Transport anfragen" text="Du hast etwas gekauft oder willst etwas bringen lassen – geprüfte Kuriere holen es ab und liefern." onPress={() => choose('/customer/request')} />
      <Choice icon="tag" title="Artikel verkaufen" text="Stell deinen Gegenstand auf den BringMove-Marktplatz – auf Wunsch mit Lieferung." onPress={() => choose('/market/sell')} />
      <Choice icon="search" title="Gesuch aufgeben" text="Du suchst etwas Bestimmtes? Andere können es dir anbieten." onPress={() => choose('/market/sell?kind=wanted')} />
    </Sheet>
    </>
  );
}

function Choice({ icon, title, text, main, onPress }: { icon: IconName; title: string; text: string; main?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: main ? 2 : 1, borderColor: main ? C.blue : C.line, backgroundColor: main ? C.soft : '#fff' }, pressed && { opacity: 0.75 }]}>
      <View style={{ width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: main ? C.blue : C.soft }}><Icon name={icon} size={26} color={main ? '#fff' : C.blue} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        {main && <T w="bold" size={11.5} color={C.blue} style={{ letterSpacing: 0.6 }}>HAUPTFUNKTION</T>}
        <T w="bold" size={17} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T>
      </View>
      <Icon name="right" size={20} color={C.navySoft} />
    </Pressable>
  );
}
