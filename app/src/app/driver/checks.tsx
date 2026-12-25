/* Kurier: Name, Geburtsdatum und Stand der Prüfung (früher Teil der langen Profilseite) */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, HeaderSub, Icon, List, Row, Screen, T } from '@/components/ui';
import { CheckLine } from '@/components/CheckLine';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';
import { dmy } from '@/lib/format';

export default function Checks() {
  const me = useMe(), d = me.driver!;
  return (
    <Screen header={<HeaderSub title="Meine Angaben & Prüfung" />}>
      <List>
        <Row icon="lock" label={<View><T w="bold" size={16} color={C.navy}>{me.firstName} {me.lastName}</T><T size={13} color={C.muted}>Änderung nur über den Support</T></View>} />
        {me.birthDate ? <Row icon="cal" label="Geburtsdatum" value={me.birthDate} /> : null}
      </List>
      <T w="bold" size={18} color={C.navy}>Verifizierung</T>
      <Card padded style={{ gap: 10 }}>
        <CheckLine label="Ausweis" state={d.checks.id} />
        <CheckLine label="Live-Selfie" state={d.checks.selfie} />
        {d.checks.vehicle && <CheckLine label="Fahrzeug" state={d.checks.vehicle} />}
        {['incomplete', 'rejected'].includes(d.verification) && !me.employer && <Button label="Unterlagen einreichen" kind="outline" onPress={() => router.push('/driver/onboarding')} />}
        {d.lastSelfieAt && d.checks.selfie !== 'missing' && <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="cal" size={20} color={C.muted} /><T size={16}>Letzte Selfie-Prüfung: {dmy(d.lastSelfieAt)}</T></View>}
      </Card>
    </Screen>
  );
}
