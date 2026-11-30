/*
 * Animiertes Logo-Intro beim App-Start (wie bei Uber):
 * 1. Der Würfel steht wie im System-Startbild in der Mitte und macht einen kleinen Hüpfer.
 * 2. Er rückt nach links, Speed-Lines schießen heraus, „BringMove“ erscheint Buchstabe für Buchstabe.
 * 3. Das Paket „fährt“ nach rechts los, die blaue Fläche blendet aus und gibt die App frei.
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';
import { C, F } from '@/lib/theme';
import { useReducedMotion } from './anim';

const native = Platform.OS !== 'web';
const CUBE = 94;            // entspricht der Würfelgröße im System-Startbild (imageWidth 110)
const WORD = 'BringMove';
const SHIFT = 104;          // wie weit der Würfel nach links rückt

function Cube({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="20 2 40 40">
      <Path d="M40 2 60 12v20L40 42 20 32V12z" fill="#fff" />
      <Path d="M20 12l20 10 20-10M40 22v20" stroke={C.blue} strokeWidth={2.6} fill="none" strokeLinejoin="round" />
      <Path d="M30 7l20 10" stroke="#8FB0FF" strokeWidth={3.2} />
    </Svg>
  );
}

export function Intro({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [hop] = useState(() => new Animated.Value(0));
  const [slide] = useState(() => new Animated.Value(0));
  const [lines] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  const [letters] = useState(() => [...WORD].map(() => new Animated.Value(0)));
  const [dash] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {}); // natives Startbild → nahtlos in diese Animation
    if (reduced) {
      Animated.timing(fade, { toValue: 0, duration: 300, delay: 400, useNativeDriver: native }).start(onDone);
      return;
    }
    const t = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic), delay = 0) =>
      Animated.timing(v, { toValue, duration, easing, delay, useNativeDriver: native });
    Animated.sequence([
      Animated.delay(150),
      // 1. Hüpfer
      t(hop, 1, 520, Easing.bezier(0.3, 0, 0.3, 1)),
      // 2. nach links + Speed-Lines + Schriftzug
      Animated.parallel([
        t(slide, 1, 520, Easing.bezier(0.2, 0.9, 0.3, 1)),
        Animated.stagger(70, lines.map(v => t(v, 1, 360, Easing.out(Easing.back(1.6)), 120))),
        Animated.stagger(38, letters.map(v => t(v, 1, 340, Easing.out(Easing.cubic), 160))),
      ]),
      Animated.delay(520),
      // 3. losfahren und App freigeben
      Animated.parallel([
        t(dash, 1, 520, Easing.bezier(0.6, 0, 0.9, 0.5)),
        t(fade, 0, 420, Easing.in(Easing.quad), 220),
      ]),
    ]).start(({ finished }) => finished && onDone());
  }, [reduced, hop, slide, lines, letters, dash, fade, onDone]);

  const groupX = Animated.add(slide.interpolate({ inputRange: [0, 1], outputRange: [0, -SHIFT] }), dash.interpolate({ inputRange: [0, 1], outputRange: [0, width + 200] }));
  const hopY = hop.interpolate({ inputRange: [0, 0.25, 0.6, 1], outputRange: [0, 6, -22, 0] });
  const squashY = hop.interpolate({ inputRange: [0, 0.25, 0.6, 0.85, 1], outputRange: [1, 0.86, 1.06, 0.96, 1] });
  const squashX = hop.interpolate({ inputRange: [0, 0.25, 0.6, 0.85, 1], outputRange: [1, 1.1, 0.95, 1.03, 1] });
  const tilt = dash.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-8deg'] });
  const LINE = [{ w: 30, y: 30 }, { w: 20, y: 46 }, { w: 30, y: 62 }];

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.blue, opacity: fade, alignItems: 'center', justifyContent: 'center', zIndex: 100 }]}>
      <Animated.View style={{ width: CUBE, height: CUBE, transform: [{ translateX: groupX }] }}>
        {/* Speed-Lines links vom Würfel; strecken sich beim Losfahren */}
        {LINE.map((l, i) => (
          <Animated.View key={i} style={{ position: 'absolute', right: CUBE + 8, top: l.y - 4, height: 8, width: l.w, borderRadius: 4, backgroundColor: '#fff',
            opacity: lines[i], transform: [
              { translateX: lines[i].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { scaleX: dash.interpolate({ inputRange: [0, 1], outputRange: [1, 4] }) },
            ] }} />
        ))}
        <Animated.View style={{ transform: [{ translateY: hopY }, { scaleX: squashX }, { scaleY: squashY }, { rotate: tilt }] }}><Cube size={CUBE} /></Animated.View>
        {/* Schriftzug */}
        <View style={{ position: 'absolute', left: CUBE + 16, top: CUBE / 2 - 26, flexDirection: 'row' }}>
          {[...WORD].map((ch, i) => (
            <Animated.View key={i} style={{ opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>
              <Text style={{ fontFamily: F.extrabold, fontSize: 40, color: '#fff', letterSpacing: -0.8, lineHeight: 52 }}>{ch}</Text>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}
