/* Beitrag schreiben */
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, HeaderSub, RadioList, Screen, T } from '@/components/ui';
import { GroupGate } from '@/components/GroupParts';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { KINDS, type Group, type PostKind } from '@/lib/groups';

function Write() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useQuery({ queryKey: ['group', id, ''], queryFn: () => get<Group>(`/groups/${id}`) }), { run, busy, error, setError } = useAction();
  const [kind, setKind] = useState<PostKind>('transport'), [text, setText] = useState('');
  const send = async () => { if (await run(() => post(`/groups/${id}/posts`, { kind, text }), { title: 'Dein Beitrag ist in der Gruppe' })) { if (router.canGoBack()) router.back(); else router.replace(`/groups/${id}` as any); } };
  return <Screen header={<HeaderSub title="Beitrag schreiben" sub={q.data?.name} />} footer={<Button label="Beitrag senden" disabled={text.trim().length < 2} loading={busy} onPress={send} />}>
    <T w="bold" size={16} color={C.navy}>Worum geht es?</T>
    <RadioList options={KINDS.map(k => ({ value: k.value, label: k.label }))} value={kind} onChange={setKind} />
    <Field label="Dein Beitrag" value={text} onChangeText={v => { setText(v); setError(null); }} multiline error={error} />
    <T size={14} color={C.muted}>{KINDS.find(k => k.value === kind)!.hint}</T>
    <T size={14} color={C.muted}>Bitte keine Adressen, Telefonnummern oder Links. Beiträge ohne neue Antwort verschwinden nach 90 Tagen.</T>
  </Screen>;
}
export default function WritePage() { return <GroupGate><Write /></GroupGate>; }
