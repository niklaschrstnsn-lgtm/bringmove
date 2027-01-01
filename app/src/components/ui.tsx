/* BringMove UI-Bausteine */
import { Children, createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { PullMark, usePull } from './Pull';
import { ActivityIndicator, Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, RefreshControl, type ImageProps, type ImageSourcePropType, type StyleProp, type TextProps, type ViewStyle, type KeyboardTypeOptions, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Polyline, Rect } from 'react-native-svg';
import { router, usePathname } from 'expo-router';
import { C, F, R, easy, onTheme, shadow, paint, pen, line, ground } from '@/lib/theme';
import { useLook } from '@/lib/look';
import { sie } from '@/lib/sie';
import { Glyph, Icon, IconFill, type IconName } from './Icon';
import { useMarketLive } from '@/lib/market';
import { useSession } from '@/lib/session';
import { DESK_W, useDesk } from '@/lib/desk';
import { PulseDot, useSheetMotion, Knob, Pop, Shake } from './anim';

/* ---------- Text ---------- */
type W = 'regular' | 'medium' | 'semibold' | 'bold' | 'extrabold';
/** Schriftgröße: in der einfachen Ansicht größer, Kleingedrucktes am meisten */
export const fs = (n: number) => !easy.on ? n : n <= 12 ? n + 1.5 : n < 22 ? Math.max(16, Math.round(n * 1.16 * 2) / 2) : n + 3;
/** Ansicht „Einfach & groß“: überall „Sie“ statt „du“ (lib/sie.ts). Auch für Vorlesetexte und Platzhalter */
export const say = <V extends string | undefined>(text: V): V => (easy.on && text ? sie(text) as V : text);
const isText = (c: ReactNode): boolean => typeof c === 'string' || typeof c === 'number' || (Array.isArray(c) && c.every(x => x == null || typeof x === 'boolean' || isText(x)));
const plainText = (c: ReactNode): string => Array.isArray(c) ? c.map(plainText).join('') : typeof c === 'string' || typeof c === 'number' ? String(c) : '';
const formal = (c: ReactNode): ReactNode => isText(c) ? sie(plainText(c)) : Children.map(c, x => typeof x === 'string' ? sie(x) : x);
/** raw = von anderen Menschen geschrieben (Nachrichten, Bewertungen, „Über mich“ …): nie umformulieren */
export function T({ w = 'regular', size: base = 15, color = C.ink, style, center, raw, children, accessibilityLabel, ...p }: TextProps & { w?: W; size?: number; color?: string; center?: boolean; raw?: boolean }) {
  // Bricolage (extrabold) hat hohe Großbuchstaben: etwas Luft oben, sonst schneidet eine enge Zeilenhöhe das „K“ an
  const size = fs(base);
  return <Text {...p} accessibilityLabel={raw ? accessibilityLabel : say(accessibilityLabel)} style={[{ fontFamily: F[w], fontSize: size, color, lineHeight: Math.round(size * 1.35) }, w === 'extrabold' && { paddingTop: Math.max(2, Math.round(size * 0.08)) }, center && { textAlign: 'center' }, style, easy.on && { lineHeight: Math.round(size * 1.32) }]}>{easy.on && !raw ? formal(children) : children}</Text>;
}
export const H1 = (p: { children: ReactNode; style?: any }) => <T w="bold" size={24} color={C.navy} style={[{ letterSpacing: -0.3, lineHeight: 30 }, p.style]}>{p.children}</T>;

/* ---------- Layout ---------- */
export const MAX_W = 720;
/** Fehlerhafte Felder melden sich hier an, damit die Seite zum ersten springen kann (Screen: errorTick) */
type ViewRef = ComponentRef<typeof View>;
type ErrorSpot = { view: RefObject<ViewRef | null>; above: number };
const ErrorSpots = createContext<RefObject<Set<ErrorSpot>> | null>(null);
/** above = so viel Platz bleibt über der Stelle sichtbar (Beschriftung oder die Auswahl, zu der die Meldung gehört) */
export function useErrorSpot(on: boolean, above: number) {
  const spots = useContext(ErrorSpots), view = useRef<ViewRef>(null);
  useEffect(() => {
    if (!on || !spots) return;
    const set = spots.current, spot = { view, above };
    set.add(spot);
    return () => { set.delete(spot); };
  }, [on, above, spots]);
  return view;
}
/** Die untere Leiste schwebt rund über der Seite (TabBar), in jedem Design außer „Einfach & groß“. Seiten mit Leiste lassen dafür unten Platz. */
export const BarOver = createContext(false);
export const BAR_H = 64;
export const barBottom = (inset: number) => Math.max(inset, 8) + 4;
export function Screen({ header, children, footer, scroll = true, padded = true, onRefresh, refreshing = false, gap = 14, bg, bleed = false, errorTick = 0, wide = false }: {
  /** Am Computer die ganze Breite nutzen (nur Bereich für Geschäfte, lib/desk.ts) */ wide?: boolean;
  /** Bei jeder Erhöhung springt die Seite zum ersten Feld mit Fehlermeldung */ errorTick?: number;
  header?: ReactNode; children: ReactNode; footer?: ReactNode; scroll?: boolean; padded?: boolean; onRefresh?: () => void; refreshing?: boolean; gap?: number; bg?: string; /** Kopfbild bis ganz oben (Statusleiste), Seite kümmert sich selbst um den Abstand */ bleed?: boolean;
}) {
  const insets = useSafeAreaInsets(), desk = useDesk(), room = useContext(BarOver) && !easy.on ? BAR_H + barBottom(insets.bottom) + 8 : 0, max = wide && desk ? DESK_W : MAX_W;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null), top = useRef<ViewRef>(null), spots = useRef<Set<ErrorSpot>>(new Set());
  useEffect(() => {
    if (!errorTick) return;
    const y = (v: ViewRef | null) => new Promise<number>(done => { if (v) v.measureInWindow((_x, py) => done(py)); else done(Infinity); });
    const t = setTimeout(async () => { // kurz warten: zugeklappte Bereiche öffnen sich erst
      const start = await y(top.current), all = await Promise.all([...spots.current].map(async s => (await y(s.view.current)) - start - s.above));
      const first = Math.min(...all);
      if (Number.isFinite(first)) scroller.current?.scrollTo({ y: Math.max(0, first), animated: true });
    }, 60);
    return () => clearTimeout(t);
  }, [errorTick]);
  // Am Computer: Inhalt mittig und höchstens MAX_W breit (wie eine App-Spalte), auf dem Handy volle Breite
  const pull = usePull(scroller, scroll, onRefresh);
  const content = { paddingHorizontal: padded ? 20 : 0, paddingTop: bleed ? 0 : 4, paddingBottom: 28 + (footer ? 0 : room || insets.bottom), gap, width: '100%' as const, maxWidth: max, alignSelf: 'center' as const };
  return (
    <KeyboardAvoidingView style={{ flex: 1, ...(bg ? { backgroundColor: bg } : ground()) }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: bleed ? 0 : insets.top, backgroundColor: C.page }}><View style={{ width: '100%', maxWidth: max, alignSelf: 'center' }}>{header}</View></View>
      {scroll ? (<View style={{ flex: 1 }}>
        <PullMark {...pull} />
        <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          refreshControl={Platform.OS === 'web' ? undefined : <RefreshControl refreshing={refreshing || pull.busy} onRefresh={pull.reload} tintColor={C.blue} />}><View ref={top} style={{ position: 'absolute', top: 0 }} /><ErrorSpots.Provider value={spots}>{children}</ErrorSpots.Provider></ScrollView></View>
      ) : <View style={[{ flex: 1 }, content]}>{children}</View>}
      <ToastView footer={!!footer} room={footer ? 0 : room} />
      {footer ? <View style={[st.footer, { paddingBottom: 14 + (room || insets.bottom) }]}><View style={{ width: '100%', maxWidth: MAX_W - 40, alignSelf: 'center', gap: 6 }}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  );
}

