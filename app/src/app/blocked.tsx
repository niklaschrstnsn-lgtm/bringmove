/* Blockierte Personen ansehen und wieder freigeben */
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Empty, HeaderSub, Loading, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { refreshAll } from '@/lib/session';
import { useAction } from '@/lib/hooks';

type Person = { id: string; name: string; initials: string; avatarUrl: string | null };
export default function Blocked() {
  const q = useQuery({ queryKey: ['blocks'], queryFn: () => get<Person[]>('/blocks') }), { run, busy } = useAction();
  const free = async (p: Person) => { if (await run(() => post(`/people/${p.id}/block`, { on: false }), { title: `${p.name} ist nicht mehr blockiert` })) { void q.refetch(); void refreshAll(); } };
  return <Screen header={<HeaderSub title="Blockierte Personen" />} gap={0}>
    {!q.data ? (q.isError ? <Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /> : <Loading />)
      : q.data.length ? q.data.map(p => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}><Avatar initials={p.initials} uri={p.avatarUrl} size={46} /><T raw w="semibold" size={16} color={C.navy} style={{ flex: 1 }}>{p.name}</T><Button small kind="outline" label="Freigeben" disabled={busy} onPress={() => void free(p)} /></View>)
      : <Empty icon="block" title="Du hast niemanden blockiert" text="Blockieren kannst du Personen bei ihrem Beitrag oder im Chat über die drei Punkte." />}
  </Screen>;
}
