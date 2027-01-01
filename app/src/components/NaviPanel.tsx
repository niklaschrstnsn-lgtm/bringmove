/* Nächster Abbiegehinweis über der Karte, dazu die ganze Wegbeschreibung und die Ansage (lib/navi.ts) */
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T, Toggle } from './ui';
import { Icon } from './Icon';
import { C, paint } from '@/lib/theme';
import { canSpeak, distText, hush, speak, type NaviRoute, type whereOn } from '@/lib/navi';

/** Drehung des Pfeils je Art des Hinweises (OpenRouteService) */
const TURN: Record<number, number> = { 0: -90, 1: 90, 2: -135, 3: 135, 4: -45, 5: 45, 6: 0, 9: 180, 11: 0, 12: -30, 13: 30 };
function Turn({ type, size, color }: { type: number; size: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    {type === 10 ? <Path d="M6 21V4h11l-2.5 4L17 12H6" stroke={color} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      : type === 0 || type === 1 ? <Path d="M6 21V12a3 3 0 0 1 3-3h10M14 4l5 5-5 5" stroke={color} strokeWidth={2.8} fill="none" strokeLinecap="round" strokeLinejoin="round" transform={type === 0 ? 'matrix(-1 0 0 1 24 0)' : undefined} />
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
  // „Rechts abbiegen, Heidelberger Straße“: die Straße steht in einer eigenen Zeile mit Nadel
  const tail = s.name ? `, ${s.name}` : '', street = tail && s.text.endsWith(tail) ? s.name : null;
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: paint('#0A1E50'), borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16 }}>
    <View style={{ width: 64, alignItems: 'center' }}><Turn type={s.type} size={52} color="#fff" /></View>
    <View style={{ width: 2, alignSelf: 'stretch', marginHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.35)' }} />
    <View style={{ flex: 1, gap: 2 }}><T w="extrabold" size={30} color="#fff">{distText(here.toNext)}</T>
      <T raw w="semibold" size={18} color="#fff">{street ? s.text.slice(0, -tail.length) : s.text}</T>
      {!!street && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="pin" size={17} color="#fff" /><T raw size={15} color="#fff" style={{ flex: 1 }}>{street}</T></View>}</View>
  </View>;
}

/** Alle Schritte ab hier (im Menü der Navigation) */
export function NaviSteps({ route, next }: { route: NaviRoute; next: number }) {
  return <View>
    {route.steps.slice(next).map((s, i) => <View key={`${s.at}-${i}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
      <Turn type={s.type} size={22} color={C.blue} /><T raw size={15} style={{ flex: 1 }}>{s.text}</T></View>)}
  </View>;
}
export function VoiceSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  if (!canSpeak()) return null;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="volume" size={22} color={C.blue} /></View>
    <T w="semibold" size={16} color={C.navy} style={{ flex: 1 }}>Sprachansage</T>
    <Toggle label="Sprachansage" green value={on} onChange={v => { if (v) speak('Ansage ist an.'); else hush(); onChange(v); }} />
  </View>;
}
