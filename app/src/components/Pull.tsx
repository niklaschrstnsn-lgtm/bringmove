/* Nach unten ziehen lädt die Seite neu (Wunsch Eigentümer 31.12.2026). Gilt über `Screen` für jede Seite.
 * In der Store-App macht das Betriebssystem die Bewegung (RefreshControl), im Browser gibt es das nicht, deshalb hier von Hand. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { C } from '@/lib/theme';
import { reloadShown } from '@/lib/session';
import { Icon } from './Icon';

const ENOUGH = 64, MAX = 96;
/** Hier gehört die Bewegung etwas anderem: Karten zum Verschieben, Textfelder */
const taken = (t: EventTarget | null, root: HTMLElement) => {
  for (let e = t as HTMLElement | null; e && e !== root; e = e.parentElement) if (/^(TEXTAREA|INPUT)$/.test(e.tagName) || getComputedStyle(e).touchAction === 'none') return true;
  return false;
};

export function usePull(scroller: RefObject<unknown>, on: boolean, also?: () => void) {
  const [dy, setDy] = useState(0), [busy, setBusy] = useState(false), latest = useRef(also);
  useEffect(() => { latest.current = also; });
  const reload = useCallback(() => {
    setBusy(true); latest.current?.();
    // Mindestens kurz zeigen, sonst sieht man nicht, dass etwas passiert ist; bei schlechtem Netz nicht ewig drehen
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
    void Promise.all([Promise.race([reloadShown().catch(() => {}), wait(8000)]), wait(600)]).then(() => setBusy(false));
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const el = (scroller.current as { getScrollableNode?: () => HTMLElement } | null)?.getScrollableNode?.();
    if (!el) return;
    el.style.overscrollBehaviorY = 'contain'; // sonst lädt der Browser zusätzlich die ganze App neu
    let from: { x: number; y: number } | null = null, now = 0;
    const start = (e: TouchEvent) => { from = e.touches.length === 1 && el.scrollTop <= 0 && !taken(e.target, el) ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null; now = 0; };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const x = e.touches[0]!.clientX - from.x, y = e.touches[0]!.clientY - from.y;
      if (e.touches.length > 1 || el.scrollTop > 0 || (!now && (y < -4 || Math.abs(x) > Math.max(10, y)))) { from = null; now = 0; setDy(0); return; }
      now = y > 8 ? Math.min(MAX, (y - 8) * 0.5) : 0; setDy(now);
    };
    const end = () => { if (from && now >= ENOUGH) reload(); from = null; now = 0; setDy(0); };
    const o = { passive: true };
    el.addEventListener('touchstart', start, o); el.addEventListener('touchmove', move, o); el.addEventListener('touchend', end, o); el.addEventListener('touchcancel', end, o);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [scroller, on, reload]);
  return { dy, busy, reload };
}

export function PullMark({ dy, busy }: { dy: number; busy: boolean }) {
  if (Platform.OS !== 'web' || (!dy && !busy)) return null;
  const ready = dy >= ENOUGH;
  return <View pointerEvents="none" accessibilityRole="progressbar" accessibilityLabel={busy ? 'Seite wird aktualisiert' : 'Ziehen zum Aktualisieren'} style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: (busy ? ENOUGH : dy) - 40, alignItems: 'center' }}>
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.sheet, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      {busy ? <ActivityIndicator color={C.blue} /> : <View style={{ transform: [{ rotate: `${ready ? 180 : dy * 2}deg` }] }}><Icon name="refresh" size={20} color={ready ? C.blue : C.muted} /></View>}
    </View></View>;
}
