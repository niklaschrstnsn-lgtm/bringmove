/* Widerrufsbelehrung für Kunden (Vermittlungsvertrag mit BringMove). ENTWURF nach docs/texte/RECHTSTEXTE_ENTWURF.md Teil B –
 * nicht anwaltlich geprüft, nur in der Demo erreichbar (showWithdrawal in lib/legal.ts). */
import { View } from 'react-native';
import { Empty, HeaderSub, Info, LinkBtn, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { openLegal, showWithdrawal } from '@/lib/legal';

const PARTS: [string, string[]][] = [
  ['Widerrufsrecht', [
    'Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.',
    'Um dein Widerrufsrecht auszuüben, musst du uns (BringMove, Name und Anschrift siehe Impressum, E-Mail: bringmove.de@gmail.com) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du kannst dafür das Muster-Widerrufsformular unten verwenden, das jedoch nicht vorgeschrieben ist.',
    'Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest.',
  ]],
  ['Folgen des Widerrufs', [
    'Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet.',
    'Hast du verlangt, dass die Dienstleistung während der Widerrufsfrist beginnen soll, so hast du uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem du uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichtest, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.',
  ]],
  ['Vorzeitiges Erlöschen', [
    'Das Widerrufsrecht erlischt, wenn wir die Dienstleistung vollständig erbracht haben und mit der Ausführung erst begonnen haben, nachdem du dazu deine ausdrückliche Zustimmung gegeben und gleichzeitig deine Kenntnis davon bestätigt hast, dass du dein Widerrufsrecht bei vollständiger Vertragserfüllung durch uns verlierst (§ 356 Abs. 4 BGB).',
  ]],
  ['Muster-Widerrufsformular', [
    'Wenn du den Vertrag widerrufen willst, fülle bitte dieses Formular aus und sende es zurück.',
    'An BringMove (Name und Anschrift siehe Impressum), E-Mail: bringmove.de@gmail.com:',
    'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung (*)',
    'Bestellt am (*):\nName des/der Verbraucher(s):\nAnschrift des/der Verbraucher(s):\nUnterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier):\nDatum:',
    '(*) Unzutreffendes streichen.',
  ]],
];

export default function Withdrawal() {
  const header = <HeaderSub title="Widerrufsbelehrung" />;
  if (!showWithdrawal()) return <Screen header={header}><Empty icon="doc" title="Noch nicht verfügbar" text="Die Widerrufsbelehrung wird vor dem Start veröffentlicht." /></Screen>;
  return (
    <Screen header={header} gap={18}>
      <Info icon="alert">Entwurf – noch nicht rechtlich geprüft und nicht gültig. Diese Seite ist nur in der Demo zu sehen.</Info>
      <T color={C.muted}>Für Verbraucher. Sie betrifft den Vermittlungsvertrag mit BringMove, nicht den Beförderungsvertrag mit dem Kurier.</T>
      {PARTS.map(([title, texts]) => (
        <View key={title} style={{ gap: 8 }}>
          <T accessibilityRole="header" w="bold" size={19} color={C.navy}>{title}</T>
          {texts.map(t => <T key={t}>{t}</T>)}
        </View>
      ))}
      <LinkBtn icon="doc" label="Impressum öffnen" onPress={() => openLegal('impressum')} />
    </Screen>
  );
}
