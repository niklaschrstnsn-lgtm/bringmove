/* Tab-Leiste.
 * Kunden: Start · Aufträge · „Anfragen“ · Nachrichten · Profil (ohne Community, mit Marktplatz:
 * Aufträge · Markt · Anfragen · Nachrichten · Profil). Erneutes Tippen auf den aktiven
 * Punkt führt zurück zur Übersicht. „Anfragen“ öffnet die Auswahl (Transport = Hauptfunktion; Marktplatz nur, wenn er läuft).
 * Mit Gruppen (useCommunityBar, Vorlage des Eigentümers 25.12.2026): Start · Community · rundes Plus · Nachrichten · Profil, mit Marktplatz
 * Start · Community · Plus · Markt · Nachrichten: immer fünf Punkte (Wunsch Eigentümer 31.12.2026), das Profil steht dann oben rechts (MeButton). Aufträge stehen dann auf der Startseite, im Plus, im Menü und im Profil.
 * Benachrichtigungen über die Glocke oben rechts (/inbox).
 * Geschäfte (Laden-Konto): Start · Artikel · Reservierungen · Nachrichten · Mein Laden (app/shop).
 * Kuriere: Start · Aufträge · „Lieferfahrt“ · Nachrichten · Profil (mit useMarketLive() statt Nachrichten: Markt). */
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C, easy, isDark, isGlass } from '@/lib/theme';
import { Glyph, Icon, IconFill, type IconName } from './Icon';
import { barBottom, BAR_H, MAX_W, Sheet, T } from './ui';
import { useDesk } from '@/lib/desk';
import { useSession } from '@/lib/session';
import { useMarketLive } from '@/lib/market';
import { useServicesLive } from '@/lib/services';
import { useCommunityBar } from '@/lib/groups';
import { CO } from './Community';
import { GlideSpot, useGlide } from './BarGlide';

/** Props wie BottomTabBarProps im Expo Router (SDK 58): Tabs werden über navigateToTab(routeKey) gewechselt */
type Props = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void; role: 'customer' | 'driver' | 'shop'; disabled?: string[]; midIdle?: boolean; /** Laden: offene Reservierungen */ desk?: number };

/** Leicht durchsichtig mit Weichzeichner, bei Glas am stärksten; ohne Weichzeichner (Store-App) deutlich dichter, damit die Schrift lesbar bleibt */
const barFill = (): object => {
  const rgb = isDark() ? '26,34,54' : '255,255,255';
  return Platform.OS === 'web' ? { backgroundColor: `rgba(${rgb},${isGlass() ? 0.62 : 0.8})`, backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)' } : { backgroundColor: `rgba(${rgb},0.95)` };
};

