/* Rahmen des Prototyps: Hinweisband, Kopfzeilen, Seitenrahmen und Tab-Leiste – gebaut aus den bestehenden BringMove-Bausteinen. */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Card, Screen, T, Toggle, st } from '@/prototype/kit/ui';
import { Logo } from '@/prototype/kit/Logo';
import { C } from '@/lib/theme';
import { p } from '../config';
import { PIcon, type ProtoIconName } from './ProtoIcon';
import { finished, useProto, type ChatMsg, type Who } from '../store';
import { hm } from '@/lib/format';
import { AI_NOTE, AUTO_NOTE } from '../ai/messages';
import { STAGE_LABEL, type Stage } from '../data/categories';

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

/** Schalter: Laden, Fahrer, Monteur und Verkäufer handeln von selbst (nur Prototyp) */
export function AutoSwitch() {
  const { auto, setAuto } = useProto();
  return (
    <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
      <PIcon name="users" size={22} color={C.blue} />
      <View style={{ flex: 1 }}>
        <T w="semibold" size={14.5} color={C.navy}>Beteiligte automatisch simulieren</T>
        <T size={12.5} color={C.muted}>{auto ? 'Laden, Fahrer und Anbieter reagieren gleich von selbst. Ausschalten, um jeden Schritt selbst zu klicken.' : 'Aus: Du klickst jeden Schritt selbst – hier oder in der Ansicht des Anbieters.'}</T>
      </View>
      <Toggle value={auto} onChange={setAuto} label="Beteiligte automatisch simulieren" />
    </Card>
  );
}

const WHO_LABEL: Record<Who, string> = { shop: 'Geschäft', driver: 'Fahrer', provider: 'Monteur', seller: 'Verkäufer' };
const WHO_ICON: Record<Who, ProtoIconName> = { shop: 'store', driver: 'truck', provider: 'wrench', seller: 'tag' };
/** Nachrichten der simulierten Beteiligten zu einem Auftrag */
export function ChatFeed({ chat }: { chat?: ChatMsg[] }) {
  if (!chat?.length) return <T size={13.5} color={C.muted}>Noch keine Nachrichten – sobald jemand reagiert, steht es hier.</T>;
  return (
    <View style={{ gap: 8 }}>
      {chat.map((m, i) => m.mine ? (
        <View key={`${m.at}-${i}`} style={{ alignSelf: 'flex-end', maxWidth: '86%', alignItems: 'flex-end', gap: 3 }} accessibilityLabel={`Deine Nachricht an ${WHO_LABEL[m.who]}`}>
          <View style={{ backgroundColor: C.blue, borderRadius: 14, borderTopRightRadius: 4, paddingHorizontal: 12, paddingVertical: 8 }}><T size={14} color="#fff">{m.text}</T></View>
          <T size={11.5} color={C.muted}>{`${hm(m.at)} · an ${WHO_LABEL[m.who]}${m.ai ? ` · ${AI_NOTE}` : ''}${m.ai === 'auto' ? ` · ${AUTO_NOTE}` : ''} · simuliert`}</T>
        </View>
      ) : (
        <View key={`${m.at}-${i}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}><PIcon name={WHO_ICON[m.who]} size={15} color={C.blue} /></View>
          <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: 14, borderTopLeftRadius: 4, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 8, gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T w="semibold" size={12.5} color={C.navy}>{m.name}</T><T size={11.5} color={C.muted}>{hm(m.at)} · simuliert</T></View>
            <T size={14}>{m.text}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Etikett, damit Vision und Startumfang nicht verwechselt werden */
export function StageTag({ stage, small }: { stage: Stage; small?: boolean }) {
  const c = { start: { bg: C.soft, fg: C.navy }, later: { bg: C.greyBg, fg: C.greyText }, vision: { bg: '#F3E8FF', fg: '#6B21A8' } }[stage];
  return <View style={{ alignSelf: 'flex-start', backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: small ? 7 : 9, paddingVertical: small ? 2 : 3 }}><T w="semibold" size={small ? 10.5 : 11.5} color={c.fg}>{STAGE_LABEL[stage]}</T></View>;
}
