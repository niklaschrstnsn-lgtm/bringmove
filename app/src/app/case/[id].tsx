import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Field, HeaderSub, Icon, Info, Loading, Screen, SectionHeader, Soft, T, Task } from '@/components/ui';
import { C, paint, line } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { get, post, type Case } from '@/lib/api';
import { dmy, hm } from '@/lib/format';

export default function CaseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['case', id], queryFn: () => get<Case>(`/cases/${id}`), refetchInterval: 8000 });
  const { run, busy } = useAction(); const [answer, setAnswer] = useState('');
  if (!q.data) return <Screen header={<HeaderSub title="Dein Fall" />}><Loading /></Screen>;
  const c = q.data;
  const labels = ['Eingegangen', 'Wird geprüft', c.step >= 3 ? 'Rückfrage beantwortet' : 'Rückfrage erforderlich', 'Abgeschlossen'];
  const cur = c.step <= 2 ? c.step : c.step === 3 ? 3 : 4;
  return (
    <Screen header={<HeaderSub title="Dein Fall" />}>
      <Soft><T w="bold" size={17} color={C.navy} center>Fall-Nr. {c.id} · {c.orderTitle}</T></Soft>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ position: 'absolute', left: '12%', right: '12%', top: 17, height: 2, backgroundColor: paint('#CFDAF3') }} />
        {labels.map((l, i) => { const s = i < cur ? 'done' : i === cur ? (i === 2 ? 'warn' : 'cur') : 'todo';
          return <View key={l} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
            <View style={[{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 5, borderColor: line('#B7BFD0') },
              s === 'done' && { backgroundColor: C.fill, borderColor: C.blue, borderWidth: 2 }, s === 'cur' && { backgroundColor: C.fill, borderColor: line('#E1E9FD'), borderWidth: 4 }, s === 'warn' && { backgroundColor: C.orangeFill, borderColor: line('#FBE2D1'), borderWidth: 4 }]}>
              {s === 'done' ? <Icon name="check" size={16} color="#fff" strokeWidth={3} /> : s === 'warn' ? <T w="extrabold" size={18} color="#fff">!</T> : s === 'cur' ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.card }} /> : null}</View>
            <T size={13} center>{l}</T></View>; })}
      </View>
      {c.step === 2 && <>
        <Task icon="headset" kicker={null} title="Rückfrage vom Support" text={c.question ?? ''} />
        <Field label="Deine Antwort" value={answer} onChangeText={setAnswer} multiline />
        <Button label="Antworten" why="Schreib zuerst deine Antwort." disabled={!answer.trim()} loading={busy} onPress={() => run(() => post(`/cases/${id}/answer`, { answer }), { title: 'Antwort gesendet' })} />
      </>}
      {c.step === 4 && <Info>Dieser Fall ist abgeschlossen. Danke für deine Geduld!</Info>}
      <SectionHeader title="Deine Meldung" />
      <Card padded style={{ gap: 4 }}><T w="bold">{c.type}</T><T raw>{c.description}</T></Card>
      {c.answer && <Card padded style={{ gap: 4 }}><T w="bold">Deine Antwort</T><T>{c.answer}</T></Card>}
      <SectionHeader title="Verlauf" />
      <View style={{ gap: 14 }}>{c.history.map((h, i) => <View key={i} style={{ flexDirection: 'row', gap: 12 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.fill, marginTop: 4 }} /><View><T w="medium" size={16}>{dmy(h.at)}, {hm(h.at)}</T><T size={16}>{h.text}</T></View></View>)}</View>
    </Screen>
  );
}