export function HeaderMain({ role, title }: { role: 'customer' | 'driver'; title?: string }) {
  const { C, st, neo } = useKit();
  const { me, token } = useSession();
  if (neo && token) return <HeaderTitle title={title ?? (role === 'driver' ? 'Kurierbereich' : 'BringMove')} right={<Bell />} />;
  const left = role === 'customer'
    ? <View><View style={st.row}><T size={13}>Servicegebiet </T><Icon name="down" size={12} color={C.ink} /></View><View style={[st.row, { gap: 4 }]}><IconFill name="pin" size={17} /><T w="bold" size={16} color={C.navy}>Deutschland</T></View></View>
    : <View style={[st.row, { gap: 8 }]}><Icon name="wheel" size={26} color={C.blue} /><T w="bold" size={17} color={C.navy}>Kurierbereich</T></View>;
  if (!token) return <View style={st.header}>{left}<Pressable accessibilityRole="button" onPress={() => router.push(`/login?role=${role}`)} style={st.pillBtn}><T w="semibold" size={16} color="#fff">Anmelden</T></Pressable></View>;
  return (
    <View style={st.header}>{left}
      <View style={[st.row, { gap: 14 }]}><Bell />
        <Pressable accessibilityRole="button" onPress={() => router.push(role === 'customer' ? '/customer/profile' : '/driver/profile')} accessibilityLabel="Profil öffnen" style={st.avatar}>{me?.avatarUrl ? <Photo source={{ uri: me.avatarUrl }} style={{ width: 38, height: 38, borderRadius: 19 }} /> : <T w="bold" size={17} color="#fff">{me?.firstName?.[0] ?? ''}</T>}</Pressable>
      </View>
    </View>
  );
}
/** Glocke oben rechts: nur Benachrichtigungen, weil „Nachrichten“ unten in der Leiste steht. Nur bei Kurieren mit useMarketLive() (dann Markt statt Nachrichten) Umschlag mit allem Ungelesenen. `count` wird nicht mehr gebraucht. */
export function Bell(_: { count?: number }) {
  const { me } = useSession(), market = useMarketLive();
  const customer = me?.role === 'customer' || !market;
  const n = (customer ? 0 : me?.unreadMessages ?? 0) + (me?.unreadNotifications ?? 0);
  return <Pressable onPress={() => router.push(customer ? '/inbox?tab=notifications' : '/inbox')} accessibilityRole="button" accessibilityLabel={(customer ? 'Benachrichtigungen öffnen' : 'Postfach') + (n ? `, ${n} neu` : '')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={customer ? 'bell' : 'mail'} size={26} />
    {n > 0 && <View style={{ position: 'absolute', top: 3, right: 0, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: C.redFill, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{n > 99 ? '99+' : n}</T></View>}
  </Pressable>;
}
export function HeaderSub({ title, sub, right, onBack, root }: { title: string; sub?: string; right?: ReactNode; onBack?: () => void; /** Hauptseite: am Computer ohne Zurück, das Menü steht oben */ root?: boolean }) {
  const { C, st, neo } = useKit();
  const desk = useDesk();
  // wie in der Community: Winkel links, Titel mittig, höchstens ein Knopf rechts
  if (neo && !desk) return <View style={st.bar}>
    <View style={{ minWidth: 52 }}><Pressable onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Zurück" style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}><Icon name="left" size={28} strokeWidth={2.2} /></Pressable></View>
    <View style={{ flex: 1 }}><T w="semibold" size={title.length > 26 ? 17 : 19} color={C.navy} center>{title}</T>{sub ? <T size={13} color={C.muted} center>{sub}</T> : null}</View>
    <View style={{ minWidth: 52, alignItems: 'flex-end' }}>{right}</View>
  </View>;
  return (
    <View style={[st.header, { justifyContent: 'flex-start', gap: 10 }, desk && { paddingTop: 24, paddingBottom: 14 }]}>
      {!(desk && root) && <Pressable onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Zurück" style={{ width: 44, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={24} /></Pressable>}
      <View style={{ flex: 1 }}><T w="bold" size={desk ? 26 : 17} color={C.navy} center={!desk}>{title}</T>{sub ? <T size={13} color={C.muted} center={!desk}>{sub}</T> : null}</View>
      <View style={{ minWidth: 36, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}
export function HeaderTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  const { C, st, neo } = useKit();
  const desk = useDesk(); // am Computer steht die Glocke schon oben in der Leiste (DeskBar)
  if (neo && !desk) return <View style={st.bar}><View style={{ width: 52 }} /><View style={{ flex: 1 }}><T w="semibold" size={19} color={C.navy} center numberOfLines={1}>{title}</T>{sub ? <T size={13} color={C.muted} center>{sub}</T> : null}</View><View style={{ width: 52, alignItems: 'center' }}>{right}</View></View>;
  return <View style={[st.header, { paddingTop: desk ? 24 : 12 }]}><View style={{ flex: 1 }}><T w="bold" size={desk ? 26 : 20} color={C.navy}>{title}</T>{sub ? <T size={14} color={C.muted}>{sub}</T> : null}</View>{!desk && right}</View>;
}

/* ---------- Buttons ---------- */
export function Button({ label, onPress, kind = 'primary', disabled, why, loading, done, arrow, icon, small, style }: {
  label: string; onPress?: () => void; kind?: 'primary' | 'outline' | 'link' | 'danger' | 'grey'; disabled?: boolean; /** Was noch fehlt: steht über dem Knopf, solange er grau ist */ why?: string | null; loading?: boolean; /** Geklappt: Der Ladekreis wird kurz zum Haken (useAction mit tick) */ done?: boolean; arrow?: boolean; icon?: IconName; small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { C, st, neo } = useKit();
  const off = disabled || kind === 'grey';
  // Neues Design (21.12.2026): Hauptknopf Blau mit weißer Schrift; zweiter Knopf hellblau wie in der Community
  const bg = off ? (neo && kind !== 'grey' ? paint('#AFC0EE') : C.grey) : kind === 'primary' ? C.cta || C.fill : kind === 'danger' ? C.redFill : kind === 'outline' ? (neo ? C.soft : C.card) : 'transparent';
  const fg = off ? '#fff' : kind === 'outline' ? (neo ? C.blue : C.navy) : kind === 'link' ? C.blue : '#fff';
  const button = (
    <Pressable disabled={off || loading || done} onPress={onPress} accessibilityRole="button" accessibilityLabel={done ? 'Erledigt' : undefined} accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [st.btn, small && { minHeight: 42, paddingVertical: 8, ...(neo ? { borderRadius: 13 } : {}) }, { backgroundColor: pressed && kind === 'primary' ? C.ctaDark || C.fillDark : bg },
        kind === 'outline' && !off && (neo ? pressed && { opacity: 0.8 } : { borderWidth: 1, borderColor: C.lineStrong }), kind === 'link' && { minHeight: 40 }, style]}>
      {done ? <Pop on start><Icon name="check" size={24} color={fg} strokeWidth={3} /></Pop> : loading ? <ActivityIndicator color={fg} /> : <>{icon && <Icon name={icon} size={20} color={fg} />}<T w="semibold" size={small ? 15 : 16} color={fg} center>{label}</T>{arrow && <Icon name="arrow" size={20} color={fg} />}</>}
    </Pressable>
  );
  return disabled && why && !loading && !done ? <View style={{ gap: 6 }}><T size={13.5} color={C.muted} center>{why}</T>{button}</View> : button;
}
export function LinkBtn({ label, onPress, color: own, size = 16, icon }: { label: string; onPress: () => void; color?: string; size?: number; icon?: IconName }) {
  const kit = useKit(), color = own ?? kit.C.blue;
  return <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={say(label)} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, minHeight: 44 }}>{icon && <Icon name={icon} size={20} color={color} />}<T w="semibold" size={size} color={color}>{label}</T></Pressable>;
}

/** Kopieren mit Rückmeldung am Knopf selbst: zwei Sekunden „Kopiert“ mit Haken, dann wieder normal. Geht es nicht, zeigt onFail den Text */
export function CopyBtn({ text, label = 'Kopieren', what, onFail, size = 14.5, disabled }: { text: string; label?: string; /** für Vorlesehilfen, z. B. „Auftragsnummer“ */ what: string; onFail: () => void; size?: number; disabled?: boolean }) {
  const { C } = useKit(), [ok, setOk] = useState(false);
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(false), 2000); return () => clearTimeout(t); }, [ok]);
  const copy = async () => { try { await (globalThis as any).navigator.clipboard.writeText(text); setOk(true); } catch { onFail(); } };
  return <Pressable onPress={() => void copy()} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={ok ? `${what} kopiert` : `${what} kopieren`} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 8 }}>
    {ok ? <Pop on start><Icon name="check" size={20} color={C.green} strokeWidth={2.6} /></Pop> : <Icon name="copy" size={20} color={C.blue} />}<T w="semibold" size={size} color={ok ? C.green : C.blue}>{ok ? 'Kopiert' : label}</T></Pressable>;
}

