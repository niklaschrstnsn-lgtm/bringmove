/* Einstellungen → Live-Standort: was geteilt wird, Widerruf, bisherige Freigaben */
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Icon, List, Loading, Row, Screen, T } from '@/components/ui';
import { LiveBadge } from '@/components/LiveShare';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { getSharing, setSharing } from '@/lib/location';
import { dmy, hm } from '@/lib/format';

const FACTS = [
  ['Freiwillig', 'Du schaltest den Live-Standort für jeden Auftrag einzeln ein. Ohne Freigabe lieferst du ganz normal weiter. Es hat keinen Einfluss auf Aufträge oder Bewertungen.'],
  ['Nur unterwegs', 'Teilen geht erst nach der Abholung. Es endet automatisch, sobald du am Lieferort bist, der Auftrag abgebrochen wird, du ein Problem meldest, offline gehst oder dich abmeldest, spätestens nach 6 Stunden.'],
  ['Nur für diesen Kunden', 'Der Kunde dieses Auftrags sieht auf einer Karte, in welcher Straße du bist (auf etwa 10 Meter gerundet), und die Ankunftszeit. Unser Team und dein Unternehmen sehen sie nicht.'],
  ['Kein Verlauf', 'Gespeichert wird nur die letzte Position. Nach dem Ende wird sie gelöscht. Ist die App geschlossen, wird nichts gesendet.'],
  ['Widerruf', 'Mit „Teilen beenden“ nimmst du deine Einwilligung sofort zurück. Dass und wann du zugestimmt hast, speichern wir als Nachweis, ohne Ort.'],
];

export default function LocationSettings() {
  const q = useQuery({ queryKey: ['locationSharing'], queryFn: getSharing, refetchInterval: 8000 });
  const { run, busy } = useAction();
  const header = <HeaderSub title="Live-Standort" />;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const a = q.data.active;
  return (
    <Screen header={header}>
      <Card padded style={{ gap: 8 }}>
        {a ? <><LiveBadge text={`Live-Standort aktiv: ${a.title}`} /><T size={14} color={C.muted}>{`Seit ${hm(a.since)} Uhr`}</T>
          <Button label="Teilen beenden" kind="outline" loading={busy} onPress={() => run(() => setSharing(a.orderId, false), { title: 'Live-Standort beendet', text: 'Deine Position wurde gelöscht.' })} /></>
          : <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="pin" size={20} color={C.muted} /><T w="bold" color={C.navy} style={{ flex: 1 }}>Dein Standort wird gerade nicht geteilt</T></View>}
      </Card>
      <Card padded style={{ gap: 10 }}>{FACTS.map(([h, t]) => <T key={h} size={15}><T w="bold" size={15} color={C.navy}>{h}{'\n'}</T>{t}</T>)}</Card>
      {!!q.data.log.length && <>
        <T w="bold" size={18} color={C.navy}>Deine letzten Freigaben</T>
        <List>{q.data.log.map(l => <Row key={l.startedAt} top label={<View style={{ gap: 2 }}><T size={15}>{l.title}</T><T size={13} color={C.muted}>{`${dmy(l.startedAt)}, ${hm(l.startedAt)}${l.endedAt ? ` bis ${hm(l.endedAt)} Uhr` : ' Uhr, läuft'}${l.endReason ? ` · ${l.endReason}` : ''}`}</T></View>} />)}</List>
      </>}
      <List><Row icon="shield" label="Datenschutz & meine Daten" onPress={() => router.push('/privacy')} /></List>
    </Screen>
  );
}
