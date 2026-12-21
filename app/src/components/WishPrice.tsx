/**
 * Wunschpreis in der Anfrage (Schritt 4): Lieferpreis, den der Kunde zahlen möchte – vorbelegt mit der Mitte des Richtwerts.
 * Kuriere nehmen ihn an („Auftrag annehmen“) oder senden ein Gegenangebot. 0 € = Nachbarschaftshilfe (nur freiwilliges Trinkgeld).
 */
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Icon, T, Check } from '@/components/ui';
import { C, F } from '@/lib/theme';
import { money } from '@/lib/format';
import { useFees } from '@/lib/fees';

/** Vorschlag: Mitte des Richtwerts (Kundenpreis in Cent, inkl. Pauschale) ohne Pauschale, auf 0,50 € gerundet, mind. 5 € */
export function wishSuggestion(est: { min: number; max: number } | undefined, serviceFee: number): number | null {
  if (!est) return null;
  return Math.max(5, Math.round(((est.min + est.max) / 2 / 100 - serviceFee) * 2) / 2);
}
export const parseWish = (s: string) => { if (!String(s).trim()) return NaN; const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
export const wishError = (v: number) => (Number.isNaN(v) || v < 0 || v > 500 || (v > 0 && v < 5) ? 'Dein Wunschpreis muss zwischen 5 und 500 € liegen (oder 0 € als Nachbarschaftshilfe).' : null);

export function WishPrice({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const { serviceFee } = useFees();
  const v = parseWish(value), free = v === 0;
  const step = (d: number) => onChange(String(Math.min(500, Math.max(5, (Number.isNaN(v) ? 5 : v) + d))).replace('.', ','));
  const total = free ? 0 : Number.isNaN(v) ? null : v + serviceFee;
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: error ? C.red : '#E4EAF6' }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="euro" size={22} color={C.blue} /><T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>Dein Wunschpreis</T></View>
      <T size={13.5} color={C.muted}>So viel möchtest du für den Transport zahlen. Kuriere nehmen ihn an oder schicken dir ein Gegenangebot – du entscheidest.</T>
      {!free && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € weniger" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>−</T></Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: C.blue, paddingBottom: 4 }}>
          <TextInput value={value} onChangeText={t => onChange(t.replace(/[^0-9,.]/g, ''))} keyboardType="decimal-pad" accessibilityLabel="Wunschpreis (Lieferpreis in €)"
            style={[{ fontFamily: F.bold, fontSize: 32, color: C.navy, textAlign: 'right', minWidth: 60, maxWidth: 140 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          <T w="bold" size={32} color={C.navy}> €</T>
        </View>
        <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Wunschpreis 1 € mehr" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={24} color={C.navy}>+</T></Pressable>
      </View>}
      {total != null && <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: C.soft }}>
        {free ? <T size={14}>Kostenlos – Nachbarschaftshilfe. Nach der Lieferung kannst du ein freiwilliges Trinkgeld geben.</T> : <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Lieferpreis</T><T size={14}>{money(v)}</T></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>Servicepauschale BringMove</T><T size={14}>{money(serviceFee)}</T></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold" size={15} color={C.navy}>Du zahlst (Endpreis)</T><T w="bold" size={15} color={C.navy}>{money(total)}</T></View>
        </>}
      </View>}
      <Check on={free} onPress={() => onChange(free ? '' : '0')} label="Nachbarschaftshilfe: kostenlos, nur freiwilliges Trinkgeld (z. B. für kleine Dinge in der Nähe)" />
      {!!error && <T size={13.5} color={C.red}>{error}</T>}
    </View>
  );
}
