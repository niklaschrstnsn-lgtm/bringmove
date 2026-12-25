/* Animations-Bausteine (React Native Animated, läuft nativ und im Web) */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Text, View, useWindowDimensions, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from '@/lib/theme';

const native = Platform.OS !== 'web';
/** Systemeinstellung „Bewegung reduzieren“ respektieren */
export function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setR).catch(() => {}); const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setR); return () => s.remove(); }, []);
  return r;
}

/** Kurzes Vibrieren: nur in der App und in Browsern, die es können (iPhone-Browser können es nicht). Nie als einziges Zeichen verwenden */
export const buzz = (kind: 'ok' | 'light' | 'error') => { (kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light) : Haptics.notificationAsync(kind === 'ok' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)).catch(() => undefined); };
/** Falscher Code: Feld wackelt kurz. on = es gibt einen Fehler */
export function Shake({ on, children, style }: { on: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useState(() => new Animated.Value(0))[0], reduced = useReducedMotion();
  useEffect(() => {
    if (!on) return; buzz('error'); if (reduced) return;
    v.setValue(0); const a = Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.linear, useNativeDriver: native }); a.start(() => v.setValue(0)); return () => a.stop();
  }, [v, on, reduced]);
  return <Animated.View testID="wackeln" style={[style, { transform: [{ translateX: v.interpolate({ inputRange: [0, 0.15, 0.35, 0.55, 0.75, 1], outputRange: [0, -9, 8, -6, 4, 0] }) }] }]}>{children}</Animated.View>;
}
/** Ploppt kurz auf, wenn on von aus auf an wechselt (Herz, Haken). Beim ersten Anzeigen bewegt sich nichts, außer mit start */
export function Pop({ on, start, children }: { on: boolean; start?: boolean; children: ReactNode }) {
  const v = useState(() => new Animated.Value(start ? 0.4 : 1))[0], reduced = useReducedMotion(), was = useRef(start ? false : on);
  useEffect(() => {
    const go = on && !was.current; was.current = on; if (!go) return;
    if (reduced) { v.setValue(1); return; }
    v.setValue(start ? 0.4 : 0.7); const a = Animated.spring(v, { toValue: 1, friction: 3.5, tension: 170, useNativeDriver: native }); a.start(); return () => { a.stop(); v.setValue(1); };
  }, [v, on, start, reduced]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}
/** Knopf eines Schalters: gleitet hinüber und federt am Ende leicht */
export function Knob({ on, style }: { on: boolean; style: StyleProp<ViewStyle> }) {
  const v = useState(() => new Animated.Value(on ? 1 : 0))[0], reduced = useReducedMotion(), first = useRef(true);
  useEffect(() => {
    const to = on ? 1 : 0; if (first.current || reduced) { first.current = false; v.setValue(to); return; }
    const a = Animated.spring(v, { toValue: to, friction: 6.5, tension: 110, useNativeDriver: native }); a.start(); return () => a.stop();
  }, [v, on, reduced]);
  return <Animated.View style={[style, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />;
}

/** Blendet Inhalt beim Erscheinen sanft von unten ein */
export function FadeIn({ children, delay = 0, style, distance = 14 }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(); }, [v, delay]);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }, style]}>{children}</Animated.View>;
}

/** Bewegung für Fenster von unten: Abdunklung blendet, Fenster gleitet. Beim Schließen bleibt es kurz stehen, bis es wieder unten ist. */
export function useSheetMotion(visible: boolean) {
  const v = useState(() => new Animated.Value(0))[0];
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  useEffect(() => {
    const to = visible ? 1 : 0, duration = reduced ? 0 : visible ? 280 : 200;
    const a = Animated.timing(v, { toValue: to, duration, easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: native });
    a.start(({ finished }) => { if (finished && !visible) setMounted(false); });
    // Sicherheitsnetz: Bleibt die Bewegung hängen (z. B. Uhr verstellt), steht das Fenster trotzdem richtig und schließt immer
    const net = setTimeout(() => { a.stop(); v.setValue(to); if (!visible) setMounted(false); }, duration + 150);
    return () => { clearTimeout(net); a.stop(); };
  }, [v, visible, reduced]);
  return { mounted, overlay: { opacity: v }, panel: { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [Math.min(height, 640), 0] }) }] } };
}

