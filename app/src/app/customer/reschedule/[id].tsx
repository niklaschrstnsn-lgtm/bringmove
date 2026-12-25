/* Kunde: nach gescheiterter Abholung bzw. Übergabe einen neuen Termin wählen (Fahrer bleibt derselbe) */
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ChoiceChips, ErrorText, HeaderSub, Info, Loading, Screen, T } from '@/components/ui';
import { C, easy } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { post } from '@/lib/api';
import { SLOTS, availableSlots } from '@/lib/format';
import { DAYS, dayToDate } from '@/lib/draft';
import { DayPicker } from '@/components/DayPicker';

export default function Reschedule() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const { run, busy, error } = useAction();
  const [day, setDay] = useState(DAYS[1]);
  const [slot, setSlot] = useState('');
  if (!q.data) return <Screen header={<HeaderSub title="Neuer Termin" />}><Loading /></Screen>;
  const o = q.data, slots = availableSlots(dayToDate(day));
  const pickup = o.issue?.stage === 'pickup';
  const save = async () => { if (await run(() => post(`/orders/${id}/reschedule`, { date: dayToDate(day), slot }), { title: 'Neuer Termin vereinbart', text: 'Der Kurier ist informiert.' })) router.back(); };
  return (
    <Screen header={<HeaderSub title="Neuer Termin" />} footer={<Button label="Termin bestätigen" why="Wähle zuerst ein Zeitfenster." disabled={!slots.includes(slot)} loading={busy} onPress={save} />}>
      <T w="bold" size={22} color={C.navy}>{pickup ? 'Wann kann abgeholt werden?' : 'Wann bist du zu Hause?'}</T>
      {o.issue && <Info icon="alert">{`${o.issue.label}${o.issue.note ? ` – ${o.issue.note}` : ''}`}</Info>}
      <DayPicker value={day} free={d => !!availableSlots(dayToDate(d)).length} onChange={d => { setDay(d); setSlot(''); }} />
      <ChoiceChips options={SLOTS.map(s => ({ value: s, label: s }))} value={slot} onChange={setSlot} disabled={s => !slots.includes(s)} />
      <ErrorText>{error}</ErrorText>
      <T size={13} color={C.muted}>{pickup ? easy.on ? 'Sprechen Sie den Termin am besten vorher kurz mit der Person ab, bei der abgeholt wird.' : 'Kläre den Termin am besten vorher kurz mit dem Verkäufer.' : 'Der Kurier bringt den Gegenstand im neuen Zeitfenster vorbei.'}</T>
    </Screen>
  );
}
