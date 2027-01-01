/* Preisregler beim Angebot im Marktplatz. Die Einschätzung ist nur der Abstand zum Verkäuferpreis:
 * keine Prognose, ob der Verkäufer annimmt, und keine Prozentangaben. */
import { useState } from 'react';
import { Platform, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { Field, T } from './ui';
import { C, R } from '@/lib/theme';
import { money } from '@/lib/format';

/** Eingabe → Euro. Leer, Text, mehr als zwei Nachkommastellen: null */
export const parseOffer = (s: string) => /^\s*\d{1,6}([.,]\d{0,2})?\s*$/.test(s) ? Number(s.trim().replace(',', '.')) : null;
export const offerText = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ','));
/** Warum dieser Betrag nicht geht (Server: ab 1 €, unter dem Preis; genau der Preis = direkt nehmen) */
export function offerProblem(text: string, price: number) {
  const v = parseOffer(text);
  if (v == null) return text.trim() ? 'Gib einen Betrag in Euro ein, zum Beispiel 25 oder 25,50.' : 'Gib zuerst deinen Preis ein.';
  if (v > price) return `Mehr als ${money(price)} brauchst du nicht zu bieten.`;
  if (v < 1 && v < price) return 'Ein Angebot beginnt bei 1 €.';
  return null;
}
export function assess(v: number, price: number): { text: string; color: string } {
  if (v >= price) return { text: 'Verkäuferpreis erreicht – du kannst den Preis direkt annehmen.', color: C.green };
  if (v >= price * 0.9) return { text: 'Gute Ausgangslage – dein Angebot liegt nah am Wunschpreis.', color: C.green };
  if (v >= price * 0.7) return { text: 'Möglicherweise interessant – der Verkäufer könnte einen Gegenvorschlag machen.', color: C.blue };
  return { text: 'Eher geringe Chance – dein Angebot liegt deutlich unter dem Verkäuferpreis.', color: C.orange };
}

export function OfferPrice({ price, value, onChange }: { price: number; value: string; onChange: (v: string) => void }) {
  const [w, setW] = useState(0);
  const step = price <= 50 ? 1 : price <= 200 ? 5 : price <= 1000 ? 10 : 50, min = Math.min(1, price);
  const v = parseOffer(value), at = Math.max(min, Math.min(price, v ?? price));
  const frac = price > min ? (at - min) / (price - min) : 1;
  /** Auf ganze Schritte runden; ganz rechts steht immer genau der Verkäuferpreis */
  const snap = (x: number) => x >= price - step / 2 ? price : Math.max(min, Math.round(x / step) * step);
  const set = (x: number) => onChange(offerText(x));
  const drag = (e: GestureResponderEvent) => { if (w) set(snap(min + Math.min(1, Math.max(0, e.nativeEvent.locationX / w)) * (price - min))); };
  const move = (d: number) => set(snap(d > 0 ? Math.floor(at / step) * step + step : Math.ceil(at / step) * step - step));
  const keys = { onKeyDown: (e: { key: string; preventDefault: () => void }) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); move(d); }
  } };
  const ok = !offerProblem(value, price), hint = ok ? assess(v!, price) : null;
  return (
    <View style={{ gap: 8 }}>
      <T w="extrabold" size={34} color={C.navy} center>{ok ? money(v!) : '– €'}</T>
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        style={[{ height: 44, justifyContent: 'center', marginHorizontal: 14 }, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none', cursor: 'pointer' } as object)]}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={drag} onResponderMove={drag}
        accessible focusable role="slider" aria-label="Preis einstellen" aria-valuemin={min} aria-valuemax={price} aria-valuenow={at} aria-valuetext={money(at)}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)} {...(Platform.OS === 'web' ? (keys as object) : {})}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.line }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, width: frac * w, height: 6, borderRadius: 3, backgroundColor: C.fill }} />
        <View pointerEvents="none" style={{ position: 'absolute', right: -2, width: 4, height: 18, borderRadius: 2, backgroundColor: C.green }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: frac * w - 14, width: 28, height: 28, borderRadius: 14, backgroundColor: C.fill, borderWidth: 4, borderColor: C.card, shadowColor: C.navy, shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T size={13} color={C.muted}>{money(min)}</T>
        <T size={13} w="semibold" color={C.green}>Verkäuferpreis {money(price)}</T>
      </View>
      {hint && <View accessibilityLiveRegion="polite" aria-live="polite" style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, minHeight: 62, borderRadius: R.field, backgroundColor: C.soft }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: hint.color }} /><T size={14} color={C.navy} style={{ flex: 1 }}>{hint.text}</T>
      </View>}
      <Field label="Dein Angebot" value={value} onChangeText={onChange} keyboardType="decimal-pad" suffix="€" error={value.trim() && !ok ? offerProblem(value, price) : null} />
    </View>
  );
}
