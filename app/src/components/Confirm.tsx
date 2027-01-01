/* Zwei Arten zu bestätigen, die nicht aus Versehen passieren (Wunsch Eigentümer 25.12.2026):
 * HoldButton = gedrückt halten, nur für Endgültiges. SlideButton = wischen, nur für Kuriere unterwegs.
 * Beide haben immer einen zweiten Weg: Kurz antippen (auch Tastatur und Vorlesehilfe) zeigt einen normalen Knopf.
 * In „Einfach & groß“ und bei „Bewegung reduzieren“ steht dort von Anfang an ein normaler Knopf. Nie für „Zahlungspflichtig buchen“ verwenden. */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, Pressable, View } from 'react-native';
import { buzz, useReducedMotion } from '@/components/anim';
import { Button, Icon, LinkBtn, say, T } from '@/components/ui';
import { C, easy, paint } from '@/lib/theme';

const HOLD = 1200, KNOB = 48, native = Platform.OS !== 'web';
const calm = { userSelect: 'none', WebkitTouchCallout: 'none' } as object; // langes Drücken markiert sonst Text oder öffnet ein Menü

export function HoldButton({ label, onConfirm, loading }: { label: string; onConfirm: () => void; loading?: boolean }) {
  const [v] = useState(() => new Animated.Value(0)), [hint, setHint] = useState(false), [width, setWidth] = useState(0), reduced = useReducedMotion();
  if (easy.on || reduced) return <Button label={label} kind="danger" loading={loading} onPress={onConfirm} />;
  const start = () => Animated.timing(v, { toValue: 1, duration: HOLD, easing: Easing.linear, useNativeDriver: native }).start();
  const stop = () => { v.stopAnimation(); Animated.timing(v, { toValue: 0, duration: 180, useNativeDriver: native }).start(); };
  return <View style={{ gap: 4 }}>
    <Pressable disabled={loading} onLayout={e => setWidth(e.nativeEvent.layout.width)} onPressIn={start} onPressOut={stop} onPress={() => setHint(true)} delayLongPress={HOLD} onLongPress={() => { buzz('ok'); onConfirm(); }}
      accessibilityRole="button" accessibilityLabel={say(label)} style={[{ minHeight: 52, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: C.redFill, paddingHorizontal: 18 }, Platform.OS === 'web' && calm]}>
      <Animated.View testID="halten" pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, backgroundColor: 'rgba(0,0,0,0.28)', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-(width || 1000), 0] }) }] }} />
      {loading ? <ActivityIndicator color="#fff" /> : <T w="semibold" size={16} color="#fff" center>{label}</T>}
    </Pressable>
    <T size={13.5} color={C.muted} center>Zum Bestätigen gedrückt halten</T>
    {hint && !loading && <LinkBtn label="Ohne Halten bestätigen" size={14.5} color={C.red} onPress={onConfirm} />}
  </View>;
}

/** Bewegung des Wischknopfs. Eigene Klasse wie in SwipeRow, damit eine laufende Geste ein Neuladen übersteht */
class Slide {
  x = new Animated.Value(0);
  private max = 0; private last = 0; private on = true; private act: () => void = () => {};
  set(on: boolean, act: () => void) { this.on = on; this.act = act; }
  measure(w: number) { this.max = Math.max(0, w - KNOB - 8); }
  /** Direkt nach dem Wischen zählt ein Tipp nicht (der Browser schickt noch einen Klick) */
  justMoved() { return Date.now() - this.last < 350; }
  to(v: number) { Animated.timing(this.x, { toValue: v, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(); }
  pan = PanResponder.create({
    // Nur klar seitliches Wischen; senkrecht scrollt weiter die Seite
    onMoveShouldSetPanResponderCapture: (_e, g) => this.on && g.dx > 8 && g.dx > 1.5 * Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => { this.last = Date.now(); this.x.setValue(Math.max(0, Math.min(this.max, g.dx))); },
    onPanResponderRelease: (_e, g) => {
      this.last = Date.now(); if (!this.max || g.dx < 0.8 * this.max) { this.to(0); return; }
      this.x.setValue(this.max); buzz('ok'); this.act();
    },
    onPanResponderTerminate: () => this.to(0),
  });
}
export function SlideButton({ label, onConfirm, loading, strong }: { label: string; onConfirm: () => void; loading?: boolean; /** dunkle Fläche mit weißem Griff und Haken (Navigation) */ strong?: boolean }) {
  const [slide] = useState(() => new Slide()), [hint, setHint] = useState(false), [n, setN] = useState(0), reduced = useReducedMotion();
  useEffect(() => { slide.set(!loading, () => { onConfirm(); setN(k => k + 1); }); }, [slide, loading, onConfirm]);
  // Geht es danach nicht weiter (Rückfrage, Fehler), rutscht der Griff zurück
  useEffect(() => { if (loading || !n) return; const t = setTimeout(() => slide.to(0), 500); return () => clearTimeout(t); }, [slide, loading, n]);
  if (easy.on || reduced) return <Button label={label} kind="outline" loading={loading} onPress={onConfirm} />;
  return <View style={{ gap: 2 }}>
    <View testID="wischen" {...slide.pan.panHandlers} onLayout={e => slide.measure(e.nativeEvent.layout.width)} style={[{ borderRadius: 28, backgroundColor: strong ? paint('#0A1E50') : C.soft, overflow: 'hidden' }, Platform.OS === 'web' && ({ touchAction: 'pan-y', ...calm } as object)]}>
      <Pressable disabled={loading} onPress={() => { if (!slide.justMoved()) setHint(true); }} accessibilityRole="button" accessibilityLabel={say(label)} style={{ height: KNOB + 8, justifyContent: 'center', paddingLeft: KNOB + 14, paddingRight: 18 }}>
        <T w="semibold" size={16} color={strong ? '#fff' : C.blue} center>{label}</T>
      </Pressable>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 4, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: strong ? '#fff' : C.fill, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: slide.x }] }}>
        {loading ? <ActivityIndicator color={strong ? '#0A1E50' : '#fff'} /> : <Icon name={strong ? 'check' : 'arrow'} size={22} color={strong ? '#0A1E50' : '#fff'} />}
      </Animated.View>
    </View>
    {!strong && <T size={13.5} color={C.muted} center>Zum Bestätigen nach rechts wischen</T>}
    {hint && !loading && <LinkBtn label="Ohne Wischen bestätigen" size={14.5} onPress={onConfirm} />}
  </View>;
}