/* ---------- Karten & Hinweise ---------- */
export function Card({ children, style, onPress, padded, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; padded?: boolean; accessibilityLabel?: string }) {
  const { st } = useKit();
  const s = [st.card, padded && { padding: 16 }, style];
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={say(accessibilityLabel)} style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}>{children}</Pressable> : <View style={s}>{children}</View>;
}
export function Soft({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { C, R, neo } = useKit(); // etwas heller als hellblaue Knöpfe, damit sie sich darauf abheben
  return <View style={[{ backgroundColor: neo ? paint('#EFF4FE') : C.soft, borderRadius: R.card, padding: 16 }, style]}>{children}</View>;
}
export function Info({ children, tone = 'blue', onClose, plain, icon }: { children: ReactNode; tone?: 'blue' | 'grey'; onClose?: () => void; plain?: boolean; icon?: 'info' | 'alert' }) {
  const { C, st } = useKit();
  return (
    <View style={[st.info, plain && { paddingVertical: 0 }]}>
      <IconFill name={icon ?? 'info'} size={18} color={tone === 'grey' ? C.slate : C.blue} />
      <View style={{ flex: 1 }}>{isText(children) ? <T size={14} color={C.navySoft}>{children}</T> : children}</View>
      {onClose && <Pressable accessibilityRole="button" accessibilityLabel="Schließen" onPress={onClose} hitSlop={10}><Icon name="x" size={22} /></Pressable>}
    </View>
  );
}
export function Chip({ label, tone = 'green', dot, big, wide }: { label: string; tone?: 'green' | 'grey' | 'orange' | 'blue'; dot?: boolean; big?: boolean; wide?: boolean }) {
  const bg = { green: C.greenBg, grey: C.greyBg, orange: C.orangeBg, blue: C.soft }[tone];
  const fg = { green: C.green, grey: C.greyText, orange: C.orange, blue: C.navy }[tone];
  return (
    <View style={[st.chip, { backgroundColor: bg }, big && { paddingHorizontal: 14, paddingVertical: 7 }, wide && { alignSelf: 'stretch', justifyContent: 'center' }]}>
      {tone === 'green' && !dot ? <IconFill name="ok" size={big ? 20 : 15} color={C.green} /> : dot ? <View style={[st.dot, { backgroundColor: tone === 'blue' ? C.fill : fg }]} /> : null}
      <T w="semibold" size={big ? 17 : 13} color={fg}>{label}</T>
    </View>
  );
}
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;
/** Bild mit kleinem Ladezeichen, bis es wirklich zu sehen ist (Wunsch Eigentümer 26.12.2026). Für jedes Foto von Nutzern statt `Image`,
 *  feste Bilder der App und Kartenkacheln bleiben bei `Image`. Das Zeichen kommt erst nach 150 ms, damit gespeicherte Bilder nicht flackern. */
export function Photo({ source, style, resizeMode = 'cover', ...p }: Omit<ImageProps, 'source' | 'style'> & { source: ImageSourcePropType; style?: StyleProp<ViewStyle> }) {
  const uri = typeof source === 'object' && 'uri' in source ? source.uri ?? null : null;
  const [seen, setSeen] = useState<{ uri: string; state: 'slow' | 'ok' | 'bad' } | null>(null), state = seen && seen.uri === uri ? seen.state : null;
  useEffect(() => {
    if (!uri) return;
    const t = setTimeout(() => setSeen(x => (x?.uri === uri ? x : { uri, state: 'slow' })), 150);
    return () => clearTimeout(t);
  }, [uri]);
  if (!uri) return <View style={[style, { overflow: 'hidden' }]}><Image {...p} source={source} resizeMode={resizeMode} style={FILL} /></View>;
  return <View style={[style, { overflow: 'hidden' }]}>
    <Image {...p} source={source} resizeMode={resizeMode} style={FILL} onLoad={() => setSeen({ uri, state: 'ok' })} onError={() => setSeen({ uri, state: 'bad' })} />
    {(state === 'slow' || state === 'bad') && <View pointerEvents="none" style={[FILL, { alignItems: 'center', justifyContent: 'center' }]}>
      {state === 'slow' ? <ActivityIndicator accessibilityLabel={say('Foto wird geladen')} color={C.blue} /> : <Icon name="image" size={22} color={C.muted} />}</View>}
  </View>;
}
/** Platzhalter, solange ein ausgewähltes Foto hochgeladen wird (siehe `useUpload` in lib/hooks.ts) */
export function PhotoBusy({ style, small }: { style?: StyleProp<ViewStyle>; /** nur das Zeichen, ohne Text */ small?: boolean }) {
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={say('Foto wird hochgeladen')} accessibilityLiveRegion="polite" style={[{ alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: R.field, backgroundColor: C.soft2 }, style]}>
    <ActivityIndicator color={C.blue} />{!small && <T size={12.5} color={C.navySoft} center>Foto lädt …</T>}</View>;
}
export function Thumb({ uri, size = 72, h, radius = R.field }: { uri?: string | null; size?: number; h?: number; radius?: number }) {
  if (!uri) return <View style={{ width: size, height: h ?? size, borderRadius: radius, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={Math.round(size * 0.42)} color={pen('#7C9BE8')} /></View>;
  return <Photo source={{ uri }} style={{ width: size, height: h ?? size, borderRadius: radius, backgroundColor: paint('#eef0f4') }} resizeMode="cover" />;
}
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return <View style={st.row}>{[1, 2, 3, 4, 5].map(i => <IconFill key={i} name="star" size={size} color={value >= i - 0.25 ? C.star : value >= i - 0.75 ? pen('#F8C977') : C.starOff} />)}</View>;
}
export function Avatar({ initials, size = 48, color = '#1B3C96', uri }: { initials: string; size?: number; color?: string; uri?: string | null }) {
  if (uri) return <Photo source={{ uri }} accessibilityLabel="Profilbild" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: paint('#eef0f4') }} resizeMode="cover" />;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={size * 0.36} color="#fff">{initials}</T></View>;
}
export function Task({ icon = 'task', kicker = 'Deine nächste Aufgabe', title, text, children, inline }: { icon?: IconName | 'alert'; kicker?: string | null; title: string; text?: ReactNode; children?: ReactNode; inline?: boolean }) {
  const ico = icon === 'alert' ? <IconFill name="alert" size={20} color={C.orange} /> : <Icon name={icon} size={inline ? 24 : 20} color={C.orange} />;
  return (
    <View style={st.task}>
      {inline || kicker === null
        ? <View style={[st.row, { gap: 12 }]}>{ico}<T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>{title}</T></View>
        : <><View style={[st.row, { gap: 10 }]}>{ico}<T size={14} color={C.navySoft}>{kicker}</T></View><T w="bold" size={17} color={C.navy}>{title}</T></>}
      {typeof text === 'string' ? <T size={15}>{text}</T> : text}
      {children}
    </View>
  );
}
export function NumSteps({ labels, done, small }: { labels: string[]; done: number; small?: boolean }) {
  const d = small ? 24 : 32;
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ position: 'absolute', left: '16%', right: '16%', top: d / 2 - 1, height: 2, backgroundColor: C.stepLine }} />
      {labels.map((l, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View style={[{ width: d, height: d, borderRadius: d / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.stepLine, backgroundColor: C.card }, i <= done && { backgroundColor: C.fill, borderColor: C.blue }]}>
            <T w="bold" size={small ? 12 : 15} color={i <= done ? '#fff' : C.navy}>{i + 1}</T></View>
          {!!l && <T w="semibold" size={small ? 12.5 : 14} color={C.navy} center style={{ lineHeight: small ? 15 : 17 }}>{l}</T>}
        </View>
      ))}
    </View>
  );
}
export function StatusSteps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <View style={{ flexDirection: 'row', marginHorizontal: easy.on ? -8 : 0 }}>
      <View style={{ position: 'absolute', left: '12%', right: '12%', top: 17, height: 2, backgroundColor: paint('#CFDAF3') }} />
      {labels.map((l, i) => {
        const s = i < current ? 'done' : i === current ? 'cur' : 'todo';
        return (
          <View key={l} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
            <View style={[{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: line('#CFDAF3'), backgroundColor: C.card },
              s !== 'todo' && { backgroundColor: C.fill, borderColor: s === 'cur' ? line('#BCD0FB') : C.blue }]}>
              {s === 'done' ? <Icon name="check" size={16} color="#fff" strokeWidth={3} /> : <T w="semibold" color={s === 'cur' ? '#fff' : C.muted}>{i + 1}</T>}
            </View>
            <T size={easy.on ? 12 : 13} w={s === 'cur' ? 'bold' : 'regular'} color={s === 'cur' ? C.navy : C.ink} center style={easy.on && { letterSpacing: -0.3 }}>{l}</T>
          </View>
        );
      })}
    </View>
  );
}
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { C, st, neo } = useKit();
  return <View style={[st.row, { justifyContent: 'space-between', marginTop: 4 }]}><T w={neo ? 'semibold' : 'bold'} size={neo ? 19 : 17} color={C.navy}>{title}</T>
    {action && <Pressable accessibilityRole="button" onPress={onAction} style={[st.row, { gap: 2 }]}><T w="semibold" size={14} color={C.blue}>{action}</T><Icon name="right" size={14} color={C.blue} /></Pressable>}</View>;
}
export function Row({ icon, label, value, onPress, right, top }: { icon?: IconName; label: ReactNode; value?: ReactNode; onPress?: () => void; right?: ReactNode; top?: boolean }) {
  const { C, st, neo } = useKit();
  const body = <>
    {icon && <Icon name={icon} size={neo ? 23 : 22} color={neo ? C.blue : C.navy} />}
    <View style={{ flex: 1, minWidth: 96 }}>{typeof label === 'string' ? <T size={15.5}>{label}</T> : label}</View>
    {value != null && (typeof value === 'string' ? <T w="medium" size={15} style={{ textAlign: 'right', flexShrink: 1, maxWidth: '55%' }}>{value}</T> : value)}
    {right}{onPress && !right && <Icon name="right" size={20} />}
  </>;
  const s = [st.listRow, top && { alignItems: 'flex-start' as const }];
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={typeof label === 'string' ? say(label) : undefined} style={({ pressed }) => [s, pressed && { backgroundColor: C.soft2, ...(neo ? { borderRadius: 17 } : {}) }]}>{body}</Pressable> : <View style={s}>{body}</View>;
}
export const List = ({ children }: { children: ReactNode }) => {
  const kids = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return <Card>{kids.map((c, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: C.line } : null}>{c}</View>)}</Card>;
};
/** Beliebige Zeilen in einer Karte, durch dünne Linien getrennt */
export function Lines({ children }: { children: ReactNode }) {
  const { C, R, neo } = useKit();
  const kids = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return <View style={{ borderWidth: 1, borderColor: neo ? C.line : C.lineStrong, borderRadius: R.card, backgroundColor: C.card, ...(neo ? softShadow : {}) }}>{kids.map((c, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: C.line } : null}>{c}</View>)}</View>;
}
export function Toggle({ value, onChange, locked, label, green }: { value: boolean; onChange?: (v: boolean) => void; locked?: boolean; label?: string; green?: boolean }) {
  const { C, st } = useKit();
  return <Pressable disabled={locked} onPress={() => onChange?.(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} aria-checked={value} accessibilityLabel={say(label)}
    style={[st.toggle, value && { backgroundColor: green ? C.green : C.fill }, locked && { backgroundColor: paint('#BFC6D4') }]}><Knob on={value} style={st.knob} /></Pressable>;
}
export function Empty({ icon = 'box', title, text, children }: { icon?: IconName; title: string; text: string; children?: ReactNode }) {
  return <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 12 }}><Icon name={icon} size={44} color={pen('#3C4D80')} /><T w="bold" size={18} color={C.navy} center>{title}</T><T color={C.muted} center>{text}</T>{children}</View>;
}
export const Loading = () => <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={C.blue} size="large" /></View>;
export function ErrorText({ children }: { children?: string | null }) {
  const spot = useErrorSpot(!!children, 220); // die Auswahl darüber bleibt im Bild
  return children ? <View ref={spot} style={{ marginTop: -8 }}><T size={13.5} color={C.red}>{children}</T></View> : null;
}

