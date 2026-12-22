/* Tab-Leiste.
 * Kunden: Start · Aufträge · großer Mittelknopf „Anfragen“ · Nachrichten · Profil (Marktplatz vorerst aus, Wunsch Eigentümer
 * 21.12.2026 – mit marketLive() wieder: Aufträge · Markt · Anfragen · Nachrichten · Profil). Erneutes Tippen auf den aktiven
 * Punkt führt zurück zur Übersicht. „Anfragen“ öffnet die Auswahl (Transport = Hauptfunktion; Marktplatz/Dienstleistungen „Bald“).
 * Benachrichtigungen über die Glocke oben rechts (/inbox).
 * Kuriere: Start · Aufträge · „Lieferfahrt“ · Nachrichten · Profil (mit marketLive() statt Nachrichten: Markt). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C } from '@/lib/theme';
import { Soon } from './Soon';
import { Icon, IconFill, type IconName } from './Icon';
import { MAX_W, Sheet, T } from './ui';
import { useSession } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { NoTextScale } from '@/lib/view';

/** Props wie BottomTabBarProps im Expo Router (SDK 58): Tabs werden über navigateToTab(routeKey) gewechselt */
type Props = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void; role: 'customer' | 'driver'; disabled?: string[]; midIdle?: boolean };

export function TabBar({ state, navigateToTab, role, disabled = [], midIdle }: Props) {
  const insets = useSafeAreaInsets();
  const { showToast, me } = useSession();
  const active = state.routes[state.index]?.name;
  const [pick, setPick] = useState(false);
  const choose = (path: '/customer/request' | '/market/sell' | '/market/sell?kind=wanted' | '/listings') => { setPick(false); router.push(path); };
  const market = marketLive();
  const items: { name: string; label: string; icon: IconName; fill?: 'home' | 'user'; badge?: number }[] = role === 'customer' ? [
    ...(market ? [{ name: 'orders', label: 'Aufträge', icon: 'box' as const }, { name: 'market', label: 'Markt', icon: 'store' as const }]
      : [{ name: 'index', label: 'Start', icon: 'home' as const, fill: 'home' as const }, { name: 'orders', label: 'Aufträge', icon: 'box' as const }]),
    { name: 'new', label: 'Anfragen', icon: 'plus' },
    { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages },
    { name: 'profile', label: 'Profil', icon: 'user', fill: 'user' },
  ] : [
    { name: 'index', label: 'Start', icon: 'home', fill: 'home' },
    { name: 'orders', label: 'Aufträge', icon: 'box' },
    { name: 'ride', label: 'Lieferfahrt', icon: 'wheel' },
    market ? { name: 'market', label: 'Markt', icon: 'tag' } : { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages },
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
    {/* „Klar & groß“: Tab-Leiste behält ihre Schriftgröße, sonst laufen die Beschriftungen über */}
    <NoTextScale>
    <View style={{ paddingTop: 8, paddingHorizontal: 2, paddingBottom: Math.max(insets.bottom, 10) + 4, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
    {/* am Computer so breit wie der Inhalt (MAX_W), nicht über den ganzen Bildschirm verteilt */}
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
      {items.map((it, i) => {
        const on = active === it.name, off = disabled.includes(it.name);
        const color = off ? C.disabled : on ? C.blue : C.navy;
        if (i === 2) {
          const idle = role === 'driver' && (midIdle || off) && !on;
          return (
            <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', marginTop: -20, gap: 3 }} accessibilityRole="button" accessibilityLabel={role === 'customer' ? (market ? 'Anfragen: Transport oder Verkauf' : 'Anfragen: Transport und mehr') : it.label.replace('\n', ' ')}>
              <View style={[{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.blue, shadowColor: C.navy, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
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
              {it.badge ? <View style={{ position: 'absolute', top: -2, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><T w="bold" size={10.5} color="#fff" style={{ lineHeight: 12 }}>{it.badge > 99 ? '99+' : it.badge}</T></View> : null}
            </View>
            <T w={on ? 'bold' : 'semibold'} size={12.5} color={color} numberOfLines={1} style={{ letterSpacing: -0.2 }}>{it.label}</T>
            <View style={{ height: 3, width: 44, borderRadius: 2, backgroundColor: on ? C.blue : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
    </View>
    </NoTextScale>
    <Sheet visible={pick} onClose={() => setPick(false)} title="Was möchtest du machen?">
      <T color={C.muted}>Wähle aus, wie BringMove dir helfen soll.</T>
      <Choice icon="truck" main title="Transport anfragen" text="Du hast etwas gekauft oder willst etwas bringen lassen – Kuriere aus deiner Region holen es ab und bringen es dir. Ausweis und Selfie jedes Kuriers werden geprüft." onPress={() => choose('/customer/request')} />
      {market && <>
        <Choice icon="tag" title="Artikel verkaufen" text="Stell deinen Gegenstand auf den BringMove-Marktplatz – auf Wunsch mit Lieferung." onPress={() => choose('/market/sell')} />
        <Choice icon="search" title="Gesuch aufgeben" text="Du suchst etwas Bestimmtes? Andere können es dir anbieten." onPress={() => choose('/market/sell?kind=wanted')} />
      </>}
      <Choice icon="car" title="Kurier-Angebote durchstöbern" text="Preise von Kurieren direkt buchen oder anschreiben." onPress={() => choose('/listings')} />
      {!market && <Choice icon="tag" title="Marktplatz" text="Gebrauchtes kaufen und verkaufen – auf Wunsch mit Lieferung." soon />}
      <Choice icon="wrench" title="Dienstleistung buchen" text="Montage, Reinigung, Alltagshilfe." soon />
    </Sheet>
    </>
  );
}

function Choice({ icon, title, text, main, soon, onPress }: { icon: IconName; title: string; text: string; main?: boolean; soon?: boolean; onPress?: () => void }) {
  if (soon) return (
    <View accessibilityLabel={`${title} – bald verfügbar`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.greyBg }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}><Icon name={icon} size={24} color={C.greyText} /></View>
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={16} color={C.greyText}>{title}</T><T size={13.5} color={C.greyText}>{text}</T></View>
      <Soon />
    </View>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: main ? 16 : 14, borderRadius: 18, borderWidth: main ? 0 : 1, borderColor: C.line, backgroundColor: main ? C.navy : '#fff' }, pressed && { opacity: 0.8 }]}>
      <View style={{ width: main ? 50 : 44, height: main ? 50 : 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: main ? C.blue : C.soft }}><Icon name={icon} size={26} color={main ? '#fff' : C.blue} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        {main && <T w="bold" size={11.5} color={C.accent} style={{ letterSpacing: 0.6 }}>HAUPTFUNKTION</T>}
        <T w="bold" size={main ? 18 : 16} color={main ? '#fff' : C.navy}>{title}</T><T size={14} color={main ? '#DCE3F5' : C.muted}>{text}</T>
      </View>
      <Icon name="right" size={20} color={main ? '#fff' : C.navySoft} />
    </Pressable>
  );
}
