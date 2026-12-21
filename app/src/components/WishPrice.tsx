/**
 * Wunschpreis in der Anfrage (Schritt 4): unverbindlicher Vorschlag des Kunden, vorbelegt mit der Mitte des Richtwerts.
 * Kuriere nehmen ihn an („Auftrag annehmen“) oder senden ein Gegenangebot. Preise sind frei, der Lieferpreis geht direkt an den Kurier.
 */
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Icon, T } from '@/components/ui';
import { C, F } from '@/lib/theme';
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
    <View style={{ gap: 10, padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: error ? C.red : '#E4EAF6' }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="euro" size={22} color={C.blue} /><T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>Dein Wunschpreis</T></View>
      <T size={13.5} color={C.muted}>Dein Vorschlag für den Lieferpreis. Kuriere nehmen ihn an oder schicken dir ein Gegenangebot – ihr einigt euch frei, du entscheidest.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € weniger" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>−</T></Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: C.blue, paddingBottom: 4 }}>
          <TextInput value={value} onChangeText={t => onChange(t.replace(/[^0-9,.]/g, ''))} keyboardType="decimal-pad" accessibilityLabel="Wunschpreis (Lieferpreis in €)"
            style={[{ fontFamily: F.bold, fontSize: 32, color: C.navy, textAlign: 'right', minWidth: 60, maxWidth: 140 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          <T w="bold" size={32} color={C.navy}> €</T>
        </View>
        <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € mehr" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>+</T></Pressable>
      </View>
      {total != null && <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: C.soft }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Lieferpreis, direkt an den Kurier</T><T size={14}>{money(v)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Servicegebühr an BringMove</T><T size={14}>{money(serviceFee)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={15} color={C.navy}>Gesamtkosten</T><T w="bold" size={15} color={C.navy}>{money(total)}</T></View>
        <T size={12.5} color={C.muted}>Jetzt zahlst du noch nichts. Die Servicegebühr fällt erst an, wenn du ein Angebot buchst.</T>
      </View>}
      {!!error && <T size={13.5} color={C.red}>{error}</T>}
    </View>
  );
}
