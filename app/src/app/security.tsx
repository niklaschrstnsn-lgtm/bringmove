import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, HeaderSub, Info, List, Row, Screen, Sheet, T } from '@/components/ui';
import { C, paint } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { del, get } from '@/lib/api';
import { ago } from '@/lib/format';
export default function Security() {
  const q = useQuery({ queryKey: ['sessions'], queryFn: () => get<{ id: string; device: string; lastSeenAt: number; current: boolean }[]>('/me/sessions') });
  const { run, busy } = useAction(); const [all, setAll] = useState(false);
  const list = q.data ?? [];
  return <Screen header={<HeaderSub title="Sicherheit & Sitzungen" />}>
    <List><Row label="Passwort ändern" onPress={() => router.push('/password')} /></List>
    <T w="bold" size={18} color={C.navy}>Aktive Sitzungen</T>
    <List>{list.map(s => <Row key={s.id} top label={<View style={{ flexDirection: 'row', gap: 10 }}><View style={{ width: 14, height: 14, borderRadius: 7, marginTop: 4, backgroundColor: s.current ? C.greenBright : paint('#8E98B0') }} /><View><T w="semibold">{s.device}</T><T size={13} color={C.muted}>{s.current ? 'Dieses Gerät' : `zuletzt aktiv ${ago(s.lastSeenAt)}`}</T></View></View>}
      right={s.current ? <Chip label="Aktiv" dot /> : <Pressable accessibilityRole="button" onPress={() => run(() => del(`/me/sessions/${s.id}`), { title: 'Sitzung abgemeldet' })}><T w="semibold" size={14} color={C.blue}>Abmelden</T></Pressable>} />)}</List>
    {list.length > 1 ? <Button label="Von allen Geräten abmelden" kind="outline" onPress={() => setAll(true)} /> : <Info tone="grey">Du bist nur auf diesem Gerät angemeldet.</Info>}
    <Sheet visible={all} onClose={() => setAll(false)} title="Von allen Geräten abmelden?" actions={<><Button label="Abmelden" loading={busy} onPress={async () => { await run(() => del('/me/sessions'), { title: 'Alle anderen Sitzungen wurden beendet.' }); setAll(false); }} /><Button label="Abbrechen" kind="link" onPress={() => setAll(false)} /></>}><T>Du bleibst nur auf diesem Gerät angemeldet.</T></Sheet>
  </Screen>;
}
