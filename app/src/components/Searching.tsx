/* Suchanimationen (Wunsch Eigentümer, 25.12.2026). Zeigen nur, was wirklich passiert: Die Zahl der benachrichtigten Kuriere kommt vom
 * Server, es gibt keine erfundenen Punkte auf der Karte und keine Prozentzahl, wo niemand weiß, wie lange es dauert. */
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import { FadeIn, useReducedMotion } from './anim';
import { RadiusMap } from './RadiusMap';
import { Avatar, Icon, T } from './ui';
import { C, R } from '@/lib/theme';
import { useOffers } from '@/lib/hooks';

const native = Platform.OS !== 'web';
const zipOk = (zip?: string) => /^\d{5}$/.test(zip ?? '');

/** Gegend rund um den Abholort, von dort laufen Wellen nach außen */
export function Radar({ zip, height = 240 }: { zip?: string; height?: number }) {
  const waves = useState(() => [0, 1, 2].map(() => new Animated.Value(0)))[0], reduced = useReducedMotion(), size = height * 1.25;
  useEffect(() => {
    if (reduced) { waves.forEach((v, i) => v.setValue(0.3 + i * 0.22)); return; }
    const runs = waves.map((v, i) => { v.setValue(0); return Animated.sequence([Animated.delay(i * 800), Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: native }))]); });
    runs.forEach(a => a.start()); return () => runs.forEach(a => a.stop());
  }, [waves, reduced]);
  return (
    <View aria-hidden pointerEvents="none" style={{ height, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.soft }}>
      {zipOk(zip) && <RadiusMap zip={zip!} km={6} height={height} plain />}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
        {waves.map((v, i) => <Animated.View key={i} style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: C.blue, backgroundColor: C.blue + '2E',
          opacity: v.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 0.75, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }] }} />)}
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.blue, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={23} color="#fff" /></View>
      </View>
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
    {!!w && <Animated.View style={{ width: part, height: 6, borderRadius: 3, backgroundColor: C.blue, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-part, w] }) }] }} />}
  </View>;
}

const STEP_MS = [500, 1700, 2900];
/** Direkt nach dem Veröffentlichen, knapp 3 Sekunden, antippen überspringt. n = wirklich benachrichtigte Kuriere, null = unbekannt */
export function SearchIntro({ zip, n, onDone }: { zip?: string; n: number | null; onDone: () => void }) {
  const [step, setStep] = useState(0), bar = useState(() => new Animated.Value(0))[0], reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) { onDone(); return; }
    Animated.timing(bar, { toValue: 1, duration: STEP_MS[1], easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
    const timers = [setTimeout(() => setStep(1), STEP_MS[0]), setTimeout(() => setStep(2), STEP_MS[1]), setTimeout(onDone, STEP_MS[2])];
    return () => timers.forEach(clearTimeout);
  }, [bar, reduced, onDone]);
  const result = reachText(n), lines = ['Anfrage ist online', 'Passende Kuriere werden gesucht', result];
  return (
    <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Suche überspringen" style={{ gap: 24, paddingTop: 44 }}>
      <Radar zip={zip} height={330} />
      <T accessibilityRole="header" w="bold" size={24} color={C.navy} center>{step < 2 ? 'Wir suchen passende Kuriere' : 'Deine Anfrage ist online'}</T>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.soft, overflow: 'hidden' }}><Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: C.blue, width: bar.interpolate({ inputRange: [0, 1], outputRange: ['4%', '100%'] }) }} /></View>
      <View style={{ gap: 14, minHeight: 104 }}>{lines.slice(0, step + 1).map((l, i) => {
        const done = i < step || step === 2;
        return <FadeIn key={i} distance={8} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: done ? C.blue : '#fff', borderWidth: 1.5, borderColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>{done && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}</View>
          <T w={i === step ? 'semibold' : 'regular'} color={C.navy} style={{ flex: 1 }}>{l}</T></FadeIn>;
      })}</View>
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
    {busy ? <WaitBar label="Aufträge werden gesucht" /> : <View style={{ height: 6, marginVertical: 4, borderRadius: 3, backgroundColor: C.blue }} />}
  </View>;
}

/** Bilder der Kuriere, die schon ein Angebot gemacht haben */
export function OfferFaces({ id }: { id: string }) {
  const list = useOffers(id).data ?? [];
  if (!list.length) return null;
  return <FadeIn style={{ flexDirection: 'row' }}>{list.slice(0, 5).map((f, i) => <View key={f.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 24, borderWidth: 2, borderColor: '#fff' }}><Avatar initials={f.driver.initials} uri={f.driver.avatarUrl} size={40} /></View>)}</FadeIn>;
}
