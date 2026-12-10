import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Field, HeaderSub, IconFill, Info, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';
import { dmy } from '@/lib/format';

const TAGS = ['Pünktlich', 'Sorgfältig', 'Freundlich', 'Gute Kommunikation'];
export default function Rate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy } = useAction();
  const [stars, setStars] = useState(0), [tags, setTags] = useState<string[]>([]), [comment, setComment] = useState('');
  if (!q.data) return <Screen header={<HeaderSub title="Bewerten" />}><Loading /></Screen>;
  const o = q.data, d = o.driver!;
  const submit = async () => {
    if (await run(() => post(`/orders/${id}/rating`, { stars, comment: [...tags, comment.trim()].filter(Boolean).join(' · ') }), { title: 'Danke für deine Bewertung!' })) router.dismissTo('/customer');
  };
  return (
    <Screen header={<HeaderSub title="Bewerten" />}>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}><Avatar initials={d.initials} size={84} color={C.blue} /><T w="bold" size={21} color={C.navy} center>Wie war dein Transport mit {d.name}?</T><T color={C.muted}>{o.title} · {dmy(o.times.delivered ?? o.createdAt)}</T></View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{[1, 2, 3, 4, 5].map(i => <Pressable key={i} onPress={() => setStars(i)} accessibilityRole="button" accessibilityLabel={i === 1 ? '1 Stern' : `${i} Sterne`}><IconFill name="star" size={40} color={i <= stars ? C.star : C.starOff} /></Pressable>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{TAGS.map(t => { const on = tags.includes(t); return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} key={t} onPress={() => setTags(on ? tags.filter(x => x !== t) : [...tags, t])} style={{ borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff', borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10 }}><T w="semibold" size={14} color={on ? '#fff' : C.navy}>{t}</T></Pressable>; })}</View>
      <Field label="Kommentar (optional)" value={comment} onChangeText={setComment} multiline placeholder="Was lief gut?" />
      <Button label="Bewertung abgeben" disabled={!stars} loading={busy} onPress={submit} />
      <Info>Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.</Info>
    </Screen>
  );
}
