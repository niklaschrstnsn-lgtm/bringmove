import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { HeaderSub, Icon, Info, List, Row, Screen, T, Toggle } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { get, patch, type Order } from '@/lib/api';
function R({ label, on, onChange, locked }: { label: string; on: boolean; onChange?: (v: boolean) => void; locked?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>{locked && <Icon name="lock" size={18} />}<T size={16} style={{ flex: 1 }}>{label}</T><Toggle value={on} locked={locked} onChange={onChange} /></View>;
}
export default function Settings() {
  const me = useMe(); const { run } = useAction();
  const active = useQuery({ queryKey: me.role === 'driver' ? ['ride'] : ['orders', 'active'], queryFn: () => me.role === 'driver' ? get<{ ride: Order | null }>('/driver/ride').then(r => r.ride ? [r.ride] : []) : get<Order[]>('/orders?scope=active') });
  const busyOrder = (active.data as any[] | undefined)?.some(o => o.status !== 'open');
  const set = (k: 'updates' | 'reminders', v: boolean) => run(() => patch('/me', { settings: { [k]: v } }));
  return <Screen header={<HeaderSub title="Benachrichtigungen" />}>
    <T w="bold" size={18} color={C.navy}>Optional</T>
    <R label="Auftrags- und Angebotsupdates" on={me.settings.updates} onChange={v => set('updates', v)} /><R label="Zeitkritische Erinnerungen" on={me.settings.reminders} onChange={v => set('reminders', v)} />
    <T w="bold" size={18} color={C.navy}>Immer aktiv</T>
    <R label="Probleme und Stornierungen" on locked /><R label="Sicherheitsrelevante Schritte" on locked />
    <Info>Diese Meldungen kannst du nicht abschalten. In der App bleiben alle Meldungen sichtbar.</Info>
    <T w="bold" size={18} color={C.navy}>Konto</T>
    <List><Row label="Konto löschen" onPress={() => router.push('/customer/profile')} /></List>
    {busyOrder && <Info>Konto löschen ist nicht möglich, solange ein Auftrag läuft. Schließe zuerst deinen aktiven Auftrag ab.</Info>}
  </Screen>;
}
