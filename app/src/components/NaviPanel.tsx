/* Nächster Abbiegehinweis über der Karte, dazu die ganze Wegbeschreibung und die Ansage (lib/navi.ts) */
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinkBtn, T } from './ui';
import { C } from '@/lib/theme';
import { canSpeak, distText, hush, speak, type NaviRoute, type whereOn } from '@/lib/navi';

/** Drehung des Pfeils je Art des Hinweises (OpenRouteService) */
const TURN: Record<number, number> = { 0: -90, 1: 90, 2: -135, 3: 135, 4: -45, 5: 45, 6: 0, 9: 180, 11: 0, 12: -30, 13: 30 };
function Turn({ type, size, color }: { type: number; size: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    {type === 10 ? <Path d="M6 21V4h11l-2.5 4L17 12H6" stroke={color} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      : type === 7 || type === 8 ? <><Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={2.4} fill="none" /><Path d="M12 22v-5M17 12h5m-3-3 3 3-3 3" stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></>
        : <Path d="M12 21V4M5 11l7-7 7 7" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${TURN[type] ?? 0} 12 12)`} />}
  </Svg>;
}

export function NaviBanner({ route, here, slow, voice }: { route: NaviRoute; here: ReturnType<typeof whereOn>; slow: boolean; voice: boolean }) {
  const s = route.steps[here.next], said = useRef('');
  const near = slow ? 15 : 40, early = slow ? 60 : 250, phase = here.toNext <= near ? 'jetzt' : here.toNext <= early ? 'bald' : '';
  useEffect(() => {
    const key = `${s?.at}-${phase}`;
    if (!voice || !s || !phase || said.current === key) return;
    said.current = key;
    speak(phase === 'jetzt' ? s.text : `In ${Math.max(10, Math.round(here.toNext / 10) * 10)} Metern: ${s.text}`);
  }, [voice, s, phase, here.toNext]);
  if (!s) return null;
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: C.fill, paddingHorizontal: 18, paddingVertical: 14 }}>
    <Turn type={s.type} size={44} color="#fff" />
    <View style={{ flex: 1 }}><T w="extrabold" size={24} color="#fff">{distText(here.toNext)}</T><T raw w="semibold" size={17} color="#fff">{s.text}</T></View>
  </View>;
}

/** Alle Schritte ab hier, auf Wunsch aufgeklappt */
export function NaviSteps({ route, next }: { route: NaviRoute; next: number }) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 4 }}>
    <LinkBtn label={open ? 'Wegbeschreibung ausblenden' : 'Ganze Wegbeschreibung anzeigen'} size={15} onPress={() => setOpen(v => !v)} />
    {open && route.steps.slice(next).map((s, i) => <View key={`${s.at}-${i}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
      <Turn type={s.type} size={22} color={C.blue} /><T raw size={15} style={{ flex: 1 }}>{s.text}</T></View>)}
  </View>;
}
export function VoiceSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  if (!canSpeak()) return null;
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel="Ansage" onPress={() => { if (on) hush(); else speak('Ansage ist an.'); onChange(!on); }} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T w="semibold" size={15} color={C.blue}>{on ? 'Ansage ist an' : 'Ansage ist aus'}</T></Pressable>;
}
