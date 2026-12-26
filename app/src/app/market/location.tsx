/* Marktplatz: Standort & Umkreis – eigene Seite wie bei Kleinanzeigen.
 * Oben Ort suchen (PLZ oder Ortsname), darunter die Karte, unten Schieberegler für den Umkreis: der Kreis wächst beim Ziehen mit.
 * „Anwenden“ speichert in den gemeinsamen Marktplatz-Standort (lib/market.ts) und geht zurück. */
import { MarketSoon } from '@/components/MarketSoon';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, HeaderSub, Info, LinkBtn, Screen, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { RadiusMap } from '@/components/RadiusMap';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { setMarketPlace, useMarketPlace, useMarketLive } from '@/lib/market';
import { usePlace, zipOk } from '@/lib/places';

const STEPS = [1, 2, 5, 10, 15, 25, 50, 100];
type Town = { name: string; state: string; zip: string; zipCount: number };

function MarketLocation() {
  const cur = useMarketPlace();
  const [zip, setZip] = useState(cur.zip);
  const [text, setText] = useState('');
  const [km, setKm] = useState(cur.radius ? Number(cur.radius) : 10);
  const [whole, setWhole] = useState(!!cur.zip && !cur.radius);
  const info = usePlace(zip, 'market').data;
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const towns = useQuery({ queryKey: ['places', q], queryFn: () => get<Town[]>(`/places?q=${encodeURIComponent(q)}`), enabled: q.length >= 2 && !/^\d+$/.test(q) });
  const typing = text.length > 0;
  const pick = (z: string) => { setZip(z); setText(''); };
  const onText = (v: string) => {
    if (/^\d+$/.test(v)) { const d = v.slice(0, 5); setText(d); if (zipOk(d)) pick(d); return; }
    setText(v);
  };
  const apply = () => { setMarketPlace({ zip, radius: zip && !whole ? String(km) : '' }); router.back(); };
  const everywhere = () => { setMarketPlace({ zip: '', radius: '' }); router.back(); };
  const label = info?.known ? `${info.name}${info.state ? ` (${zip})` : ''}` : zip;

  return (
    <Screen header={<HeaderSub title="Standort & Umkreis" />}
      footer={<View style={{ gap: 2 }}>
        <Button label="Anwenden" onPress={apply} why="Diese Postleitzahl kennen wir nicht." disabled={!!zip && !info?.known} />
        <LinkBtn label="Überall suchen" size={14.5} color={C.muted} onPress={everywhere} />
      </View>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52, borderRadius: 13, backgroundColor: C.soft }}>
        <Icon name="pin" size={20} color={C.blue} />
        <TextInput value={typing ? text : label} onChangeText={onText} onFocus={() => setText('')} placeholder="PLZ oder Ort eingeben" placeholderTextColor={C.muted}
          accessibilityLabel="PLZ oder Ort" style={{ flex: 1, fontSize: 16, color: C.navy, paddingVertical: 12, outlineStyle: 'none' } as object} />
        {(typing || zip) && <Pressable onPress={() => { setText(''); setZip(''); }} accessibilityRole="button" accessibilityLabel="Ort löschen" hitSlop={8}><Icon name="x" size={20} color={C.muted} /></Pressable>}
      </View>

      {typing && !/^\d+$/.test(text) && (towns.data?.length ?? 0) > 0 && <View style={{ borderRadius: 13, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}>
        {towns.data!.slice(0, 6).map(t => <Pressable key={t.name + t.zip} onPress={() => pick(t.zip)} accessibilityRole="button" accessibilityLabel={`${t.name}, ${t.state}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 48, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Icon name="pin" size={17} color={C.muted} /><T size={15} color={C.navy} style={{ flex: 1 }}>{t.name}</T><T size={13} color={C.muted}>{t.state}</T>
        </Pressable>)}
      </View>}

      {zipOk(zip) && info?.known ? <>
        <RadiusMap zip={zip} km={whole ? 1 : km} height={300} grow />
        <View style={{ gap: 10, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.card }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="bold" size={17} color={C.navy}>Umkreis wählen</T>
            <T w="bold" size={17} color={C.blue}>{whole ? 'nur dieser Ort' : `${km} km`}</T>
          </View>
          <RadiusSlider value={km} onChange={v => { setKm(v); setWhole(false); }} />
          <Pressable onPress={() => setWhole(!whole)} accessibilityRole="checkbox" accessibilityState={{ checked: whole }} aria-checked={whole} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}>
            <Icon name={whole ? 'check' : 'pin'} size={18} color={whole ? C.blue : C.muted} /><T size={14.5} color={C.navy}>Nur in {info.name} suchen, ohne Umkreis</T>
          </Pressable>
        </View>
        <Info tone="grey">Wir zeigen dir Inserate in deinem ausgewählten Umkreis. Sortierung „Nähe“ zeigt die nächsten zuerst.</Info>
      </> : !typing && <Info tone="grey">Gib deine PLZ oder deinen Ort ein. Danach wählst du auf der Karte, wie weit du suchen willst.</Info>}
    </Screen>
  );
}

/** Schieberegler mit festen Stufen (1–100 km): tippen oder ziehen, Pfeiltasten für Tastatur/Screenreader */
function RadiusSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, STEPS.indexOf(value));
  const pos = (i: number) => (w ? (i / (STEPS.length - 1)) * w : 0);
  const at = (e: GestureResponderEvent) => {
    if (!w) return;
    const i = Math.round(Math.min(1, Math.max(0, e.nativeEvent.locationX / w)) * (STEPS.length - 1));
    if (STEPS[i] !== value) onChange(STEPS[i]);
  };
  const step = (d: number) => onChange(STEPS[Math.min(STEPS.length - 1, Math.max(0, idx + d))]);
  return (
    <View>
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: 40, justifyContent: 'center' }}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={at} onResponderMove={at}
        accessible accessibilityRole="adjustable" accessibilityLabel="Umkreis" accessibilityValue={{ text: `${value} km` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.line }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, width: pos(idx), height: 6, borderRadius: 3, backgroundColor: C.fill }} />
        {STEPS.map((s, i) => <View key={s} pointerEvents="none" style={{ position: 'absolute', left: pos(i) - 2, width: 4, height: 4, borderRadius: 2, backgroundColor: i <= idx ? C.card : C.deepSoft }} />)}
        <View pointerEvents="none" style={{ position: 'absolute', left: pos(idx) - 14, width: 28, height: 28, borderRadius: 14, backgroundColor: C.fill, borderWidth: 4, borderColor: C.card, shadowColor: C.navy, shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
        {STEPS.map(s => <Pressable key={s} onPress={() => onChange(s)} accessibilityRole="button" accessibilityLabel={`${s} km`} hitSlop={6}>
          <T size={12} w={s === value ? 'bold' : 'medium'} color={s === value ? C.blue : C.muted}>{s}</T>
        </Pressable>)}
      </View>
    </View>
  );
}

/** Marktplatz vorerst aus: nur „Bald verfügbar“ */
export default function MarketLocationGate() { return useMarketLive() ? <MarketLocation /> : <MarketSoon />; }
