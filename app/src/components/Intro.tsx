/*
 * Logo-Intro beim App-Start auf weißem Grund (neues Logo, 21.12.2026):
 * 1. Das Zeichen (Schleife mit Standort-Nadel) federt aus der Mitte herein und dreht sich dabei leicht auf.
 * 2. Der Schriftzug „BringMove“ schiebt sich von links nach rechts aus dem Zeichen heraus.
 * 3. Kurz stehen lassen, dann blendet das Intro aus.
 * Ein einziger Fortschrittswert (0 … DURATION ms) steuert alles – läuft gleich auf Web, iOS und Android.
 */
import { deskStart } from '@/lib/desk';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { LOGO, LOGO_RATIO } from './Start';
import { useReducedMotion } from './anim';

const DURATION = 2700;
/* Zeitplan in ms */
const T = { mark: [0, 750], word: [700, 1500], out: [2300, 2700] } as const;
/* Anteil des Zeichens an der Breite der Logo-Datei (Rest = Schriftzug) */
const MARK_SHARE = 450 / 1313;
const H = 64, W = H * LOGO_RATIO;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const phase = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
/** Feder: überschießt kurz und pendelt sich ein */
const spring = (p: number) => (p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(9 * p));

/** Im Browser nur beim ersten Start auf diesem Gerät: Bei jedem Neuladen verdeckte das Logo sonst 2 bis 3 Sekunden lang die fertige Seite
 *  (App-Test 25.12.2026). In den Apps bleibt es beim Start, dort wird nicht neu geladen. */
const SEEN = 'bringmove.intro';
export function introNeeded() {
  if (Platform.OS !== 'web') return true;
  if (deskStart()) return false;
  try { if (localStorage.getItem(SEEN)) return false; localStorage.setItem(SEEN, '1'); return true; } catch { return false; }
}

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const [elapsed, setT] = useState(0);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {}); // natives Startbild (weiß) → nahtlos in diese Animation
    if (reduced) { const id = setTimeout(onDone, 700); return () => clearTimeout(id); }
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      const e = performance.now() - start;
      setT(Math.min(e, DURATION));
      if (e < DURATION) raf = requestAnimationFrame(tick); else onDone();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, onDone]);

  const t = reduced ? T.word[1] : elapsed; // weniger Bewegung: gleich das fertige Logo
  const m = spring(phase(t, T.mark));
  const w = easeOut(phase(t, T.word));
  const out = easeOut(phase(t, T.out));
  // Während das Zeichen erscheint, steht es mittig; danach wandert es nach links, der Schriftzug wird sichtbar
  const visible = W * (MARK_SHARE + (1 - MARK_SHARE) * w);
  const shift = (W - visible) / 2;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: 1 - out, alignItems: 'center', justifyContent: 'center', zIndex: 100 }]}>
      <View style={{ width: W, height: H, transform: [{ translateX: shift }, { scale: 1 + out * 0.06 }] }} accessibilityLabel="BringMove">
        <View style={{ width: visible, height: H, overflow: 'hidden', opacity: Math.min(1, m * 1.4), transform: [{ scale: 0.55 + 0.45 * m }, { rotate: `${(1 - m) * -12}deg` }] }}>
          <Image source={LOGO} style={{ width: W, height: H }} resizeMode="contain" />
        </View>
      </View>
    </View>
  );
}
