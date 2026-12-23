/* Öffnungszeiten je Wochentag bearbeiten, mit Mittagspause (Laden und Filialen) */
import { View } from 'react-native';
import { Field, LinkBtn, T, Toggle } from '@/components/ui';
import { Left } from '@/components/ShopParts';
import { C } from '@/lib/theme';
import { DAYS, type Day, type Hours } from '@/lib/shops';

export function HoursEditor({ value, onChange }: { value: Hours; onChange: (h: Hours) => void }) {
  const set = (d: Day, list: [string, string][] | undefined) => { const h = { ...value }; if (list?.length) h[d] = list; else delete h[d]; onChange(h); };
  const edit = (d: Day, i: number, k: 0 | 1, v: string) => set(d, value[d]!.map((r, n) => n === i ? (k ? [r[0], v] : [v, r[1]]) as [string, string] : r));
  const first = DAYS.find(([d]) => value[d]);
  return <View style={{ gap: 4 }}>
    {DAYS.map(([d, label]) => { const list = value[d];
      return <View key={d} style={{ gap: 8, paddingVertical: 8, borderTopWidth: d === 'mo' ? 0 : 1, borderTopColor: C.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T w="medium" color={C.navy}>{label}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T size={14} color={C.muted}>{list ? 'Geöffnet' : 'Geschlossen'}</T>
            <Toggle label={`${label} geöffnet`} value={!!list} onChange={on => set(d, on ? (first ? value[first[0]]!.map(r => [...r] as [string, string]) : [['09:00', '18:00']]) : undefined)} /></View></View>
        {list?.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label={`Von${i ? ' (2)' : ''}`} value={r[0]} onChangeText={v => edit(d, i, 0, v)} placeholder="09:00" /></View>
          <View style={{ flex: 1 }}><Field label={`Bis${i ? ' (2)' : ''}`} value={r[1]} onChangeText={v => edit(d, i, 1, v)} placeholder="18:00" /></View></View>)}
        {list && <Left><LinkBtn size={13.5} label={list.length > 1 ? 'Mittagspause entfernen' : 'Mittagspause hinzufügen'} onPress={() => set(d, list.length > 1 ? [[list[0][0], list[1][1]]] : [[list[0][0], '13:00'], ['14:00', list[0][1]]])} /></Left>}
      </View>; })}
  </View>;
}