/** Zählt einen Eurobetrag hoch */
export function CountUp({ value, duration = 1400, delay = 0, style, format }: { value: number; duration?: number; delay?: number; style?: StyleProp<TextStyle>; format: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const v = new Animated.Value(0);
    const id = v.addListener(({ value: x }) => setShown(x));
    Animated.timing(v, { toValue: value, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [value, duration, delay, reduced]);
  return <Text style={style}>{format(reduced ? value : shown)}</Text>;
}

/** Großer grüner Haken: Kreis springt auf, Haken zeichnet sich */
const AnimatedPath = Animated.createAnimatedComponent(Path);
export function SuccessCheck({ size = 120, delay = 0 }: { size?: number; delay?: number }) {
  const pop = useState(() => new Animated.Value(0))[0], draw = useState(() => new Animated.Value(0))[0], ring = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native }),
      Animated.parallel([
        Animated.timing(draw, { toValue: 1, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(ring, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      ]),
    ]).start();
  }, [pop, draw, ring, delay]);
  const L = 34; // Länge des Haken-Pfads im 48er-Raster
  return (
    <View style={{ width: size * 1.5, height: size * 1.4, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 4, borderColor: C.green,
        opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }} />
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Circle cx="24" cy="24" r="24" fill={C.green} />
          <AnimatedPath d="M13 25 l7.5 7.5 L35 17" fill="none" stroke="#fff" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray={`${L}`} strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [L, 0] }) as any} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Konfetti-Regen in BringMove-Farben */
const colors = () => [C.blue, '#5B8CFF', C.green, '#F5A623', C.orange, '#8FB0FF', C.navy];
function makePieces(count: number, width: number) {
  const COLORS = colors();
  let s = 42; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => ({ x: r() * width, drift: (r() - 0.5) * 160, rot: (r() - 0.5) * 900, w: 7 + r() * 7, h: 10 + r() * 10, color: COLORS[i % COLORS.length], dur: 1900 + r() * 1500, wait: r() * 500, round: r() > 0.7, v: new Animated.Value(0) }));
}
export function Confetti({ count = 46, width = 400, height = 800, delay = 150 }: { count?: number; width?: number; height?: number; delay?: number }) {
  const reduced = useReducedMotion();
  const pieces = useMemo(() => makePieces(count, width), [count, width]);
  useEffect(() => {
    if (reduced) return;
    Animated.parallel(pieces.map(p => Animated.timing(p.v, { toValue: 1, duration: p.dur, delay: delay + p.wait, easing: Easing.bezier(0.2, 0.6, 0.4, 1), useNativeDriver: native }))).start();
  }, [pieces, delay, reduced]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {pieces.map((p, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: p.x, top: -30, width: p.w, height: p.round ? p.w : p.h, borderRadius: p.round ? p.w / 2 : 2, backgroundColor: p.color,
          opacity: p.v.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
          transform: [{ translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }, { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) }, { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.rot}deg`] }) }] }} />
      ))}
    </View>
  );
}

/** Balken, der von unten hochwächst */
export function GrowBar({ ratio, delay = 0, color, height }: { ratio: number; delay?: number; color: string; height: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => { v.setValue(0); Animated.timing(v, { toValue: ratio, duration: 650, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [ratio, delay, v]);
  return <View style={{ height, justifyContent: 'flex-end', width: '100%', alignItems: 'center' }}>
    <Animated.View style={{ width: '62%', minHeight: ratio > 0 ? 4 : 2, borderRadius: 6, backgroundColor: color, height: v.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }} /></View>;
}

/** Pulsierender Punkt (z. B. „Online“) */
export function PulseDot({ color = C.greenBright, size = 14 }: { color?: string; size?: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: native })); a.start(); return () => a.stop(); }, [v]);
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }} />
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} /></View>;
}