/* ---------- Formulare ---------- */
export function Field({ label, icon, hint, half, value, onChangeText, error, suffix, keyboardType, placeholder, multiline, secure, autoCapitalize }: {
  label?: string; icon?: IconName; /** kurze Erklärung unter dem Feld, macht bei einem Fehler Platz */ hint?: string; /** zwei Felder nebeneinander, sonst nie flex: 1 (Fehlertext läge unter dem nächsten Feld) */ half?: boolean; value: string; onChangeText: (v: string) => void; error?: string | null; suffix?: string; keyboardType?: KeyboardTypeOptions; placeholder?: string; multiline?: boolean; secure?: boolean; autoCapitalize?: 'none' | 'sentences' | 'words';
}) {
  const { C, st } = useKit();
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false); // Passwort per Auge-Symbol sichtbar machen
  const spot = useErrorSpot(!!error, 40);
  return (
    <View ref={spot} testID={label ? `feld-${label}` : undefined} style={[{ gap: 6 }, half && { flex: 1 }]}>
      <View style={[st.field, half && { paddingHorizontal: 12, gap: 8 }, focus && { borderColor: C.blue }, !!error && { borderColor: C.red }, multiline && { alignItems: 'flex-start' }]}>
        {icon && <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} size={20} color={C.navySoft} /></View>}
        <View style={{ flex: 1 }}>
          {label ? <T size={13.5} color={C.muted}>{label}</T> : null}
          <TextInput accessibilityLabel={say(label ?? placeholder)} value={value} onChangeText={onChangeText} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} placeholder={say(placeholder)} placeholderTextColor={pen('#9AA3BA')}
            keyboardType={keyboardType} multiline={multiline} secureTextEntry={secure && !show} autoCapitalize={autoCapitalize ?? 'sentences'} autoCorrect={false}
            style={[{ fontFamily: multiline ? F.regular : F.medium, fontSize: fs(16), color: C.ink, paddingVertical: 2, paddingHorizontal: 0, minHeight: multiline ? 66 : undefined, textAlignVertical: multiline ? 'top' : 'center' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        </View>
        {suffix ? <T w="semibold" size={17} color={C.navy}>{suffix}</T> : null}
        {secure ? <Pressable onPress={() => setShow(!show)} accessibilityRole="button" accessibilityLabel={show ? 'Passwort verbergen' : 'Passwort anzeigen'} hitSlop={8}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}><Icon name={show ? 'eyeOff' : 'eye'} size={22} color={C.muted} /></Pressable> : null}
      </View>
      {error ? <T size={13.5} color={C.red}>{error}</T> : hint ? <T size={13} color={C.muted}>{hint}</T> : null}
    </View>
  );
}
export function Select<V extends string>({ label, icon, value, options, onChange, error }: { label: string; icon?: IconName; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; error?: string }) {
  const { C, st } = useKit();
  const [open, setOpen] = useState(false);
  const cur = options.find(o => o.value === value);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={[st.field, !!error && { borderColor: C.red }]} accessibilityRole="button">
        {icon && <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} size={20} color={C.navySoft} /></View>}
        <View style={{ flex: 1 }}><T size={13.5} color={C.muted}>{label}</T><T w="medium" size={16}>{cur?.label ?? 'Bitte wählen'}</T></View>
        <Icon name="down" size={22} />
      </Pressable>
      <ErrorText>{error}</ErrorText>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map(o => <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} style={[st.listRow, { paddingHorizontal: 4 }]}>
          <T size={16} w={o.value === value ? 'semibold' : 'regular'} color={o.value === value ? C.blue : C.ink} style={{ flex: 1 }}>{o.label}</T>{o.value === value && <Icon name="check" size={20} color={C.blue} />}</Pressable>)}
      </Sheet>
    </>
  );
}
export function Radio({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { C, st } = useKit();
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={say(label)} style={[st.row, { gap: 14, paddingVertical: 10 }]}><View style={[st.radio, on && { borderColor: C.iconBlue, backgroundColor: C.fill }]}>{on && <View style={st.radioIn} />}</View><T size={16} style={{ flex: 1 }}>{label}</T></Pressable>;
}
export function Check({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { C, st } = useKit();
  return <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={say(label)} style={st.check}><View style={[st.checkbox, on && { backgroundColor: C.fill, borderColor: C.blue }]}>{on && <Icon name="check" size={16} color="#fff" strokeWidth={3} />}</View><T size={15} style={{ flex: 1 }}>{label}</T></Pressable>;
}
/** Seitentitel im Formular: ruhig, mit kurzer Unterzeile */
export function StepTitle({ t, s }: { t: string; s?: string }) {
  return <View style={{ gap: 2 }}><T accessibilityRole="header" w="bold" size={20} color={C.navy}>{t}</T>{s ? <T size={15} color={C.muted}>{s}</T> : null}</View>;
}
/** Abschnitt in einem Formular */
export const Label = ({ children, icon, note }: { children: ReactNode; icon?: IconName; note?: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>{icon && <Glyph name={icon} size={24} />}<T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>{children}{note ? <T size={16} color={C.navySoft}>{` ${note}`}</T> : null}</T></View>;
/** Auswahl als Liste: eine Karte, Zeilen durch Linien getrennt, Punkt rechts */
export function RadioList<V extends string>({ options, value, onChange }: { options: { value: V; label: string; hint?: string; icon?: IconName; badge?: string; a11y?: string }[]; value: V; onChange: (v: V) => void }) {
  return <View accessibilityRole="radiogroup" style={{ borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.card, backgroundColor: C.card }}>{options.map((o, i) => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={say(o.a11y ?? o.label)}
      style={[st.row, { gap: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 56 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
      {o.icon && <Glyph name={o.icon} size={28} />}
      <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><T w="semibold" size={15.5} color={C.navy}>{o.label}</T>{o.badge ? <View style={{ backgroundColor: paint('#D2F1DB'), borderRadius: 6, paddingHorizontal: 7, paddingVertical: 1 }}><T w="medium" size={12} color={pen('#146C35')}>{o.badge}</T></View> : null}</View>{o.hint ? <T size={13.5} color={C.muted}>{o.hint}</T> : null}</View>
      <View style={[st.radio, on && { borderColor: C.iconBlue, backgroundColor: C.fill }]}>{on && <View style={st.radioIn} />}</View></Pressable>; })}</View>;
}
/** Auswahl als Kacheln, zwei je Reihe; Gewähltes mit blauem Rand und Haken */
export function TileChoice<V extends string>({ options, value, onChange, small }: { options: { value: V; label: string; icon: IconName; a11y?: string }[]; value: V; onChange: (v: V) => void; small?: boolean }) {
  const { width: w, fontScale } = useWindowDimensions(), width = w / fontScale, narrow = width < 350, tight = width < 385; // tight: 360 breite Handys; große Handy-Schrift zählt wie ein schmaleres Handy. Sehr schmale Handys: Symbol über dem Text, damit „Mehrere Gegenstände“ und „Kommode“ in die Kachel passen
  const stack = narrow && (!small || easy.on);
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={say(o.a11y ?? o.label)}
      style={[st.row, stack && { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center' }, { gap: stack ? 4 : tight ? 6 : 10, flexGrow: 1, flexBasis: '46%', minHeight: small ? 50 : 72, paddingHorizontal: narrow ? 8 : easy.on ? 9 : tight ? 10 : 12, paddingVertical: 8, borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, borderRadius: R.card, backgroundColor: on ? C.soft : C.card }]}>
      <View style={{ width: small ? 24 : stack ? undefined : tight ? 34 : 40, alignItems: 'center' }}><Glyph name={o.icon} size={small ? 22 : 30} /></View><T w="medium" size={tight || easy.on ? 13 : 14.5} color={C.navy} style={[!stack && { flex: 1 }, { lineHeight: 18 }]}>{o.label}</T>
      {on && <View style={{ position: 'absolute', top: 6, right: 6 }}><IconFill name="ok" size={small ? 16 : 20} /></View>}</Pressable>; })}</View>;
}
export function ChoiceChips<V extends string | number>({ options, value, onChange, disabled, pairs }: { /** immer zwei nebeneinander */ pairs?: boolean; options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; disabled?: (v: V) => boolean }) {
  const { C, st, neo } = useKit();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(o => { const on = o.value === value; const off = disabled?.(o.value);
    return <Pressable key={String(o.value)} disabled={off} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !!off }} accessibilityLabel={say(o.label)} style={[st.slot, pairs && { flexBasis: '45%' }, neo && { backgroundColor: C.pill, borderColor: C.pill, paddingHorizontal: 15, flexGrow: pairs ? 1 : 0 }, on && { backgroundColor: neo ? C.fill : C.soft, borderColor: C.blue }, off && { backgroundColor: paint('#F5F6F9'), ...(neo ? { borderColor: line('#F5F6F9') } : {}) }]}>
      <T w="semibold" size={14} color={off ? pen('#B6BDCC') : on ? (neo ? '#fff' : C.blueDark) : C.navy} style={off ? { textDecorationLine: 'line-through' } : undefined}>{o.label}</T></Pressable>; })}</View>;
}
export function Segmented<V extends string>({ options, value, onChange, big }: { options: { value: V; label: string; dot?: string; pulse?: boolean }[]; value: V; onChange: (v: V) => void; big?: boolean }) {
  const { C, st, neo } = useKit();
  if (neo) return <View style={st.pills}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label} style={[st.pill, on && { backgroundColor: C.fill }]}>
      {o.dot && (o.pulse ? <PulseDot color={o.dot} /> : <View style={[st.dot, { backgroundColor: o.dot }]} />)}
      <T w={on ? 'semibold' : 'medium'} size={big ? 15.5 : options.length > 3 ? 13 : 14} color={on ? '#fff' : C.navy} center>{o.label}</T></Pressable>; })}</View>;
  return <View style={[st.seg, big && { backgroundColor: C.soft }]}>{options.map(o => { const on = o.value === value;
    return <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={say(o.label)} style={[st.segBtn, big && { paddingVertical: 12 }, on && st.segOn]}>
      {o.dot && (o.pulse ? <PulseDot color={o.dot} /> : <View style={[st.dot, { width: 14, height: 14, borderRadius: 7, backgroundColor: o.dot }]} />)}
      <T w="semibold" size={big ? 17 : 14} color={on ? (big && o.dot === C.greenBright ? C.green : C.navy) : C.muted} center>{o.label}</T></Pressable>; })}</View>;
}

