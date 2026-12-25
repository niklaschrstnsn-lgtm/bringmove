/* Transportfirma: hinterlegte Firmendaten (früher Teil der langen Profilseite) */
import { View } from 'react-native';
import { Card, HeaderSub, Icon, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useMe } from '@/lib/session';

export default function Company() {
  const c = useMe().company;
  if (!c) return <Screen header={<HeaderSub title="Unternehmen" />}><Info>Zu deinem Konto gehört kein Unternehmen.</Info></Screen>;
  const rows = ([
    ['truck', 'Firma', c.legalForm && !c.name.includes(c.legalForm) ? `${c.name} (${c.legalForm})` : c.name],
    ['pin', 'Anschrift', c.street ? `${c.street}, ${c.zip} ${c.city}` : null],
    ['doc', c.vatId ? 'USt-IdNr.' : 'Steuernummer', c.vatId ?? c.taxNo],
    ['id', 'Handelsregister', c.registerNo ? `${c.registerNo}, ${c.registerCourt}` : null],
    ['car', 'Fahrzeuge', c.fleetSize ? `${c.fleetSize}${c.heavyVehicles ? ' (auch über 3,5 t)' : ''}` : null],
  ] as const).filter(([, , v]) => !!v);
  return (
    <Screen header={<HeaderSub title="Unternehmen" />}>
      <Card padded style={{ gap: 12 }}>
        {rows.map(([icon, label, value]) => (
          <View key={label} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <Icon name={icon} size={22} color={C.navy} />
            <View style={{ flex: 1 }}><T size={13} color={C.muted}>{label}</T><T w="semibold" size={15.5}>{value}</T></View>
          </View>
        ))}
      </Card>
      <Info tone="grey">{c.submitted ? 'Änderungen an den Firmendaten bitte über den Support.' : 'Die Firmendaten fehlen noch. Reiche sie über „Unterlagen einreichen“ ein.'}</Info>
    </Screen>
  );
}
