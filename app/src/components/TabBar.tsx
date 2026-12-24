/* Tab-Leiste.
 * Kunden: Start · Aufträge · „Anfragen“ · Nachrichten · Profil (Marktplatz vorerst aus, Wunsch Eigentümer
 * 21.12.2026 – mit marketLive() wieder: Aufträge · Markt · Anfragen · Nachrichten · Profil). Erneutes Tippen auf den aktiven
 * Punkt führt zurück zur Übersicht. „Anfragen“ öffnet die Auswahl (Transport = Hauptfunktion; Marktplatz/Dienstleistungen „Bald“).
 * Benachrichtigungen über die Glocke oben rechts (/inbox).
 * Geschäfte (Laden-Konto): Start · Artikel · Reservierungen · Nachrichten · Mein Laden (app/shop).
 * Kuriere: Start · Aufträge · „Lieferfahrt“ · Nachrichten · Profil (mit marketLive() statt Nachrichten: Markt). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C, BLUR, GLASS } from '@/lib/theme';
import { Soon } from './Soon';
import { Glyph, Icon, IconFill, type IconName } from './Icon';
import { MAX_W, Sheet, T } from './ui';
import { useSession } from '@/lib/session';
import { marketLive } from '@/lib/market';

/** Props wie BottomTabBarProps im Expo Router (SDK 58): Tabs werden über navigateToTab(routeKey) gewechselt */
type Props = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void; role: 'customer' | 'driver' | 'shop'; disabled?: string[]; midIdle?: boolean; /** Laden: offene Reservierungen */ desk?: number };

export function TabBar({ state, navigateToTab, role, disabled = [], midIdle, desk }: Props) {
  const insets = useSafeAreaInsets();
  const { showToast, me } = useSession();
  const active = state.routes[state.index]?.name;
  const [pick, setPick] = useState(false);
  const choose = (path: '/customer/request' | '/market/sell' | '/market/sell?kind=wanted' | '/listings') => { setPick(false); router.push(path); };
  const market = marketLive();
  const items: { name: string; label: string; icon: IconName; fill?: 'home' | 'user'; badge?: number }[] = role === 'customer' ? [
    ...(market ? [{ name: 'orders', label: 'Aufträge', icon: 'box' as const }, { name: 'market', label: 'Markt', icon: 'store' as const }]
      : [{ name: 'index', label: 'Start', icon: 'home' as const, fill: 'home' as const }, { name: 'orders', label: 'Aufträge', icon: 'box' as const }]),
    { name: 'new', label: 'Anfragen', icon: 'plusCircle' },
    { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages },
    { name: 'profile', label: 'Profil', icon: 'user', fill: 'user' },
  ] : role === 'shop' ? [
    { name: 'index', label: 'Start', icon: 'home', fill: 'home' },
    { name: 'items', label: 'Artikel', icon: 'tag' },
    { name: 'desk', label: 'Reserviert', icon: 'inbox', badge: desk },
    { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages },
    { name: 'mine', label: 'Mein Laden', icon: 'store' },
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
    <View style={{ paddingTop: 8, paddingHorizontal: 2, paddingBottom: Math.max(insets.bottom, 10) + 4, backgroundColor: C.bar, borderTopWidth: 1, borderTopColor: C.line, ...(GLASS ? { ...BLUR, position: 'absolute' as const, left: 12, right: 12, bottom: 12, paddingBottom: 8, borderRadius: 28, borderWidth: 1, borderColor: C.lineStrong } : null) }}>
    {/* am Computer so breit wie der Inhalt (MAX_W), nicht über den ganzen Bildschirm verteilt */}
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
      {items.map((it, i) => {
        const on = active === it.name, off = disabled.includes(it.name);
        const color = off ? C.disabled : on ? C.iconBlue : C.iconGrey;
        if (i === 2 && role !== 'shop') {
          const idle = role === 'driver' && midIdle && !on;
          const c = off ? C.disabled : on ? C.iconBlue : idle ? C.greyText : C.iconGrey;
          return (
            <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', gap: 2 }} accessibilityRole="button" accessibilityLabel={role === 'customer' ? (market ? 'Anfragen: Transport oder Verkauf' : 'Anfragen: Transport und mehr') : it.label.replace('\n', ' ')}>
              <View style={{ height: 28, justifyContent: 'center' }}><Icon name={it.icon} size={25} color={c} strokeWidth={1.8} /></View>
              <T w={on ? 'semibold' : 'medium'} size={12} color={c} numberOfLines={1}>{it.label}</T>
            </Pressable>
          );
        }
        return (
          <Pressable key={it.name} onPress={() => go(it.name)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityLabel={it.name === 'market' ? 'Marktplatz' : `${it.name === 'desk' ? 'Reservierungen' : it.label}${it.badge ? `, ${it.badge} neu` : ''}`} accessibilityState={{ selected: on, disabled: off }} aria-selected={on}>
            <View style={{ height: 28, justifyContent: 'center' }}>
              {on && it.fill === 'home' ? <Glyph name="home" size={25} color={color} /> : on && it.fill ? <IconFill name="user" size={25} color={color} /> : <Icon name={it.icon} size={25} color={color} strokeWidth={1.8} />}
              {it.badge ? <View style={{ position: 'absolute', top: -2, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><T w="bold" size={10.5} color="#fff" style={{ lineHeight: 12 }}>{it.badge > 99 ? '99+' : it.badge}</T></View> : null}
            </View>
            <T w={on ? 'semibold' : 'medium'} size={12} color={color} numberOfLines={1}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
    </View>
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
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line };
  if (soon) return (
    <View accessibilityLabel={`${title} – bald verfügbar`} style={row}>
      <Icon name={icon} size={22} color={C.greyText} />
      <View style={{ flex: 1 }}><T w="semibold" size={15.5} color={C.greyText}>{title}</T><T size={13.5} color={C.greyText}>{text}</T></View>
      <Soon />
    </View>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [row, pressed && { opacity: 0.7 }]}>
      <Glyph name={icon} size={main ? 30 : 24} />
      <View style={{ flex: 1 }}><T w="bold" size={main ? 17 : 15.5} color={C.navy}>{title}</T><T size={13.5} color={C.muted}>{text}</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}
