import { View } from 'react-native';
import { HeaderSub, Icon, Info, Screen, T, Toggle } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch } from '@/lib/api';
import { PushCard } from '@/components/PushCard';
function R({ label, on, onChange, locked }: { label: string; on: boolean; onChange?: (v: boolean) => void; locked?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>{locked && <Icon name="lock" size={18} />}<T size={16} style={{ flex: 1 }}>{label}</T><Toggle value={on} locked={locked} onChange={onChange} /></View>;
}
export default function Settings() {
  const me = useMe(); const { run } = useAction();
  const set = (k: 'updates' | 'reminders' | 'emails', v: boolean) => run(() => patch('/me', { settings: { [k]: v } }));
  return <Screen header={<HeaderSub title="Benachrichtigungen" />}>
    <PushCard />
    <T w="bold" size={18} color={C.navy}>Optional</T>
    <R label="Auftrags- und Angebotsupdates" on={me.settings.updates} onChange={v => set('updates', v)} /><R label="Zeitkritische Erinnerungen" on={me.settings.reminders} onChange={v => set('reminders', v)} />
    <R label="Zusammenfassung per E-Mail" on={me.settings.emails !== false} onChange={v => set('emails', v)} />
    <T size={13.5} color={C.muted}>Ohne Push-Mitteilungen auf einem Gerät schicken wir ungelesene Meldungen gesammelt per E-Mail – höchstens alle 3 Stunden.</T>
    <T w="bold" size={18} color={C.navy}>Immer aktiv</T>
    <R label="Probleme und Stornierungen" on locked /><R label="Sicherheitsrelevante Schritte" on locked />
    <Info>Diese Meldungen kannst du nicht abschalten. In der App bleiben alle Meldungen sichtbar.</Info>
  </Screen>;
}