/* ---------- Codes ---------- */
export function CodeInput({ value, onChange, error, length = 6 }: { value: string; onChange: (v: string) => void; error?: boolean; length?: number }) {
  const { C, st } = useKit();
  const ref = useRef<any>(null);
  return (
    <Shake on={!!error}><Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', gap: 8 }}>
      {Array.from({ length }).map((_, i) => (
        <View key={i} style={[st.codeBox, value.length === i && { borderColor: C.blue }, error && { borderColor: C.red }]}><T w="bold" size={24} color={C.navy}>{value[i] ?? ''}</T></View>
      ))}
      <TextInput ref={ref} value={value} onChangeText={t => onChange(t.replace(/\D/g, '').slice(0, length))} keyboardType="number-pad" maxLength={length} autoComplete="one-time-code" textContentType="oneTimeCode"
        style={{ position: 'absolute', inset: 0, opacity: 0.01, color: 'transparent', outlineStyle: 'none' } as any /* sonst zeichnet das iPhone einen Kasten um alle Felder */} accessibilityLabel={`${length}-stelliger Code`} />
    </Pressable></Shake>
  );
}
export function CodeShow({ code }: { code: string }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 8 }}>{[...code].map((c, i) => <View key={i} style={st.codeShow}><T w="extrabold" size={28} color={C.navy}>{c}</T></View>)}</View>;
}

