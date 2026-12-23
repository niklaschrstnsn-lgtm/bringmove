/* Tragen im Angebot: Der Kurier sagt vor der Buchung, ob und wie weit er trägt (backend: carry.ts). */
import { View } from 'react-native';
import { Icon, Info, RadioList, T } from '@/components/ui';
import { C } from '@/lib/theme';
import type { CarryPledge, CarryTo } from '@/lib/api';

const OPTIONS: { value: CarryTo; label: string; hint?: string }[] = [
  { value: 'flat', label: 'Ja, bis in die Wohnung' },
  { value: 'door', label: 'Nur bis zur Haustür' },
  { value: 'none', label: 'Nein, ich trage nicht', hint: 'Der Kunde kümmert sich selbst ums Tragen.' },
];
export function CarryChoice({ value, onChange }: { value: CarryTo | null; onChange: (v: CarryTo) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}><T w="bold" size={16} color={C.navy}>Trägst du?</T>
        <T size={14} color={C.muted}>Der Kunde wünscht Hilfe beim Tragen. Rechne sie in deinen Preis ein, an der Tür kommt nichts mehr dazu.</T></View>
      <RadioList<CarryTo> options={OPTIONS} value={value as CarryTo} onChange={onChange} />
    </View>
  );
}
/** Angebot beim Kunden: was der Kurier zugesagt hat (nur, wenn Tragen gewünscht ist) */
export function CarryLine({ wanted, pledge }: { wanted?: boolean; pledge?: CarryPledge | null }) {
  if (!wanted) return null;
  if (!pledge || pledge.key === 'none') return <Info tone="grey" icon="alert">{pledge ? 'Dieser Kurier trägt nicht.' : 'Keine Angabe, ob der Kurier trägt.'}</Info>;
  return <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="users" size={18} color={C.blue} /><T w="medium" size={14.5} color={C.navy}>{pledge.label}</T></View>;
}
/** Nach der Buchung: gewünschte Tragehilfe plus das, was vereinbart ist */
export const withAgreed = (text: string, agreed?: CarryPledge | null) => agreed ? `${text}\nVereinbart: ${agreed.label}` : text;
