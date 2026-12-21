/**
 * Preisregler mit Ampel für Privat-Fahrer ohne Gewerbe (Modus 1, Mitbring-Fahrt): Der Preis darf höchstens die Fahrtkosten
 * decken (cap aus dem Backend, privateCapCents). Grün = günstig, Gelb = mittel, Rot = nahe am Höchstwert.
 * Antippen auf der Leiste setzt den Preis; − / + und Screenreader-Aktionen ändern ihn in 0,50-€-Schritten.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';

const GREEN = '#1E9E5A', YELLOW = '#F2B705', RED = '#D93B3B';
export const ampelOf = (p: number, cap: number) => (p <= cap * 0.7 ? 'green' : p <= cap * 0.9 ? 'yellow' : 'red');
const LABEL = { green: 'Fairer Preis – passt gut zu deinen Fahrtkosten', yellow: 'Mittlerer Preis', red: 'Nahe an deinem Höchstpreis' } as const;

export function PriceAmpel({ price, cap, min = 5, onChange }: { price: number; cap: number; min?: number; onChange: (v: number) => void }) {
  const [w, setW] = useState(0);
  const lo = Math.min(min, cap);
  const pos = cap > lo ? Math.min(1, Math.max(0, (price - lo) / (cap - lo))) : 1;
  const tone = ampelOf(price, cap);
  const set = (v: number) => onChange(Math.min(cap, Math.max(lo, Math.round(v * 2) / 2)));
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="adjustable" accessibilityLabel="Preisregler" accessibilityValue={{ min: lo, max: cap, now: price, text: money(price) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => set(price + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5))}
        onLayout={e => setW(e.nativeEvent.layout.width)}
        onPress={e => { if (w > 0) set(lo + (e.nativeEvent.locationX / w) * (cap - lo)); }}
        style={{ height: 36, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden' }}>
          <View style={{ flex: 70, backgroundColor: GREEN }} /><View style={{ flex: 20, backgroundColor: YELLOW }} /><View style={{ flex: 10, backgroundColor: RED }} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, pos * w - 14), width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', borderWidth: 3, borderColor: tone === 'green' ? GREEN : tone === 'yellow' ? YELLOW : RED, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, elevation: 2 }} />
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={12.5} color={C.muted}>{money(lo)}</T><T size={12.5} color={C.muted}>max. {money(cap)}</T></View>
      <T w="semibold" size={14} color={tone === 'green' ? GREEN : tone === 'yellow' ? '#9A7400' : RED}>{LABEL[tone]}</T>
    </View>
  );
}
