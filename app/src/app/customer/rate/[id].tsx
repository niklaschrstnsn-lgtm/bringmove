import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Field, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';
import { dmy } from '@/lib/format';
import { ratingTags } from '@/lib/reasons';
import { RatingTags, StarPicker } from '@/components/RatingTags';

export default function Rate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy } = useAction();
  const [stars, setStars] = useState(0), [tags, setTags] = useState<string[]>([]), [comment, setComment] = useState('');
  if (!q.data) return <Screen header={<HeaderSub title="Bewerten" />}><Loading /></Screen>;
  const o = q.data, d = o.driver!;
  // Lob und Kritik haben eigene Punkte: Beim Wechsel fällt weg, was nicht mehr zur Auswahl steht
  const pickStars = (n: number) => { setStars(n); setTags(tags.filter(t => ratingTags('driver', n).includes(t))); };
  const submit = async () => {
    if (await run(() => post(`/orders/${id}/rating`, { stars, comment: [...tags, comment.trim()].filter(Boolean).join(' · ') }), { title: 'Danke für deine Bewertung!' })) router.dismissTo('/customer');
  };
  return (
    <Screen header={<HeaderSub title="Bewerten" />}>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}><Avatar initials={d.initials} size={84} color={C.blue} /><T w="bold" size={21} color={C.navy} center>Wie war dein Transport mit {d.name}?</T><T color={C.muted}>{o.title} · {dmy(o.times.delivered ?? o.createdAt)}</T></View>
      <StarPicker value={stars} onChange={pickStars} />
      <RatingTags about="driver" stars={stars} value={tags} onChange={setTags} />
      <Field label="Kommentar (freiwillig)" value={comment} onChangeText={setComment} multiline placeholder={stars && stars < 4 ? 'Was lief nicht gut?' : 'Was lief gut?'} />
      <T size={13.5} color={C.muted}>Sterne, ausgewählte Punkte und Kommentar stehen mit deinem Vornamen und dem ersten Buchstaben deines Nachnamens im Profil des Kuriers.</T>
      <Button label="Bewertung abgeben" why="Wähle zuerst die Sterne." disabled={!stars} loading={busy} onPress={submit} />
      <Info>Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.</Info>
    </Screen>
  );
}
