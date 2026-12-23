/**
 * Wunschpreis in der Anfrage (Schritt 4): unverbindlicher Vorschlag des Kunden, vorbelegt mit der Mitte des Richtwerts.
 * Kuriere nehmen ihn an („Auftrag annehmen“) oder senden ein Gegenangebot. Preise sind frei.
 */
import { Platform, Pressable, TextInput, View } from 'react-native';
import { T } from '@/components/ui';
import { C, F, R } from '@/lib/theme';
import { money } from '@/lib/format';
import { useFees } from '@/lib/fees';

/** Vorschlag: Mitte des Richtwerts (Gesamtkosten in Cent, inkl. Servicegebühr) ohne Gebühr, auf 0,50 € gerundet */
export function wishSuggestion(est: { min: number; max: number } | undefined, serviceFee: number): number | null {
  if (!est) return null;
  return Math.max(0, Math.round(((est.min + est.max) / 2 / 100 - serviceFee) * 2) / 2);
}
export const parseWish = (s: string) => { if (!String(s).trim()) return NaN; const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
/** Höchstwert nur gegen Tippfehler (Backend PRICE_INPUT_MAX_EUR) */
const MAX = 2000;
export const wishError = (v: number) => (Number.isNaN(v) || v < 0 || v > MAX ? `Bitte gib einen Preis zwischen 0 und ${MAX} € ein.` : null);

export function WishPrice({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const { serviceFee } = useFees();
  const v = parseWish(value);
  const step = (d: number) => onChange(String(Math.min(MAX, Math.max(0, (Number.isNaN(v) ? 0 : v) + d))).replace('.', ','));
  const total = Number.isNaN(v) ? null : v + serviceFee;
  return (
    <View style={{ gap: 10 }}>
      <T w="bold" size={16} color={C.navy}>Dein Wunschpreis</T>
      <T size={13.5} color={C.muted}>Dein Vorschlag für den Lieferpreis. Kuriere nehmen ihn an oder schicken dir ein Gegenangebot – ihr einigt euch frei, du entscheidest.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € weniger" style={{ width: 48, height: 48, borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>−</T></Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48, borderWidth: 1, borderRadius: R.field, borderColor: error ? C.red : C.lineStrong }}>
          <TextInput value={value} onChangeText={t => onChange(t.replace(/[^0-9,.]/g, ''))} keyboardType="decimal-pad" accessibilityLabel="Wunschpreis (Lieferpreis in €)"
            style={[{ fontFamily: F.bold, fontSize: 22, color: C.navy, textAlign: 'right', width: 84 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          <T w="bold" size={22} color={C.navy}> €</T>
        </View>
        <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € mehr" style={{ width: 48, height: 48, borderRadius: R.field, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>+</T></Pressable>
      </View>
      {total != null && <View style={{ gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Lieferpreis</T><T size={14}>{money(v)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Servicegebühr BringMove</T><T size={14}>{money(serviceFee)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={15} color={C.navy}>Gesamtpreis</T><T w="bold" size={15} color={C.navy}>{money(total)}</T></View>
        <T size={12.5} color={C.muted}>Jetzt zahlst du noch nichts. Bezahlt wird erst, wenn du ein Angebot buchst.</T>
      </View>}
      {!!error && <T size={13.5} color={C.red}>{error}</T>}
    </View>
  );
}
