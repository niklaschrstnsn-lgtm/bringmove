/*
 * Animiertes Logo-Intro beim App-Start (wie bei Uber):
 * 1. Das leuchtende Logo steht wie im System-Startbild in der Mitte (schwarzer Grund) und „atmet“ kurz auf.
 * 2. Es holt Schwung, rückt nach oben, „BringMove“ erscheint Buchstabe für Buchstabe darunter.
 * 3. Das Paket „fährt“ nach rechts los, der schwarze Grund blendet aus und gibt die App frei.
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { F } from '@/lib/theme';
import { useReducedMotion } from './anim';

const native = Platform.OS !== 'web';
const GLOW = require('@/assets/images/brand/logo-glow.png');
const SIZE = 240;   // entspricht imageWidth des System-Startbilds (app.json)
const WORD = 'BringMove';

export function Intro({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [breathe] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [letters] = useState(() => [...WORD].map(() => new Animated.Value(0)));
  const [dash] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {}); // natives Startbild → nahtlos in diese Animation
    if (reduced) { Animated.timing(fade, { toValue: 0, duration: 300, delay: 500, useNativeDriver: native }).start(onDone); return; }
    const t = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic), delay = 0) =>
      Animated.timing(v, { toValue, duration, easing, delay, useNativeDriver: native });
    Animated.sequence([
      Animated.delay(120),
      t(breathe, 1, 620, Easing.inOut(Easing.quad)),                    // Aufleuchten + Schwung holen
      Animated.parallel([
        t(lift, 1, 560, Easing.bezier(0.2, 0.9, 0.3, 1)),               // nach oben, kleiner
        Animated.stagger(42, letters.map(v => t(v, 1, 360, Easing.out(Easing.cubic), 140))),
      ]),
      Animated.delay(480),
      Animated.parallel([
        t(dash, 1, 520, Easing.bezier(0.6, 0, 0.9, 0.5)),               // losfahren
        t(fade, 0, 420, Easing.in(Easing.quad), 200),
      ]),
    ]).start(({ finished }) => finished && onDone());
  }, [reduced, breathe, lift, letters, dash, fade, onDone]);

  const scale = Animated.multiply(
    breathe.interpolate({ inputRange: [0, 0.45, 0.75, 1], outputRange: [1, 1.08, 0.97, 1] }),
    lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.72] }),
  );
  const nudgeX = breathe.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0, -10, 0] });
  const x = Animated.add(nudgeX, dash.interpolate({ inputRange: [0, 1], outputRange: [0, width + 260] }));
  const y = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -46] });
  const glow = breathe.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0.55, 0.25] });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: fade, alignItems: 'center', justifyContent: 'center', zIndex: 100 }]}>
      <Animated.View style={{ width: SIZE, height: SIZE, transform: [{ translateX: x }, { translateY: y }, { scale }] }}>
        <Image source={GLOW} style={{ width: SIZE, height: SIZE }} />
        {/* zweite Ebene verstärkt das Leuchten beim „Atmen“ */}
        <Animated.Image source={GLOW} style={{ position: 'absolute', width: SIZE, height: SIZE, opacity: glow }} />
      </Animated.View>
      <View style={{ position: 'absolute', top: '50%', marginTop: 52, flexDirection: 'row' }}>
        {[...WORD].map((ch, i) => (
          <Animated.View key={i} style={{ opacity: Animated.multiply(letters[i], dash.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' })),
            transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
            <Text style={{ fontFamily: F.extrabold, fontSize: 40, color: '#fff', letterSpacing: -0.8, lineHeight: 50 }}>{ch}</Text>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}