/* ---------- Sheet & Toast ---------- */
/** Fenster von unten: Die Abdunklung liegt fest über dem ganzen Bildschirm und blendet nur ein, allein das weiße Fenster bewegt sich.
 *  (Mit animationType="slide" fuhr sie als blauer Balken mit hoch – Meldung Eigentümer 23.12.2026.) */
/** Offene Fenster zählen: Ein Fenster, das von selbst kommt (LivePopups), legt sich nie über ein anderes */
let openSheets = 0;
export const sheetsOpen = () => openSheets > 0;
export function Sheet({ visible, onClose, title, children, actions }: { visible: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode }) {
  const { C, st } = useKit();
  const insets = useSafeAreaInsets(), desk = useDesk();
  const { mounted, overlay, panel } = useSheetMotion(visible);
  useEffect(() => { if (!visible) return; openSheets++; return () => { openSheets--; }; }, [visible]);
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'android'} style={[{ flex: 1, justifyContent: 'flex-end' }, desk && { justifyContent: 'center' }]} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View testID="sheet-overlay" style={[st.overlay, overlay]}><Pressable style={{ flex: 1 }} onPress={onClose} /></Animated.View>
        <Animated.View style={[st.sheet, { paddingBottom: 24 + insets.bottom }, desk && { width: 560, maxWidth: '100%', alignSelf: 'center', borderRadius: 20, paddingTop: 24 }, panel]}>
          {!desk && <View style={st.grab} />}<T w="bold" size={18} color={C.navy}>{title}</T>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
          {actions ? <View style={{ gap: 6, marginTop: 6 }}>{actions}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** Seiten mit Tab-Leiste (die Leiste berücksichtigt den unteren Rand selbst) */
const TAB_PATH = /^\/(customer|driver)(\/(orders|new|messages|profile|market|ride|discover|alltag))?$/;
export function ToastView({ footer = false, room = 0 }: { footer?: boolean; /** Platz für die schwebende Leiste im Glas-Design */ room?: number }) {
  const { C, st } = useKit();
  const { toast, hideToast } = useSession();
  const insets = useSafeAreaInsets();
  // Hinweis hat einen eigenen Platz direkt über Tab-Leiste bzw. Fußknopf: Der Inhalt wird kürzer statt verdeckt (Wunsch Eigentümer 22.12.2026).
  // Er verschwindet von selbst, per X oder sobald man weiter navigiert.
  // Ein Hinweis, der direkt vor einem Seitenwechsel kommt („Konto erstellt“), bleibt für die neue Seite stehen.
  const path = usePathname();
  const seen = useRef<{ toast: unknown; path: string; at: number } | null>(null);
  useEffect(() => {
    if (!toast) { seen.current = null; return; }
    if (seen.current?.toast !== toast) { seen.current = { toast, path, at: Date.now() }; return; }
    if (seen.current.path !== path && Date.now() - seen.current.at > 900) hideToast();
  }, [toast, path, hideToast]);
  if (!toast) return null;
  return (
    <View testID="toast" style={{ width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: footer ? 8 : room ? room + 4 : TAB_PATH.test(path) ? 18 : 12 + insets.bottom }}>
      <View style={st.toast}>
        <Pressable onPress={() => { hideToast(); toast.link?.(); }} accessibilityRole="alert" style={{ flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, paddingLeft: 12 }}>
          <IconFill name="info" size={20} />
          <View style={{ flex: 1 }}><T w="bold" size={15} color={C.navy} numberOfLines={2}>{toast.title}</T>{toast.text ? <T size={13.5} numberOfLines={3}>{toast.text}</T> : null}</View>
        </Pressable>
        <Pressable onPress={hideToast} accessibilityRole="button" accessibilityLabel="Hinweis schließen" style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={18} color={C.muted} /></Pressable>
      </View>
    </View>
  );
}

/* ---------- Karte (stilisierte Stadtkarte mit Route) ---------- */
const ROUTE = [[0.18, 0.78], [0.28, 0.66], [0.36, 0.62], [0.46, 0.54], [0.52, 0.44], [0.6, 0.38], [0.7, 0.26], [0.8, 0.2]];
function pointAt(t: number) {
  const segs: number[] = []; let total = 0;
  for (let i = 1; i < ROUTE.length; i++) { const l = Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]); segs.push(l); total += l; }
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i++) { if (d <= segs[i]) { const k = d / segs[i]; return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k]; } d -= segs[i]; }
  return ROUTE[ROUTE.length - 1];
}
export function MapSvg({ progress = 0.6, car = true, seed = 7, height = 196, radius }: { progress?: number; car?: boolean; seed?: number; height?: number; radius?: boolean }) {
  const W = 400, H = 240; let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const streets: string[] = [], minor: string[] = [];
  for (let i = 0; i < 9; i++) { const y = 10 + i * 28 + r() * 10; streets.push(`M-10 ${y} L${W + 10} ${y + (r() - 0.5) * 70}`); }
  for (let i = 0; i < 11; i++) { const x = 10 + i * 40 + r() * 14; streets.push(`M${x} -10 L${x + (r() - 0.5) * 80} ${H + 10}`); }
  for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, a = r() * Math.PI; minor.push(`M${x} ${y} l${Math.cos(a) * 40} ${Math.sin(a) * 40}`); }
  const pts = ROUTE.map(([x, y]) => `${x * W},${y * H}`).join(' ');
  const done = Array.from({ length: 41 }, (_, k) => { const p = pointAt((k / 40) * progress); return `${p[0] * W},${p[1] * H}`; }).join(' ');
  const c = pointAt(progress);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
      <Rect width={W} height={H} fill={pen('#ECEEE9')} />
      <G fill={pen('#D3E7CC')}><Path d="M0 150 C40 140 70 170 60 240 L0 240Z" /><Path d="M300 0 L370 0 C360 40 330 60 300 50Z" /><Path d="M150 180 C190 170 220 190 210 230 C180 240 150 230 150 180Z" /><Path d="M40 20 L90 10 L100 50 L50 60Z" /></G>
      <G stroke="#fff" strokeWidth={2.2} fill="none">{minor.map((d, i) => <Path key={i} d={d} />)}</G>
      <G stroke="#fff" strokeWidth={5} fill="none">{streets.map((d, i) => <Path key={i} d={d} />)}</G>
      {radius ? <G><Circle cx={W / 2} cy={H / 2} r={78} fill={pen('#2F6BFF')} fillOpacity={0.16} stroke={pen('#2F6BFF')} strokeOpacity={0.25} /><Path d={`M${W / 2} ${H / 2 + 6}s14-12.5 14-24a14 14 0 0 0-28 0c0 11.5 14 24 14 24z`} fill={C.blue} /></G> : <>
        <Polyline points={pts} fill="none" stroke={C.blue} strokeOpacity={0.28} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        <Polyline points={done} fill="none" stroke={C.blue} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        <G x={ROUTE[0][0] * W - 17} y={ROUTE[0][1] * H - 40}><Path d="M17 44s17-15 17-28A17 17 0 0 0 0 16c0 13 17 28 17 28z" fill={C.blue} /><Path d="M9 18 17 11l8 7v8h-5v-5h-6v5H9z" fill="#fff" /></G>
        <Circle cx={ROUTE[7][0] * W} cy={ROUTE[7][1] * H} r={7} fill="#fff" stroke={C.navy} strokeWidth={3} />
        {car && <G x={c[0] * W - 18} y={c[1] * H - 18}><Circle cx={18} cy={18} r={18} fill={C.navy} stroke="#fff" strokeWidth={3} />
          <G x={7} y={7} scale={0.92}><Path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M9 17h6" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" /><Circle cx={7} cy={17} r={2} stroke="#fff" strokeWidth={2} fill="none" /><Circle cx={17} cy={17} r={2} stroke="#fff" strokeWidth={2} fill="none" /></G></G>}
      </>}
    </Svg>
  );
}

