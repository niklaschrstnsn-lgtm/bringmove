/* Suchanimationen (Wunsch Eigentümer, 25.12.2026). Zeigen nur, was wirklich passiert: Die Zahl der benachrichtigten Kuriere kommt vom
 * Server, es gibt keine erfundenen Kuriere und keine Prozentzahl, wo niemand weiß, wie lange es dauert. */
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { FadeIn, useReducedMotion } from './anim';
import { Avatar, Icon, T } from './ui';
import { C, R, isDark } from '@/lib/theme';
import { useOffers } from '@/lib/hooks';

const native = Platform.OS !== 'web';

/* ---------- Logo, das von einem Paket gezeichnet wird ---------- */
/** Mittellinie des Bands in logo-band.png (530 × 354), aus der Bilddatei berechnet. Neues Logo → neu berechnen. */
const LINE = '271,108 278,98 286,90 293,82 300,74 308,66 318,58 328,50 340,44 353,39 367,36 381,35 396,36 410,38 424,42 438,48 451,56 462,65 473,77 483,92 489,107 493,123 495,138 494,153 491,168 487,183 480,196 471,209 461,221 450,234 439,246 427,258 383,306 324,243 309,227 294,211 279,195 264,179 249,163 234,147 219,131 204,115 187,101 174,92 162,85 148,81 135,78 122,78 110,79 97,82 85,86 75,93 64,101 54,111 46,122 40,135 37,147 34,160 34,173 37,186 41,198 46,210 53,220 62,228 72,236 82,242 94,246 106,248 118,250 133,248 146,243 158,238 170,230 180,220 206,192'
  .split(' ').map(q => q.split(',').map(Number) as [number, number]);
const AT = LINE.reduce<number[]>((l, q, i) => [...l, i ? l[i - 1] + Math.hypot(q[0] - LINE[i - 1][0], q[1] - LINE[i - 1][1]) : 0], []);
const LEN = AT[AT.length - 1], SHARE = AT.map(x => x / LEN);
/** Rückwärts, damit der noch verdeckte Rest vom Ende her stehen bleibt (positiver Versatz, Safari rechnet negative falsch) */
const COVER = 'M' + [...LINE].reverse().map(q => q.join(' ')).join('L');
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Ein Paket fährt die Schleife entlang, dahinter erscheint unser Logo, am Ende springt die Nadel hinein.
 *  Darunter liegt das echte Logo; ein heller Strich verdeckt den Rest und wird kürzer. Ohne Maske, weil Masken über `id` im Browser ausfallen,
 *  sobald eine versteckte Kopie der Seite offen ist. `loop`: von vorn, solange gewartet wird. */
export function LogoDraw({ width = 280, loop = false, ms = 1700 }: { width?: number; loop?: boolean; ms?: number }) {
  const { draw, pin } = useState(() => ({ draw: new Animated.Value(0), pin: new Animated.Value(0) }))[0], reduced = useReducedMotion(), k = width / 530;
  useEffect(() => {
    if (reduced) { draw.setValue(1); pin.setValue(1); return; }
    draw.setValue(0); pin.setValue(0);
    const once = Animated.sequence([
      Animated.timing(draw, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(pin, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(2)), useNativeDriver: false }),
      ...(loop ? [Animated.delay(1500), Animated.timing(pin, { toValue: 0, duration: 200, useNativeDriver: false }), Animated.timing(draw, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }), Animated.delay(250)] : []),
    ]);
    const a = loop ? Animated.loop(once) : once; a.start(); return () => a.stop();
  }, [draw, pin, loop, ms, reduced]);
  const spot = (axis: 0 | 1) => draw.interpolate({ inputRange: SHARE, outputRange: LINE.map(q => q[axis] * k - 24) });
  return (
    <View aria-hidden pointerEvents="none" style={{ width, height: 354 * k, alignSelf: 'center' }}>
      <Image source={isDark() ? require('@/../assets/images/brand/logo-band-dunkel.png') : require('@/../assets/images/brand/logo-band.png')} style={{ position: 'absolute', width, height: 354 * k }} />
      <Svg width={width} height={354 * k} viewBox="0 0 530 354" style={{ position: 'absolute', overflow: 'visible' }}>
        <AnimatedPath d={COVER} fill="none" stroke={C.soft} strokeWidth={68} strokeLinejoin="miter" strokeDasharray={`${LEN} ${LEN}`} strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [0, LEN] }) as any} />
      </Svg>
      <Animated.Image source={require('@/../assets/images/brand/logo-pin.png')} style={{ position: 'absolute', left: 339 * k, top: 89 * k, width: 97 * k, height: 134 * k, opacity: pin.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: pin.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] }) }] }} />
      <Animated.View style={{ position: 'absolute', left: spot(0), top: spot(1), width: 48, height: 48, borderRadius: 24, backgroundColor: C.card, borderWidth: 3, borderColor: C.blue, alignItems: 'center', justifyContent: 'center', opacity: pin.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' }) }}><Icon name="box" size={26} color={C.accent} /></Animated.View>
    </View>
  );
}

