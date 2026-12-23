import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { HeaderSub, Icon, Info, Screen, T, Toggle } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { patch } from '@/lib/api';
import { playSound, setSoundOn, soundOn } from '@/lib/sound';
import { PushCard } from '@/components/PushCard';
function R({ label, on, onChange, locked }: { label: string; on: boolean; onChange?: (v: boolean) => void; locked?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>{locked && <Icon name="lock" size={18} />}<T size={16} style={{ flex: 1 }}>{label}</T><Toggle value={on} label={label} locked={locked} onChange={onChange} /></View>;
}
export default function Settings() {
  const me = useMe(); const { run } = useAction();
  const set = (k: 'updates' | 'reminders' | 'emails', v: boolean) => run(() => patch('/me', { settings: { [k]: v } }));
  const [sound, setSound] = useState(true);
  useEffect(() => { void soundOn().then(setSound); }, []);
  // Beim Einschalten einmal vorspielen, damit man weiß, wie es klingt
  const changeSound = (v: boolean) => { setSound(v); void setSoundOn(v); if (v) playSound(); };
  return <Screen header={<HeaderSub title="Benachrichtigungen" />}>
    <PushCard />
    {Platform.OS === 'web' && <View><R label="Ton in der App" on={sound} onChange={changeSound} />
      <T size={13.5} color={C.muted}>Kurzer Ton bei neuen Nachrichten und Meldungen, solange BringMove offen ist. Ist die App zu, gilt der Ton deines Handys.</T></View>}
    <T w="bold" size={18} color={C.navy}>Optional</T>
    <R label="Auftrags- und Angebotsupdates" on={me.settings.updates} onChange={v => set('updates', v)} /><R label="Zeitkritische Erinnerungen" on={me.settings.reminders} onChange={v => set('reminders', v)} />
    <R label="Zusammenfassung per E-Mail" on={me.settings.emails !== false} onChange={v => set('emails', v)} />
    <T size={13.5} color={C.muted}>Ohne Push-Mitteilungen auf einem Gerät schicken wir ungelesene Meldungen gesammelt per E-Mail – höchstens alle 3 Stunden.</T>
    <T w="bold" size={18} color={C.navy}>Immer aktiv</T>
    <R label="Probleme und Stornierungen" on locked /><R label="Sicherheitsrelevante Schritte" on locked />
    <Info>Diese Meldungen kannst du nicht abschalten. In der App bleiben alle Meldungen sichtbar.</Info>
  </Screen>;
}