/** Nicht gewählte Pille */
/** Schatten der Karten wie in der Community */
export const softShadow = { ...shadow, shadowOpacity: 0.06 };
const makeStyles = (neo: boolean) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, minHeight: 62, backgroundColor: C.page },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 8, backgroundColor: C.page },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.deepSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.card, ...shadow },
  bellDot: { position: 'absolute', top: 8, right: 9, width: 11, height: 11, borderRadius: 6, backgroundColor: C.fill, borderWidth: 2, borderColor: C.card },
  pillBtn: { backgroundColor: C.fill, paddingHorizontal: 18, paddingVertical: 10, borderRadius: neo ? 13 : 10 },
  footer: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.page, gap: 6, borderTopWidth: 1, borderTopColor: easy.on ? C.line : line('#EEF1F7') },
  btn: { minHeight: easy.on ? 58 : neo ? 52 : 50, borderRadius: R.pill, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  card: { backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line, ...(neo ? softShadow : {}) },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: R.chip, alignSelf: 'flex-start' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  task: { backgroundColor: C.orangeBg, borderRadius: R.card, padding: neo ? 16 : 14, paddingLeft: 16, ...(neo ? {} : { borderLeftWidth: 3, borderLeftColor: C.orange }), gap: 6 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: neo ? 14 : 12, paddingVertical: 13, paddingHorizontal: 16, ...(neo ? { minHeight: 56 } : {}) },
  toggle: { width: 52, height: 32, borderRadius: 16, backgroundColor: paint('#D3D8E2'), justifyContent: 'center' },
  knob: { position: 'absolute', left: 3, width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', ...shadow },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.field, paddingHorizontal: 12, paddingVertical: 7, minHeight: 56, backgroundColor: C.card },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: line('#8E98B0'), alignItems: 'center', justifyContent: 'center' },
  radioIn: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 44 },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: line('#8E98B0'), alignItems: 'center', justifyContent: 'center' },
  slot: { borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.field, paddingVertical: 11, paddingHorizontal: 12, backgroundColor: C.card, flexGrow: 1, alignItems: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.soft2, borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 3, gap: 3 },
  pills: { flexDirection: 'row', gap: 8 },
  pill: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 42, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 14, backgroundColor: C.pill },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 7 },
  segOn: { backgroundColor: C.card, borderWidth: 1, borderColor: C.lineStrong },
  codeBox: { flex: 1, height: 56, borderWidth: 1.5, borderColor: line('#CDD5E5'), borderRadius: R.field, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  codeShow: { width: 44, flexShrink: 1, height: 56, borderRadius: R.field, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(17,20,28,0.42)' },
  sheet: { backgroundColor: C.sheet, borderTopLeftRadius: neo ? 24 : 16, borderTopRightRadius: neo ? 24 : 16, padding: 20, paddingTop: 10, gap: 12 },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: paint('#D6DBE6'), alignSelf: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.soft, borderRadius: R.card, borderWidth: 1, borderColor: C.line },
});
export let st = makeStyles(!easy.on);
onTheme(() => { st = makeStyles(!easy.on); });
/** Farben, Rundungen und Stile der Seite, auf der der Baustein steht (lib/look.ts) */
function useKit() { const l = useLook(); return { ...l, st }; }
export { Icon, IconFill };