export function TabBar({ state, navigateToTab, role, disabled = [], midIdle, desk }: Props) {
  const insets = useSafeAreaInsets();
  const { showToast, me } = useSession();
  const community = useCommunityBar() && role === 'customer', at = state.routes[state.index]?.name;
  const [pick, setPick] = useState(false);
  const choose = (path: '/customer/request' | '/market/sell' | '/market/sell?kind=wanted' | '/listings' | '/groups/write/neu' | '/helfer' | '/customer/orders') => { setPick(false); if (path === '/customer/orders') router.navigate(path); else router.push(path as any); };
  const market = useMarketLive(), active = !community ? at : at === 'gruppen' ? 'community' : ['community', 'messages', 'profile', ...(market ? ['market'] : [])].includes(at) ? at : 'index', helpers = useServicesLive(), width = useWindowDimensions().width, slim = width < 350;
  const fit = width < 430 && { flexBasis: 'auto' as const }; // schmale Handys: jeder Punkt so breit wie sein Wort, „Nachrichten“ muss ganz hineinpassen
  const deskOn = useDesk(), row = useRef<ComponentRef<typeof View>>(null);
  const items: { name: string; label: string; icon: IconName; fill?: 'home' | 'user' | 'team'; badge?: number }[] = community ? [
    { name: 'index', label: 'Start', icon: 'home', fill: 'home' }, { name: 'community', label: 'Community', icon: 'team', fill: 'team' }, { name: 'new', label: '', icon: 'plus' }, ...(market ? [{ name: 'market', label: 'Markt', icon: 'store' as const }] : []),
    { name: 'messages', label: 'Nachrichten', icon: 'msg', badge: me?.unreadMessages }, ...(market ? [] : [{ name: 'profile', label: 'Profil', icon: 'user' as const, fill: 'user' as const }]),
  ] : role === 'customer' ? [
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
    const target = role === 'customer' && name === active && name !== 'community' && !(community && name === 'market') ? 'index' : name;
    const route = state.routes.find(r => r.name === target);
    if (route) navigateToTab(route.key);
  };
  const { glide, over } = useGlide(items.map(i => i.name), active, go);
  if (deskOn && role === 'shop') return null; // am Computer steht das Menü oben (DeskBar)
  if (easy.on && role === 'customer') return <EasyBar state={state} navigateToTab={navigateToTab} unread={me?.unreadMessages} bottom={insets.bottom} />;
  return (
    <>
    <View style={!easy.on ? { position: 'absolute', left: 10, right: 10, bottom: barBottom(insets.bottom), height: BAR_H, justifyContent: 'center', paddingHorizontal: width < 350 ? 4 : 10, borderRadius: 32, borderWidth: 1, borderColor: C.line, maxWidth: MAX_W, marginHorizontal: 'auto', shadowColor: '#0B1F5B', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, ...barFill() } : { paddingTop: 8, paddingHorizontal: 2, paddingBottom: Math.max(insets.bottom, 10) + 4, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line }}>
    {/* am Computer so breit wie der Inhalt (MAX_W), nicht über den ganzen Bildschirm verteilt */}
    <View ref={row} {...glide.pan.panHandlers} onLayout={e => glide.bar(row.current, e.nativeEvent.layout.width)} accessibilityRole="tablist" accessibilityLabel="Hauptnavigation" style={[{ flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none' } as object)]}>
      {!easy.on && <GlideSpot glide={glide} />}
      {items.map((it, i) => {
        const press = () => { if (glide.justMoved()) return; glide.go(it.name); go(it.name); }, spot = { onLayout: (e: LayoutChangeEvent) => glide.spot(it.name, { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }) };
        const on = (over ?? active) === it.name, off = disabled.includes(it.name);
        const color = off ? C.disabled : on ? (community ? CO.blue : C.iconBlue) : C.iconGrey;
        if (it.name === 'new' && community) return <Pressable key={it.name} {...spot} onPress={press} accessibilityRole="tab" accessibilityState={{ selected: false }} accessibilityLabel="Anfragen: Transport, Beitrag und mehr" style={[{ flex: 1, alignItems: 'center', alignSelf: 'center' }, fit]}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: CO.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={26} color="#fff" strokeWidth={2.4} /></View></Pressable>;
        if (i === 2 && role !== 'shop' && !community) {
          const idle = role === 'driver' && midIdle && !on;
          const c = off ? C.disabled : on ? C.iconBlue : idle ? C.greyText : C.iconGrey;
          return (
            <Pressable key={it.name} {...spot} onPress={press} style={[{ flex: 1, alignItems: 'center', gap: 2 }, fit]} accessibilityRole="tab" accessibilityState={{ selected: active === it.name, disabled: off }} aria-selected={active === it.name} accessibilityLabel={role === 'customer' ? (market ? 'Anfragen: Transport oder Verkauf' : 'Anfragen: Transport und mehr') : it.label.replace('\n', ' ')}>
              <View style={{ height: 28, justifyContent: 'center' }}><Icon name={it.icon} size={25} color={c} strokeWidth={1.8} /></View>
              <T w={on ? 'semibold' : 'medium'} size={slim ? 11 : 12} color={c} numberOfLines={1}>{it.label}</T>
            </Pressable>
          );
        }
        return (
          <Pressable key={it.name} {...spot} onPress={press} style={[{ flex: 1, alignItems: 'center', gap: 3 }, fit]} accessibilityRole="tab" accessibilityLabel={it.name === 'market' ? 'Marktplatz' : `${it.name === 'desk' ? 'Reservierungen' : it.label}${it.badge ? `, ${it.badge} neu` : ''}`} accessibilityState={{ selected: active === it.name, disabled: off }} aria-selected={active === it.name}>
            <View style={{ height: 28, justifyContent: 'center' }}>
              {on && it.fill === 'team' ? <Glyph name="teamFill" size={22} color={color} /> : on && it.fill === 'home' ? <Glyph name="home" size={25} color={color} /> : on && it.fill ? <IconFill name="user" size={25} color={color} /> : <Icon name={it.icon} size={25} color={color} strokeWidth={1.8} />}
              {it.badge ? <View style={{ position: 'absolute', top: -2, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.redFill, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><T w="bold" size={10.5} color="#fff" style={{ lineHeight: 12 }}>{it.badge > 99 ? '99+' : it.badge}</T></View> : null}
            </View>
            <T w={on ? 'semibold' : 'medium'} size={slim ? 11 : 12} color={color} numberOfLines={1}>{it.label}</T>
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
      {helpers && <Choice icon="wrench" title="Helfer anfragen" text="Möbelaufbau, Tragehilfe oder Gartenhilfe: Helfer nennen dir einen festen Preis." onPress={() => choose('/helfer')} />}
      <Choice icon="car" title="Kurier-Angebote durchstöbern" text="Preise von Kurieren direkt buchen oder anschreiben." onPress={() => choose('/listings')} />
      {community && <><Choice icon="pencil" title="Beitrag schreiben" text="Etwas verschenken, anbieten, suchen oder um Hilfe bitten, in einer deiner Gruppen." onPress={() => choose('/groups/write/neu')} />
        <Choice icon="box" title="Meine Aufträge" text="Laufende und frühere Aufträge ansehen." onPress={() => choose('/customer/orders')} /></>}
    </Sheet>
    </>
  );
}

/** Leiste der einfachen Ansicht (Vorlage des Eigentümers): vier Punkte mit großer Schrift, jeder so breit wie sein Wort, der aktive auf Mint. „Hilfe im Alltag“ und das Konto gehören zu Start. */
function EasyBar({ state, navigateToTab, unread, bottom }: Pick<Props, 'state' | 'navigateToTab'> & { unread?: number; bottom: number }) {
  const at = state.routes[state.index]?.name, active = ['discover', 'messages', 'orders'].includes(at) ? at : 'index';
  const items: { name: string; label: string; icon: IconName }[] = [{ name: 'index', label: 'Start', icon: 'home' }, { name: 'discover', label: 'Entdecken', icon: 'search' }, { name: 'messages', label: 'Nachrichten', icon: 'msg' }, { name: 'orders', label: 'Aufträge', icon: 'box' }];
  const narrow = useWindowDimensions().width < 350;
  return <View style={{ paddingTop: 6, paddingHorizontal: 4, paddingBottom: Math.max(bottom, 8) + 2, backgroundColor: C.page, borderTopWidth: 1, borderTopColor: C.line }}><View accessibilityRole="tablist" accessibilityLabel="Hauptnavigation" style={{ flexDirection: 'row', width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
    {items.map(it => { const on = active === it.name, n = it.name === 'messages' ? unread : 0;
      return <Pressable key={it.name} onPress={() => { const r = state.routes.find(x => x.name === it.name); if (r && at !== it.name) navigateToTab(r.key); }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={(it.name === 'orders' ? 'Meine Aufträge' : it.label) + (n ? `, ${n} neu` : '')}
        style={{ flexGrow: 1, flexBasis: 'auto', alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 14, backgroundColor: on ? C.soft : 'transparent' }}>
        <View>{it.name === 'index' ? <Glyph name="home" size={27} color={on ? C.green : C.navy} /> : <Icon name={it.icon} size={27} color={on ? C.green : C.navy} strokeWidth={2.1} />}
          {n ? <View style={{ position: 'absolute', top: -4, right: -12, minWidth: 21, height: 21, borderRadius: 11, backgroundColor: C.redFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T w="bold" size={11} color="#fff">{n > 9 ? '9+' : n}</T></View> : null}</View>
        <T w={on ? 'bold' : 'semibold'} size={narrow ? 12.5 : 14} color={C.navy} numberOfLines={1}>{it.label}</T></Pressable>; })}</View></View>;
}

function Choice({ icon, title, text, main, onPress }: { icon: IconName; title: string; text: string; main?: boolean; onPress: () => void }) {
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line };
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [row, pressed && { opacity: 0.7 }]}>
      <Glyph name={icon} size={main ? 30 : 24} />
      <View style={{ flex: 1 }}><T w="bold" size={main ? 17 : 15.5} color={C.navy}>{title}</T><T size={13.5} color={C.muted}>{text}</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}
