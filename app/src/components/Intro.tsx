/*
 * Logo-Intro beim App-Start auf weißem Grund: das Logo baut sich Stück für Stück auf.
 * 1. Die drei Tempo-Striche schießen von links herein.
 * 2. Das Paket fällt ein und federt kurz nach.
 * 3. Die Route zeichnet sich vom Paket zum Kunden, der Wegpunkt leuchtet auf, wenn die Linie ihn erreicht.
 * 4. Die Standort-Nadel fällt auf das Ziel, der Ring darunter breitet sich aus.
 * 5. „BringMove“ erscheint Buchstabe für Buchstabe, dann blendet das Intro aus.
 * Das Logo ist hier als Vektor nachgezeichnet (keine Bilddatei), damit jedes Teil einzeln animiert werden kann.
 * Ein einziger Fortschrittswert (0 … DURATION ms) steuert alles – läuft gleich auf Web, iOS und Android.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polyline, Rect, Stop } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';
import { C, F } from '@/lib/theme';
import { useReducedMotion } from './anim';

const WORD = 'BringMove';
const DURATION = 3000;

/* Zeitplan in ms */
const T = { lines: [0, 380], box: [260, 640], route: [600, 1450], pin: [1380, 1760], ring: [1560, 1950], word: [1700, 2350], out: [2650, 3000] } as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const phase = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** Feder: überschießt kurz und pendelt sich ein */
const spring = (p: number) => (p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(9 * p));

/* Route: zwei kubische Bézier-Kurven vom Paket über den Wegpunkt zum Ziel, vorab in Punkte zerlegt */
type Pt = [number, number];
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]];
});
const NODE: Pt = [196, 178];
const GOAL: Pt = [292, 238];
const ROUTE: Pt[] = [...bez([292, 96], [346, 104], [322, 170], NODE, 40), ...bez(NODE, [96, 170], [80, 236], [188, 240], 40).slice(1), ...bez([188, 240], [228, 243], [262, 240], GOAL, 12).slice(1)];
const NODE_AT = 40 / (ROUTE.length - 1);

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
  const lines = [0, 1, 2].map(i => easeOut(clamp((t - T.lines[0] - i * 70) / (T.lines[1] - T.lines[0] - 140))));
  const box = phase(t, T.box);
  const route = easeInOut(phase(t, T.route));
  const shown = ROUTE.slice(0, Math.max(1, Math.round(route * (ROUTE.length - 1))) + 1);
  const head = shown[shown.length - 1];
  const node = clamp((route - NODE_AT) / 0.08);
  const pin = phase(t, T.pin);
  const ring = easeOut(phase(t, T.ring));
  const out = easeInOut(phase(t, T.out));
  const letterP = (i: number) => easeOut(clamp((t - T.word[0] - i * 55) / 260));

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: 1 - out, alignItems: 'center', justifyContent: 'center', zIndex: 100 }]}>
      <View style={{ alignItems: 'center', transform: [{ scale: 1 + out * 0.06 }] }}>
        <Svg width={250} height={190} viewBox="0 0 360 270">
          <Defs>
            <LinearGradient id="ln" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#3B82F6" stopOpacity={0.35} /><Stop offset="1" stopColor="#2563EB" /></LinearGradient>
            <LinearGradient id="top" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#3B82F6" /><Stop offset="1" stopColor="#2563EB" /></LinearGradient>
            <LinearGradient id="pin" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#3B82F6" /><Stop offset="1" stopColor={C.blue} /></LinearGradient>
          </Defs>

          {/* 1. Tempo-Striche */}
          {[[70, 22, 120], [98, 10, 120], [126, 40, 120]].map(([y, x1, x2], i) => (
            <Rect key={i} x={x1 - (1 - lines[i]) * 140} y={y - 8} width={(x2 - x1) * lines[i]} height={16} rx={8} fill="url(#ln)" opacity={lines[i]} />
          ))}

          {/* 2. Paket (isometrisch) */}
          <G opacity={clamp(box * 3)} transform={`translate(0 ${-46 * (1 - spring(box))})`}>
            <Path d="M212 12 L292 46 L212 80 L132 46 Z" fill="url(#top)" />
            <Path d="M132 46 L212 80 L212 166 L132 132 Z" fill="#1D4ED8" />
            <Path d="M212 80 L292 46 L292 132 L212 166 Z" fill={C.blue} />
            <Path d="M232 30 L252 38 L252 104 L240 100 L232 106 Z" fill="#DBE7FF" opacity={0.9} />
            <Path d="M132 46 L212 80 L292 46" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={3} strokeLinejoin="round" />
          </G>

          {/* 3. Route mit Wegpunkt */}
          {route > 0 && <Polyline points={shown.map(p => p.join(',')).join(' ')} fill="none" stroke="#2563EB" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />}
          {route > 0 && route < 1 && <Circle cx={head[0]} cy={head[1]} r={9} fill="#60A5FA" />}
          {node > 0 && <G>
            <Circle cx={NODE[0]} cy={NODE[1]} r={16 + (1 - node) * 10} fill="#2563EB" opacity={0.25 * (1 - node)} />
            <Circle cx={NODE[0]} cy={NODE[1]} r={13 * spring(node)} fill="#fff" stroke="#2563EB" strokeWidth={6} />
          </G>}

          {/* 4. Ziel-Ring und Standort-Nadel */}
          {ring > 0 && <G>
            <Ellipse cx={GOAL[0]} cy={GOAL[1]} rx={34 * ring} ry={11 * ring} fill="none" stroke="#2563EB" strokeWidth={6} opacity={ring} />
            <Ellipse cx={GOAL[0]} cy={GOAL[1]} rx={54 * ring} ry={18 * ring} fill="none" stroke="#60A5FA" strokeWidth={3} opacity={0.6 * (1 - ring)} />
          </G>}
          {pin > 0 && <G opacity={clamp(pin * 4)} transform={`translate(${GOAL[0] - 24} ${GOAL[1] - 80 - 70 * (1 - spring(pin))}) scale(0.8)`}>
            <Path d="M30 0 C 13.4 0 0 13 0 29.2 C 0 50 30 96 30 96 C 30 96 60 50 60 29.2 C 60 13 46.6 0 30 0 Z" fill="url(#pin)" />
            <Circle cx={30} cy={29} r={12} fill="#fff" />
          </G>}
        </Svg>

        {/* 5. Schriftzug */}
        <View style={{ flexDirection: 'row', marginTop: 6 }} accessibilityLabel="BringMove">
          {[...WORD].map((ch, i) => {
            const p = letterP(i);
            return <Text key={i} style={{ fontFamily: F.extrabold, fontSize: 42, color: C.navy, letterSpacing: -0.8, lineHeight: 50, opacity: p, transform: [{ translateY: (1 - p) * 14 }] }}>{ch}</Text>;
          })}
        </View>
      </View>
    </View>
  );
}
