/* Private Fahrer: Kleingewerbe & Versicherung (backend/src/trade.ts).
 * TradeGuide erklärt die Anmeldung, TradeUploadCard lässt die Gewerbeanmeldung nachreichen. */
import { Linking, View } from 'react-native';
import { Button, Card, Icon, LinkBtn, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { SITE_URL } from '@/lib/legal';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { post, type Me } from '@/lib/api';
import { refreshAll, useSession } from '@/lib/session';

export function TradeGuide() {
  return (
    <View style={{ gap: 6 }}>
      <T w="bold" color={C.navy}>So meldest du ein Kleingewerbe an</T>
      {['Online beim Gewerbeamt deiner Stadt oder Gemeinde (meist über deren Serviceportal) oder vor Ort.',
        'Als Tätigkeit z. B. „Transport- und Kurierdienstleistungen mit eigenem Pkw/Transporter (bis 3,5 t)“.',
        'Dauert etwa 15 Minuten, die Gebühr liegt meist bei 20–60 €.',
        'Danach schickt dir das Finanzamt einen Fragebogen. Als Kleinunternehmer musst du keine Umsatzsteuer berechnen.'].map((t, i) =>
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}><T color={C.blue} w="bold">{i + 1}.</T><T size={14.5} style={{ flex: 1 }}>{t}</T></View>)}
      <View style={{ alignSelf: 'flex-start' }}><LinkBtn label="Ausführliche Anleitung" size={14.5} icon="doc" onPress={() => { void Linking.openURL(`${SITE_URL}/fahrer/#gewerbe`); }} /></View>
    </View>
  );
}

/** Karte „Gewerbeanmeldung nachreichen“ – nur wenn der Fahrer „später“ gewählt und noch nichts hochgeladen hat */
export function TradeUploadCard({ me }: { me: Me }) {
  const { run, busy, error } = useAction();
  const { showToast } = useSession();
  const t = me.driver?.trade;
  if (!t || t.proofUploaded || t.status !== 'later') return null; // „ohne Gewerbe“: kein Druck, Nachweis geht später im Profil
  return (
    <Card padded style={{ gap: 10, borderWidth: 2, borderColor: C.orange }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="doc" size={28} color={C.orange} /><T w="bold" size={18} color={C.navy} style={{ flex: 1 }}>Gewerbeanmeldung fehlt noch</T></View>
      <T>Freischalten können wir dich, sobald deine Gewerbeanmeldung vorliegt. Lade ein Foto davon hoch, wenn du sie hast.</T>
      <TradeGuide />
      <Button label="Gewerbeanmeldung hochladen" loading={busy} onPress={async () => {
        const up = await run(() => pickAndUpload('library', false, false, true)); if (!up) return;
        if (await run(() => post<Me>('/driver/trade', { photoId: up.id }))) { await refreshAll(); showToast({ title: 'Gewerbeanmeldung hochgeladen', text: 'Wir prüfen sie zusammen mit deinen anderen Unterlagen.' }); }
      }} />
      {error ? <T color={C.red} size={14}>{error}</T> : null}
    </Card>
  );
}
