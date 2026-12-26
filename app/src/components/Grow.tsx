/* Übergang: Die angetippte Karte wächst zur nächsten Seite (Wunsch Eigentümer 25.12.2026, zuerst Beiträge und Gruppen).
 * Nur im Browser am Handy: Die App aus dem Store hat eigene Übergänge, am Computer wäre die Fläche zu groß. Zurück geht ohne Bewegung.
 * Die Fläche liegt nur darüber und nimmt keine Tipper an, die neue Seite ist sofort da. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, View, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import { useReducedMotion } from '@/components/anim';
import { easy, C } from '@/lib/theme';

type Box = { x: number; y: number; w: number; h: number };
let play: ((b: Box) => void) | null = null;
/** Seite öffnen, die Karte wächst mit. Ohne Ereignis oder Bewegung öffnet sie sich wie immer */
export function openFrom(e: GestureResponderEvent | undefined, to: string) {
  const el = e?.currentTarget as unknown as { getBoundingClientRect?: () => DOMRect } | undefined, r = Platform.OS === 'web' && !easy.on ? el?.getBoundingClientRect?.() : undefined;
  if (r && r.width > 0) play?.({ x: r.left, y: r.top, w: r.width, h: r.height });
  router.push(to as any);
}

/** Einmal im Grundgerüst der App */
export function GrowHost() {
  const [box, setBox] = useState<(Box & { W: number; H: number }) | null>(null), [v] = useState(() => new Animated.Value(0)), host = useRef<any>(null), reduced = useReducedMotion();
  useEffect(() => {
    if (Platform.OS !== 'web' || reduced) return;
    play = b => { const r = (host.current as HTMLElement | null)?.getBoundingClientRect(); if (r && r.width < 1000) { v.setValue(0); setBox({ ...b, x: b.x - r.left, y: b.y - r.top, W: r.width, H: r.height }); } };
    return () => { play = null; };
  }, [reduced, v]);
  useEffect(() => {
    if (!box) return;
    const a = Animated.timing(v, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: false }); a.start(({ finished }) => { if (finished) setBox(null); });
    const net = setTimeout(() => setBox(null), 600); // Sicherheitsnetz: Die Fläche bleibt nie stehen
    return () => { clearTimeout(net); a.stop(); };
  }, [box, v]);
  const go = (from: number, to: number) => v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [from, to, to] });
  return <View ref={host} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
    {box && <Animated.View testID="waechst" style={{ position: 'absolute', left: go(box.x, 0), top: go(box.y, 0), width: go(box.w, box.W), height: go(box.h, box.H), borderRadius: go(18, 0), backgroundColor: C.card, boxShadow: '0 8px 30px rgba(11,31,85,0.18)', opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }) } as any} />}
  </View>;
}
