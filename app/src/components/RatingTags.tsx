/* Bewertung: Sterne und freiwillige Punkte, passend zur Sternezahl (lib/reasons.ts) */
import { Pressable, View } from 'react-native';
import { IconFill, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { ratingTags } from '@/lib/reasons';

export function StarPicker({ value, onChange, size = 40, disabled }: { value: number; onChange: (n: number) => void; size?: number; disabled?: boolean }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{[1, 2, 3, 4, 5].map(n =>
    <Pressable key={n} disabled={disabled} onPress={() => onChange(n)} accessibilityRole="button" accessibilityState={{ selected: n === value }} accessibilityLabel={n === 1 ? '1 Stern' : `${n} Sterne`}><IconFill name="star" size={size} color={n <= value ? C.star : C.starOff} /></Pressable>)}</View>;
}
export function RatingTags({ about, stars, value, onChange }: { about: 'driver' | 'customer'; stars: number; value: string[]; onChange: (v: string[]) => void }) {
  const list = ratingTags(about, stars);
  if (!list.length) return null;
  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <T w="semibold" color={C.navy}>{stars >= 4 ? 'Was war gut? (freiwillig)' : 'Was war nicht gut? (freiwillig)'}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map(t => { const on = value.includes(t);
        return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} key={t} onPress={() => onChange(on ? value.filter(x => x !== t) : [...value, t])}
          style={{ borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.fill : C.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}><T w="semibold" size={14} color={on ? '#fff' : C.navy}>{t}</T></Pressable>; })}</View>
    </View>
  );
}
