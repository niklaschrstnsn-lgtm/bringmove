/* Rahmen des Prototyps: Hinweisband, Kopfzeilen, Seitenrahmen und Tab-Leiste – gebaut aus den bestehenden BringMove-Bausteinen. */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Screen, T, st } from '@/components/ui';
import { Logo } from '@/components/Start';
import { C } from '@/lib/theme';
import { p } from '../config';
import { PIcon, type ProtoIconName } from './ProtoIcon';
import { finished, useProto } from '../store';

/** Gut sichtbarer Hinweis auf jeder Seite */
export function ProtoBanner() {
  return (
    <View accessibilityLabel="Prototyp mit Beispieldaten – nichts wird wirklich bestellt oder bezahlt" style={{ backgroundColor: C.orangeBg, paddingVertical: 5, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
      <PIcon name="sparkles" size={14} color={C.orange} />
      <T w="semibold" size={12} color={C.orange} center>Prototyp · Beispieldaten · nichts wird wirklich bestellt</T>
    </View>
  );
}

export const goBack = () => (router.canGoBack() ? router.back() : router.replace(p()));

/** Kopf der Hauptseiten: Logo, Kennzeichen „All-in-One“, rechts Aktion */
export function MainHeader({ right }: { right?: ReactNode }) {
  return (
    <View style={[st.header, { borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 58 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Logo height={26} />
        <View style={{ backgroundColor: C.soft, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T w="bold" size={11} color={C.blue} style={{ letterSpacing: 0.4 }}>ALL-IN-ONE</T></View>
      </View>
      {right ?? <Avatar initials="S" size={34} color={C.navySoft} />}
    </View>
  );
}

/** Kopf der Unterseiten mit Zurück-Pfeil */
export function SubHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={[st.header, { justifyContent: 'flex-start', gap: 10, borderBottomWidth: 1, borderBottomColor: C.line }]}>
      <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 44, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }}><PIcon name="back" size={24} /></Pressable>
      <View style={{ flex: 1 }}><T w="bold" size={19} color={C.navy} numberOfLines={1}>{title}</T>{sub ? <T size={13.5} color={C.muted} numberOfLines={1}>{sub}</T> : null}</View>
      {right}
    </View>
  );
}

/** Seite = bestehendes Screen aus ui.tsx + Hinweisband */
export function ProtoScreen({ header, children, footer, bg = C.soft2, gap = 14, scroll = true }: { header: ReactNode; children: ReactNode; footer?: ReactNode; bg?: string; gap?: number; scroll?: boolean }) {
  return <Screen bg={bg} gap={gap} scroll={scroll} header={<><ProtoBanner />{header}</>} footer={footer}>{children}</Screen>;
}

/* ---------- Tab-Leiste (wie components/TabBar.tsx, eigene Ziele) ---------- */
type TabProps = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void };
const TABS: { name: string; label: string; icon: ProtoIconName }[] = [
  { name: 'index', label: 'Start', icon: 'home' },
  { name: 'explore', label: 'Entdecken', icon: 'compass' },
  { name: 'new', label: 'Anliegen', icon: 'sparkles' },
  { name: 'orders', label: 'Aufträge', icon: 'box' },
  { name: 'provider', label: 'Anbieter', icon: 'briefcase' },
];
export function ProtoTabBar({ state, navigateToTab }: TabProps) {
  const insets = useSafeAreaInsets();
  const { orders } = useProto();
  const running = orders.filter(o => !finished(o)).length;
  const active = state.routes[state.index]?.name;
  return (
    <View style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingTop: 8, paddingHorizontal: 2, paddingBottom: Math.max(insets.bottom, 10) + 4, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        {TABS.map((t, i) => {
          const on = active === t.name;
          if (i === 2) return (
            <Pressable key={t.name} onPress={() => router.push(p('/assistant'))} style={{ flex: 1, alignItems: 'center', marginTop: -20, gap: 3 }} accessibilityRole="button" accessibilityLabel="Neues Anliegen mit dem KI-Assistenten">
              <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.blue, shadowColor: C.blue, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 }}>
                <PIcon name={t.icon} size={26} color="#fff" />
              </View>
              <T w="semibold" size={12.5} color={C.navy} center style={{ lineHeight: 15 }}>{t.label}</T>
            </Pressable>
          );
          const route = state.routes.find(r => r.name === t.name);
          const badge = t.name === 'orders' ? running : 0;
          return (
            <Pressable key={t.name} onPress={() => route && navigateToTab(route.key)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityLabel={badge ? `${t.label}, ${badge} laufend` : t.label} accessibilityState={{ selected: on }} aria-selected={on}>
              <View style={{ height: 28, justifyContent: 'center' }}>
                <PIcon name={t.icon} size={25} color={on ? C.blue : C.navy} strokeWidth={on ? 2.4 : 2} />
                {badge ? <View style={{ position: 'absolute', top: -2, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.blue, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><T w="bold" size={10.5} color="#fff" style={{ lineHeight: 12 }}>{badge}</T></View> : null}
              </View>
              <T w={on ? 'bold' : 'semibold'} size={12.5} color={on ? C.blue : C.navy} numberOfLines={1} style={{ letterSpacing: -0.2 }}>{t.label}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Rundes Symbol auf hellblauem Grund (wie die Bereichs-Kacheln der Kundenübersicht) */
export function IconBubble({ name, size = 44, color = C.blue, bg = C.soft }: { name: ProtoIconName; size?: number; color?: string; bg?: string }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><PIcon name={name} size={Math.round(size * 0.55)} color={color} /></View>;
}
