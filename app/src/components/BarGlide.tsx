/** Heller Fleck hinter dem aktiven Punkt der unteren Leiste (Vorlage des Eigentümers, Video 31.12.2026): Er gleitet beim Wechsel
 *  zum nächsten Punkt und folgt dem Finger, wenn man über die Leiste wischt. Loslassen öffnet den Punkt darunter. Antippen geht immer. */
import { useEffect, useState } from 'react';
import { Animated, PanResponder } from 'react-native';
import { buzz, useReducedMotion } from './anim';
import { isDark } from '@/lib/theme';

const HIGH = 54, OUT = 2; // etwas breiter als der Punkt selbst, ohne das Nachbarwort zu berühren
type Spot = { x: number; w: number };

/** Eigene Klasse, damit eine laufende Geste neue Daten (die App lädt alle paar Sekunden) übersteht */
class Glide {
  x = new Animated.Value(0); w = new Animated.Value(0); seen = new Animated.Value(0);
  private spots = new Map<string, Spot>(); private names: string[] = []; private active = ''; private still = false; private width = 0; private left = 0;
  private ready = false; private last = 0; private drag = false; private over = ''; private timer?: ReturnType<typeof setTimeout>;
  private open: (name: string) => void = () => {}; private hover: (name: string | null) => void = () => {};
  set(names: string[], active: string, still: boolean, open: (name: string) => void, hover: (name: string | null) => void) {
    const moved = active !== this.active; this.names = names; this.active = active; this.still = still; this.open = open; this.hover = hover;
    if (moved && !this.drag) this.settle();
  }
  bar(view: { measureInWindow: (done: (x: number) => void) => void } | null, width: number) { this.width = width; view?.measureInWindow(x => { this.left = x; }); this.settle(true); }
  spot(name: string, s: Spot) { this.spots.set(name, s); if (!this.drag) this.settle(!this.ready); }
  private settle(jump = false) { const s = this.names.includes(this.active) ? this.spots.get(this.active) : undefined; if (!s || !this.width) { this.seen.setValue(0); this.ready = false; return; } this.seen.setValue(1); this.move(s, jump || !this.ready); this.ready = true; }
  private move(s: Spot, jump: boolean) {
    if (jump || this.still) { this.x.stopAnimation(); this.w.stopAnimation(); this.x.setValue(s.x - OUT); this.w.setValue(s.w + 2 * OUT); return; }
    const spring = (v: Animated.Value, toValue: number) => Animated.spring(v, { toValue, friction: 9, tension: 90, useNativeDriver: false });
    Animated.parallel([spring(this.x, s.x - OUT), spring(this.w, s.w + 2 * OUT)]).start();
  }
  /** Gleich beim Antippen losgleiten; öffnet der Punkt keine Seite (Plus, noch gesperrt), geht es danach zurück */
  go(name: string) { const s = this.spots.get(name); if (s && this.ready) this.move(s, false); clearTimeout(this.timer); this.timer = setTimeout(() => { if (!this.drag) this.settle(); }, 320); }
  /** Direkt nach dem Wischen zählt ein Tipp nicht (der Browser schickt noch einen Klick) */
  justMoved() { return Date.now() - this.last < 350; }
  private follow(pageX: number) {
    const x = pageX - this.left; this.last = Date.now(); this.seen.setValue(1);
    let near = '', best = Infinity; for (const n of this.names) { const s = this.spots.get(n); if (!s) continue; const d = Math.abs(s.x + s.w / 2 - x); if (d < best) { best = d; near = n; } }
    if (near && near !== this.over) { if (this.over) buzz('light'); this.over = near; this.hover(near); }
    const w = (this.spots.get(near)?.w ?? 0) + 2 * OUT; this.x.stopAnimation(); this.w.stopAnimation(); this.w.setValue(w); this.x.setValue(Math.max(-OUT, Math.min(this.width + OUT - w, x - w / 2)));
  }
  private end(choose: boolean) { const name = this.over; this.drag = false; this.over = ''; this.last = Date.now(); this.hover(null); if (choose && name && name !== this.active) { this.go(name); this.open(name); } else this.settle(); }
  pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => this.width > 0 && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_e, g) => { this.drag = true; this.over = this.active; this.follow(g.moveX || g.x0); },
    onPanResponderMove: (_e, g) => this.follow(g.moveX),
    // weit über oder unter der Leiste losgelassen: abgebrochen
    onPanResponderRelease: (_e, g) => this.end(Math.abs(g.dy) < 90),
    onPanResponderTerminate: () => this.end(false),
  });
}

export function useGlide(names: string[], active: string, open: (name: string) => void) {
  const [glide] = useState(() => new Glide()), [over, setOver] = useState<string | null>(null), still = useReducedMotion();
  useEffect(() => { glide.set(names, active, still, open, setOver); }, [glide, names, active, still, open]);
  return { glide, /** Punkt unter dem Finger, solange gewischt wird */ over };
}

export function GlideSpot({ glide }: { glide: Glide }) {
  return <Animated.View aria-hidden pointerEvents="none" testID="leiste-fleck" style={{ position: 'absolute', top: '50%', left: 0, width: glide.w, height: HIGH, marginTop: -HIGH / 2, borderRadius: HIGH / 2, backgroundColor: isDark() ? 'rgba(255,255,255,0.13)' : 'rgba(11,31,91,0.09)', opacity: glide.seen, transform: [{ translateX: glide.x }] }} />;
}
