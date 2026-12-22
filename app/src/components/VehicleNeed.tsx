/* Fahrzeug auswählen (backend/src/vehicleneed.ts): Mindest-Fahrzeugstufe einer Anfrage – gleiche Regeln wie im Backend */
import { View } from 'react-native';
import { ChoiceChips, T } from './ui';
import { C } from '@/lib/theme';

export type VehicleNeed = 'any' | 'kombi' | 'transporter';
export const NEED_LABEL: Record<Exclude<VehicleNeed, 'any'>, string> = { kombi: 'Mindestens Kombi oder Van', transporter: 'Transporter' };
const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };

/** Welche Stufen passen? Kombi/Van ab Größe M, Transporter ab Größe L oder ab 3 Teilen der Größe M/L */
export function allowedNeeds(size: string, items?: { quantity: number; size: string }[] | null): VehicleNeed[] {
  const big = (items ?? []).filter(i => RANK[i.size] >= RANK.M).reduce((s, i) => s + i.quantity, 0);
  const out: VehicleNeed[] = ['any'];
  if (RANK[size] >= RANK.M) out.push('kombi');
  if (RANK[size] >= RANK.L || big >= 3) out.push('transporter');
  return out;
}
/** Nur eine Stufe, die noch passt (z. B. nach Änderung der Größe) – sonst „Passend“ */
export function effectiveNeed(need: VehicleNeed | undefined, size: string, items?: { quantity: number; size: string }[] | null): VehicleNeed {
  return need && allowedNeeds(size, items).includes(need) ? need : 'any';
}

export function VehicleNeedPicker({ value, onChange, size, items }: { value: VehicleNeed; onChange: (v: VehicleNeed) => void; size: string; items?: { quantity: number; size: string }[] | null }) {
  const allowed = allowedNeeds(size, items);
  if (allowed.length < 2) return null;
  const opts = allowed.map(v => ({ value: v, label: v === 'any' ? 'Passend' : NEED_LABEL[v] }));
  return <View style={{ gap: 8 }}>
    <T w="bold" size={16} color={C.navy}>Welches Fahrzeug brauchst du?</T>
    <ChoiceChips options={opts} value={value} onChange={onChange} />
    <T size={13} color={C.muted}>{value === 'any'
      ? 'Passend: Alle Kuriere, in deren Fahrzeug es passt, können anbieten. Das bringt meist die meisten Angebote.'
      : value === 'kombi' ? 'Nur Kuriere mit Kombi, Van oder Transporter sehen deine Anfrage.' : 'Nur Kuriere mit Transporter sehen deine Anfrage.'}</T>
  </View>;
}
