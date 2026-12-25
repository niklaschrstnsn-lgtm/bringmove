/* Tag wählen: Heute, Morgen, Übermorgen mit Datum und „Anderer Tag“ mit kleinem Kalender (höchstens 14 Tage voraus, wie im Backend) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, PILL, T } from '@/components/ui';
import { DAYS, dayToDate, dateToDay, dayText, MAX_DAYS } from '@/lib/draft';
import { addDays, isoDate, weekdayOf } from '@/lib/format';
import { C, R, easy } from '@/lib/theme';

const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
const WEEK = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const month = (iso: string) => new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00:00'));
const long = (iso: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso + 'T12:00:00'));

/** free: gibt es an diesem Tag noch ein wählbares Zeitfenster? */
export function DayPicker({ value, onChange, free }: { value: string; onChange: (day: string) => void; free: (day: string) => boolean }) {
  const other = !DAYS.includes(value);
  const [cal, setCal] = useState(other);
  const today = isoDate(), last = addDays(today, MAX_DAYS), chosen = dayToDate(value);
  // Drei volle Wochen ab Montag dieser Woche decken heute + 14 Tage immer ab
  const monday = addDays(today, 1 - weekdayOf(today)), days = Array.from({ length: 21 }, (_, i) => addDays(monday, i));
  const from = month(today), to = month(last);
  const tile = (label: string, sub: string, on: boolean, off: boolean, press: () => void) => (
    <Pressable key={label} onPress={press} disabled={off} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} accessibilityLabel={label}
      style={{ flexGrow: 1, flexBasis: '46%', minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 7, borderRadius: R.field, borderWidth: 1, borderColor: on ? C.blue : easy.on ? C.lineStrong : PILL, backgroundColor: on ? (easy.on ? C.soft : C.blue) : easy.on ? '#fff' : PILL }}>
      <T w="semibold" size={13.5} color={off ? C.disabled : on && !easy.on ? '#fff' : C.navy} center numberOfLines={1}>{label}</T><T size={13} color={off ? C.disabled : on && !easy.on ? '#fff' : C.navySoft} center>{sub}</T></Pressable>
  );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DAYS.map(d => tile(d, dm(dayToDate(d)), value === d, !free(d), () => { setCal(false); onChange(d); }))}
        {tile('Anderer Tag', other ? dm(chosen) : 'Kalender', other || cal, false, () => setCal(!cal || other))}
      </View>
      {cal && <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 10, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 2 }}><Icon name="cal" size={18} color={C.navySoft} /><T w="semibold" size={14.5} color={C.navy}>{from === to ? from : `${from.split(' ')[0]} / ${to}`}</T></View>
        <View style={{ flexDirection: 'row' }}>{WEEK.map(w => <T key={w} size={12.5} color={C.muted} center style={{ flex: 1 }}>{w}</T>)}</View>
        {[0, 7, 14].map(k => <View key={k} style={{ flexDirection: 'row' }}>{days.slice(k, k + 7).map(iso => {
          const off = iso < today || iso > last || !free(iso), on = iso === chosen;
          return <Pressable key={iso} disabled={off} onPress={() => onChange(dateToDay(iso))} accessibilityRole="button" accessibilityLabel={long(iso)} accessibilityState={{ selected: on, disabled: off }}
            style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: R.field, backgroundColor: on ? C.blue : 'transparent' }}>
            <T w={on ? 'bold' : 'medium'} size={15} color={on ? '#fff' : off ? C.disabled : C.navy}>{Number(iso.slice(8, 10))}</T></Pressable>; })}</View>)}
      </View>}
      <T size={13.5} color={C.navySoft}>{`Gewählt: ${dayText(value)}`}</T>
    </View>
  );
}