/** Balken ohne Ende: es läuft etwas, wie lange, weiß niemand */
export function WaitBar({ label }: { label: string }) {
  const v = useState(() => new Animated.Value(0))[0], [w, setW] = useState(0), reduced = useReducedMotion(), part = w * 0.35;
  useEffect(() => {
    if (reduced) { v.setValue(0.5); return; }
    v.setValue(0); const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: native })); a.start(); return () => a.stop();
  }, [v, reduced]);
  return <View accessibilityRole="progressbar" accessibilityLabel={label} onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: 6, marginVertical: 4, borderRadius: 3, backgroundColor: C.soft, overflow: 'hidden' }}>
    {!!w && <Animated.View style={{ width: part, height: 6, borderRadius: 3, backgroundColor: C.fill, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-part, w] }) }] }} />}
  </View>;
}

const FOUND_MS = 1700, DONE_MS = 3200;
/** Direkt nach dem Veröffentlichen, gut 3 Sekunden, antippen überspringt. n = wirklich benachrichtigte Kuriere, null = unbekannt */
export function SearchIntro({ n, onDone }: { n: number | null; onDone: () => void }) {
  const [found, setFound] = useState(false), reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) { onDone(); return; }
    const timers = [setTimeout(() => setFound(true), FOUND_MS), setTimeout(onDone, DONE_MS)];
    return () => timers.forEach(clearTimeout);
  }, [reduced, onDone]);
  return (
    <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Suche überspringen" style={{ paddingTop: 120, minHeight: 560 }}>
      <LogoDraw ms={FOUND_MS} />
      <View style={{ gap: 10, marginTop: 56 }}>
        <T accessibilityRole="header" w="bold" size={24} color={C.navy} center>{found ? 'Deine Anfrage ist online' : 'Wir suchen passende Kuriere'}</T>
        {found ? <FadeIn distance={8}><T w="semibold" size={17} color={n ? C.blue : C.navySoft} center>{reachText(n)}</T></FadeIn> : <T size={16} color={C.navySoft} center>Größe, Strecke und Zeit werden abgeglichen</T>}
      </View>
    </Pressable>
  );
}
/** Ehrliche Zeile dazu, wer die Anfrage bekommen hat */
export const reachText = (n: number | null) => n == null ? 'Kuriere in deiner Nähe werden informiert' : n ? `${n} ${n === 1 ? 'Kurier' : 'Kuriere'} benachrichtigt` : 'Gerade ist kein passender Kurier verfügbar. Deine Anfrage bleibt online.';

/** Kurier: schmale Zeile über der Auftragsliste. Die Aufträge darunter warten nicht auf die Animation. */
export function SearchStrip({ count }: { count: number | undefined }) {
  const [early, setEarly] = useState(true);
  useEffect(() => { const t = setTimeout(() => setEarly(false), 1100); return () => clearTimeout(t); }, []);
  const busy = early || count === undefined;
  if (!busy && !count) return null; // dafür steht schon der Hinweis „Keine passenden Anfragen“ da
  return <View style={{ gap: 9, padding: 14, borderRadius: R.card, backgroundColor: C.soft2 }}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name={busy ? 'search' : 'check'} size={19} color={C.blue} /><T w="semibold" size={15} color={C.navy} style={{ flex: 1 }}>{busy ? 'Passende Aufträge werden gesucht' : count === 1 ? '1 passender Auftrag gefunden' : `${count} passende Aufträge gefunden`}</T></View>
    {busy ? <WaitBar label="Aufträge werden gesucht" /> : <View style={{ height: 6, marginVertical: 4, borderRadius: 3, backgroundColor: C.fill }} />}
  </View>;
}

/** Bilder der Kuriere, die schon ein Angebot gemacht haben */
export function OfferFaces({ id }: { id: string }) {
  const list = useOffers(id).data ?? [];
  if (!list.length) return null;
  return <FadeIn style={{ flexDirection: 'row' }}>{list.slice(0, 5).map((f, i) => <View key={f.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 24, borderWidth: 2, borderColor: C.card }}><Avatar initials={f.driver.initials} uri={f.driver.avatarUrl} size={40} /></View>)}</FadeIn>;
}
