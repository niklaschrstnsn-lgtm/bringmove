/* Zweck, Speicherung und Löschung direkt beim Hochladen von Prüfunterlagen. Fristen wie in backend/src/documents.ts
 * (DOC_RETENTION_MS, Aufgabe documents.orphans) – bei Änderungen beide anpassen. */
import { View } from 'react-native';
import { Icon, T } from './ui';
import { C } from '@/lib/theme';

type Doc = 'id' | 'license' | 'selfie' | 'trade';
const TEXT: Record<Doc, { why: string; gone: string }> = {
  id: { why: 'Wir prüfen, wer du bist und ob du mindestens 18 Jahre alt bist.', gone: 'Rückseite 30 Tage nach der Freigabe. Die Vorderseite brauchen wir für den Abgleich mit späteren Selfies, sie wird mit deinem Konto gelöscht.' },
  license: { why: 'Wir prüfen, ob du mit dem Auto liefern darfst.', gone: 'Beide Seiten 30 Tage nach der Freigabe.' },
  selfie: { why: 'Wir vergleichen dein Gesicht mit dem Ausweisfoto.', gone: 'Mit deinem Konto.' },
  trade: { why: 'Wir prüfen deinen Gewerbenachweis.', gone: 'Mit deinem Konto.' },
};
export function DocNotice({ doc }: { doc: Doc }) {
  const rows: [string, string][] = [['Zweck', TEXT[doc].why], ['Speicherung', 'Geschützter Bereich, den nur das Prüfteam sieht. Kunden sehen das Foto nie.'],
    ['Löschung', `${TEXT[doc].gone} Reichst du nichts ein, nach 24 Stunden.`]];
  return <View style={{ gap: 8, padding: 14, borderRadius: 16, backgroundColor: C.soft }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="lock" size={18} color={C.blue} /><T w="bold" size={15} color={C.navy}>Was mit deinem Foto passiert</T></View>
    {rows.map(([k, v]) => <T key={k} size={13.5}><T w="semibold" size={13.5} color={C.navy}>{k}: </T>{v}</T>)}
  </View>;
}
